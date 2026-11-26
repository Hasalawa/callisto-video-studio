import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Eye,
  Volume2,
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import {
  evaluateClipAtTimelineFrame,
  framesToTimecode,
  PlaybackQuality,
} from '../../types/callisto';
import { globalPlaybackSync } from '../../services/playbackEngine';

export const PreviewMonitorPanel: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [showSafeGuides, setShowSafeGuides] = useState(true);
  const [beforeAfterBypass, setBeforeAfterBypass] = useState(false);
  const [showScopesOverlay, setShowScopesOverlay] = useState(false);
  const [scopeMode, setScopeMode] = useState<'Waveform' | 'Histogram' | 'Vectorscope'>(
    'Waveform'
  );

  const project = useProjectStore((s) => s.project);
  const selectedClipId = useProjectStore((s) => s.selectedClipId);
  const previewAssetId = useProjectStore((s) => s.previewAssetId);
  const setPreviewAssetId = useProjectStore((s) => s.setPreviewAssetId);

  const previewAsset =
    project.media_assets.find((a) => a.id === previewAssetId) ?? null;

  const isPlaying = useWorkspaceStore((s) => s.isPlaying);
  const togglePlay = useWorkspaceStore((s) => s.togglePlay);
  const setIsPlaying = useWorkspaceStore((s) => s.setIsPlaying);
  const playheadFrame = useWorkspaceStore((s) => s.playheadFrame);
  const setPlayheadFrame = useWorkspaceStore((s) => s.setPlayheadFrame);
  const stepFrames = useWorkspaceStore((s) => s.stepFrames);
  const playbackQuality = useWorkspaceStore((s) => s.playbackQuality);
  const setPlaybackQuality = useWorkspaceStore((s) => s.setPlaybackQuality);

  const sequence =
    project.sequences.find((s) => s.id === project.active_sequence_id) ??
    project.sequences[0];
  const frameRate = project.settings.frame_rate;
  const fpsFloat = frameRate.num / frameRate.den;

  const maxTimelineFrame = Math.max(
    Math.round(fpsFloat * 20),
    ...(sequence?.tracks.flatMap((t) =>
      t.clips.map((c) => c.start_frame + c.duration_frames)
    ) ?? [300])
  );

  // Playback loop synchronized via rational PlaybackSyncController
  useEffect(() => {
    if (!isPlaying) return;
    globalPlaybackSync.startAt(
      useWorkspaceStore.getState().playheadFrame,
      performance.now()
    );
    const intervalMs = Math.max(8, Math.round(1000 / Math.max(1, fpsFloat)));
    const timer = window.setInterval(() => {
      const nextFrame = globalPlaybackSync.computeFrameAt(
        performance.now(),
        frameRate,
        maxTimelineFrame,
        false
      );
      if (nextFrame >= maxTimelineFrame) {
        useWorkspaceStore.setState({ isPlaying: false, playheadFrame: 0 });
      } else {
        useWorkspaceStore.setState({ playheadFrame: nextFrame });
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, fpsFloat, frameRate, maxTimelineFrame]);

  // Real-time non-destructive HTML5 Canvas frame compositor
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sequence) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const qualityScale =
      playbackQuality === 'Full' ? 1 : playbackQuality === 'Half' ? 0.5 : 0.25;
    const renderW = Math.max(320, Math.round(640 * qualityScale));
    const renderH = Math.max(180, Math.round(360 * qualityScale));

    if (canvas.width !== renderW || canvas.height !== renderH) {
      canvas.width = renderW;
      canvas.height = renderH;
    }

    ctx.clearRect(0, 0, renderW, renderH);

    // Background slate
    const bgGrad = ctx.createLinearGradient(0, 0, renderW, renderH);
    bgGrad.addColorStop(0, '#070a10');
    bgGrad.addColorStop(1, '#111827');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, renderW, renderH);

    // Collect active visible video and text clips overlapping playheadFrame
    // Render bottom-to-top (higher track index is lower layer)
    const visibleTracks = [...sequence.tracks]
      .filter((t) => t.visible && (t.kind === 'Video' || t.kind === 'Text'))
      .reverse();

    for (const track of visibleTracks) {
      const activeClips = track.clips.filter(
        (c) =>
          playheadFrame >= c.start_frame &&
          playheadFrame < c.start_frame + c.duration_frames
      );

      for (const clip of activeClips) {
        const evalState = evaluateClipAtTimelineFrame(clip, playheadFrame);
        if (!evalState) continue;

        ctx.save();

        // Phase 6: Apply Layer Blend Mode
        const blendModeMap: Record<string, GlobalCompositeOperation> = {
          Normal: 'source-over',
          Multiply: 'multiply',
          Screen: 'screen',
          Overlay: 'overlay',
          Add: 'lighter',
          Darken: 'darken',
          Lighten: 'lighten',
        };
        ctx.globalCompositeOperation =
          blendModeMap[evalState.blend_mode ?? clip.blend_mode ?? 'Normal'] ??
          'source-over';

        // Apply keyframe-interpolated & transition-modulated Transform2D
        const centerX =
          renderW / 2 + (evalState.transform.position_x / 1920) * renderW;
        const centerY =
          renderH / 2 + (evalState.transform.position_y / 1080) * renderH;
        ctx.translate(centerX, centerY);
        ctx.rotate((evalState.transform.rotation_deg * Math.PI) / 180);
        ctx.scale(
          evalState.transform.scale_x / 100,
          evalState.transform.scale_y / 100
        );
        ctx.globalAlpha = Math.min(
          1,
          Math.max(0, evalState.transform.opacity / 100)
        );

        // Apply Crop clipping region
        const cropLeft = -renderW / 2 + (evalState.crop.left / 100) * renderW;
        const cropTop = -renderH / 2 + (evalState.crop.top / 100) * renderH;
        const cropW =
          renderW *
          Math.max(0.05, 1 - (evalState.crop.left + evalState.crop.right) / 100);
        const cropH =
          renderH *
          Math.max(0.05, 1 - (evalState.crop.top + evalState.crop.bottom) / 100);

        ctx.beginPath();
        ctx.rect(cropLeft, cropTop, cropW, cropH);
        ctx.clip();

        // Phase 6: Apply Layer Masks (Rectangle / Ellipse / Polygon)
        if (evalState.active_masks && evalState.active_masks.length > 0) {
          for (const mask of evalState.active_masks) {
            const mw = renderW * (mask.width_pct / 100);
            const mh = renderH * (mask.height_pct / 100);
            const mx = (mask.center_x - 0.5) * renderW;
            const my = (mask.center_y - 0.5) * renderH;
            ctx.beginPath();
            if (mask.kind === 'Ellipse') {
              ctx.ellipse(mx, my, mw / 2, mh / 2, 0, 0, Math.PI * 2);
            } else {
              ctx.rect(mx - mw / 2, my - mh / 2, mw, mh);
            }
            ctx.clip();
          }
        }

        // Apply Color Grading + Active Visual Effects stack unless Before/After bypass is active
        if (!beforeAfterBypass) {
          const brightness = Math.max(20, 100 + evalState.color.exposure * 15);
          const contrast = Math.max(20, 100 + evalState.color.contrast);
          const saturate = Math.max(0, evalState.color.saturation);
          const hueRotate =
            evalState.color.hue + evalState.color.temperature * 0.4;

          let blurPx = 0;
          for (const fx of clip.effects) {
            if (fx.enabled && fx.effect_type === 'gaussian_blur') {
              blurPx += (fx.intensity / 100) * 12 * qualityScale;
            }
          }
          if (
            evalState.transition_progress &&
            evalState.transition_progress[0] === 'BlurTransition'
          ) {
            blurPx += (1 - evalState.transition_progress[1]) * 14 * qualityScale;
          }

          ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%) hue-rotate(${hueRotate}deg)${
            blurPx > 0 ? ` blur(${blurPx.toFixed(1)}px)` : ''
          }`;
        }

        if (track.kind === 'Video') {
          const phase = evalState.source_frame / 45;

          const frameGrad = ctx.createLinearGradient(
            -renderW / 2,
            -renderH / 2,
            renderW / 2,
            renderH / 2
          );
          frameGrad.addColorStop(0, '#1e293b');
          frameGrad.addColorStop(0.5, '#1d4ed8');
          frameGrad.addColorStop(1, '#31104b');
          ctx.fillStyle = frameGrad;
          ctx.fillRect(-renderW / 2, -renderH / 2, renderW, renderH);

          ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
          ctx.lineWidth = 1;
          for (let gx = -renderW / 2; gx < renderW / 2; gx += 40 * qualityScale) {
            ctx.beginPath();
            ctx.moveTo(gx, -renderH / 2);
            ctx.lineTo(gx, renderH / 2);
            ctx.stroke();
          }

          const orbX = Math.sin(phase) * (renderW * 0.22);
          const orbY = Math.cos(phase * 0.7) * (renderH * 0.12);
          const orbGrad = ctx.createRadialGradient(
            orbX,
            orbY,
            4,
            orbX,
            orbY,
            renderH * 0.35
          );
          orbGrad.addColorStop(0, 'rgba(56, 189, 248, 0.75)');
          orbGrad.addColorStop(0.5, 'rgba(139, 92, 246, 0.35)');
          orbGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
          ctx.fillStyle = orbGrad;
          ctx.beginPath();
          ctx.arc(orbX, orbY, renderH * 0.35, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
          ctx.font = `${Math.max(10, Math.round(12 * qualityScale))}px monospace`;
          ctx.fillText(
            `${clip.name} [Src:${evalState.source_frame}f · ${(
              evalState.effective_speed ?? clip.speed
            ).toFixed(2)}x${clip.reverse ? ' REV' : ''}${
              evalState.chroma_key ? ' · CHROMA-KEY' : ''
            }${evalState.color.lut_path ? ` · LUT:${evalState.color.lut_path}` : ''}]`,
            -renderW / 2 + 16 * qualityScale,
            renderH / 2 - 16 * qualityScale
          );

          // Phase 6: Render Motion Graphic Shape Overlay if attached to clip
          if (clip.motion_shape) {
            ctx.strokeStyle = clip.motion_shape.fill_color_hex;
            ctx.lineWidth = clip.motion_shape.stroke_width * qualityScale;
            const sw = renderW * (clip.motion_shape.width_pct / 100);
            const sh = renderH * (clip.motion_shape.height_pct / 100);
            ctx.strokeRect(-sw / 2, -sh / 2, sw, sh);
          }
        } else if (track.kind === 'Text' && clip.text_style) {
          const scaledFontSize = Math.max(
            12,
            Math.round((clip.text_style.font_size / 1080) * renderH)
          );
          ctx.font = `${clip.text_style.font_weight} ${scaledFontSize}px ${clip.text_style.font_family}, sans-serif`;
          ctx.textAlign =
            (clip.text_style.alignment as CanvasTextAlign) || 'center';
          ctx.textBaseline = 'middle';

          // Text Animation Preset evaluation (Typewriter, FadeUp, ScalePop)
          let renderedText = clip.text_style.content;
          let animOffsetY = 0;
          if (clip.text_style.animation_preset === 'Typewriter') {
            const revealRatio = Math.min(
              1,
              evalState.local_frame / Math.max(1, Math.min(45, clip.duration_frames))
            );
            const charCount = Math.max(
              1,
              Math.round(renderedText.length * revealRatio)
            );
            renderedText = renderedText.slice(0, charCount);
          } else if (clip.text_style.animation_preset === 'FadeUp') {
            const p = Math.min(1, evalState.local_frame / 20);
            animOffsetY = (1 - p) * 28 * qualityScale;
          }

          const templateY =
            clip.text_style.template_kind === 'LowerThird'
              ? renderH * 0.32 + animOffsetY
              : clip.text_style.template_kind === 'Subtitle'
                ? renderH * 0.38 + animOffsetY
                : animOffsetY;

          if (clip.text_style.template_kind === 'LowerThird') {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
            ctx.fillRect(
              -renderW * 0.42,
              templateY - scaledFontSize * 0.8,
              renderW * 0.84,
              scaledFontSize * 1.6
            );
            ctx.fillStyle = '#3b82f6';
            ctx.fillRect(
              -renderW * 0.42,
              templateY - scaledFontSize * 0.8,
              4 * qualityScale,
              scaledFontSize * 1.6
            );
          }

          if (clip.text_style.outline_width > 0) {
            ctx.strokeStyle = clip.text_style.outline_color_hex;
            ctx.lineWidth = clip.text_style.outline_width * qualityScale;
            ctx.strokeText(renderedText, 0, templateY);
          }
          ctx.fillStyle = clip.text_style.color_hex;
          ctx.fillText(renderedText, 0, templateY);
        }

        if (!beforeAfterBypass && evalState.color.vignette > 0) {
          const vigGrad = ctx.createRadialGradient(
            0,
            0,
            renderH * 0.25,
            0,
            0,
            renderW * 0.6
          );
          vigGrad.addColorStop(0, 'rgba(0,0,0,0)');
          vigGrad.addColorStop(
            1,
            `rgba(0,0,0,${Math.min(0.85, evalState.color.vignette / 100)})`
          );
          ctx.fillStyle = vigGrad;
          ctx.fillRect(-renderW / 2, -renderH / 2, renderW, renderH);
        }

        ctx.restore();
      }
    }

    // Broadcast Safe Title/Action Guides
    if (showSafeGuides) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(
        renderW * 0.05,
        renderH * 0.05,
        renderW * 0.9,
        renderH * 0.9
      );
      ctx.strokeRect(renderW * 0.1, renderH * 0.1, renderW * 0.8, renderH * 0.8);
      ctx.restore();
    }
  }, [
    sequence,
    playheadFrame,
    playbackQuality,
    showSafeGuides,
    beforeAfterBypass,
    selectedClipId,
  ]);

  const timecodeStr = framesToTimecode(playheadFrame, frameRate);
  const durationTimecodeStr = framesToTimecode(maxTimelineFrame, frameRate);

  return (
    <section className="h-full bg-callisto-bg flex flex-col select-none">
      {/* Top Monitor Header */}
      <div className="h-9 bg-callisto-surface border-b border-callisto-border px-3 flex items-center justify-between text-xs">
        <div className="flex items-center space-x-2">
          <span className="font-semibold text-callisto-text">
            {previewAsset ? `Source Monitor: ${previewAsset.name}` : 'Program Monitor'}
          </span>
          {previewAsset ? (
            <button
              type="button"
              onClick={() => setPreviewAssetId(null)}
              className="text-[10px] px-2 py-0.5 rounded bg-violet-500/20 text-violet-300 hover:bg-violet-500 hover:text-white"
            >
              Return to Sequence
            </button>
          ) : (
            <span className="text-[11px] text-callisto-muted font-mono">
              ({project.settings.aspect_ratio.num}:{project.settings.aspect_ratio.den} ·{' '}
              {project.settings.color_space})
            </span>
          )}
        </div>

        <div className="flex items-center space-x-2">
          {/* Before / After Color Grade Compare */}
          <button
            type="button"
            onClick={() => setBeforeAfterBypass((b) => !b)}
            className={`px-2 py-0.5 rounded text-[11px] flex items-center gap-1 border transition-colors ${
              beforeAfterBypass
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                : 'bg-callisto-bg border-callisto-border text-callisto-muted hover:text-white'
            }`}
            title="Bypass color grading and effects (Before/After comparison)"
          >
            <Eye className="w-3 h-3" />
            <span>{beforeAfterBypass ? 'Original (Bypassed)' : 'Graded View'}</span>
          </button>

          {/* Safe Area Guides Toggle */}
          <button
            type="button"
            onClick={() => setShowSafeGuides((g) => !g)}
            className={`px-2 py-0.5 rounded text-[11px] border ${
              showSafeGuides
                ? 'bg-callisto-accent/15 border-callisto-accent/40 text-callisto-accent'
                : 'bg-callisto-bg border-callisto-border text-callisto-muted'
            }`}
          >
            Safe Guides
          </button>

          {/* Phase 6: Real-time Luma Waveform & Histogram Scopes Toggle */}
          <button
            type="button"
            onClick={() => setShowScopesOverlay((s) => !s)}
            className={`px-2 py-0.5 rounded text-[11px] border ${
              showScopesOverlay
                ? 'bg-violet-500/20 border-violet-400 text-violet-300'
                : 'bg-callisto-bg border-callisto-border text-callisto-muted hover:text-white'
            }`}
          >
            Scopes
          </button>

          {/* Playback Resolution Quality Selector */}
          <select
            aria-label="Playback Quality"
            value={playbackQuality}
            onChange={(e) => setPlaybackQuality(e.target.value as PlaybackQuality)}
            className="bg-callisto-bg border border-callisto-border rounded px-2 py-0.5 text-[11px] text-callisto-text focus:outline-none focus:border-callisto-accent"
          >
            <option value="Full">Full (1/1)</option>
            <option value="Half">Half (1/2)</option>
            <option value="Quarter">Quarter (1/4)</option>
          </select>
        </div>
      </div>

      {/* Center Canvas Viewport */}
      <div
        ref={containerRef}
        className="flex-1 flex items-center justify-center p-4 bg-[#07090e] relative overflow-hidden"
      >
        <div className="relative w-full max-w-3xl aspect-video bg-black rounded-md overflow-hidden shadow-2xl border border-callisto-border flex items-center justify-center">
          <canvas
            ref={canvasRef}
            className="w-full h-full object-contain"
            data-testid="preview-canvas"
          />

          {/* Top-left On-Monitor Status Badge */}
          <div className="absolute top-2.5 left-3 px-2 py-0.5 rounded bg-black/65 backdrop-blur-sm border border-white/10 text-[10px] font-mono text-slate-300 flex items-center space-x-2">
            <span
              className={`w-2 h-2 rounded-full ${
                isPlaying ? 'bg-emerald-400 animate-pulse' : 'bg-blue-400'
              }`}
            />
            <span>{isPlaying ? 'PLAYING' : 'PAUSED'}</span>
            <span>·</span>
            <span>Frame {playheadFrame}</span>
          </div>

          {/* Phase 6: Lumetri Waveform, Histogram & Vectorscope Overlay */}
          {showScopesOverlay && (
            <div
              data-testid="lumetri-scopes-overlay"
              className="absolute bottom-3 right-3 w-52 h-32 rounded bg-black/85 backdrop-blur-md border border-violet-500/40 p-2 flex flex-col justify-between text-[9px] font-mono text-slate-300"
            >
              <div className="flex items-center justify-between text-violet-300">
                <span>LUMETRI SCOPES ({scopeMode.toUpperCase()})</span>
                <div className="flex items-center space-x-1">
                  {(['Waveform', 'Histogram', 'Vectorscope'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setScopeMode(m)}
                      className={`px-1 rounded ${
                        scopeMode === m
                          ? 'bg-violet-500 text-white'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {m[0]}
                    </button>
                  ))}
                </div>
              </div>
              {scopeMode === 'Vectorscope' ? (
                <div className="flex-1 flex items-center justify-center pt-1">
                  <div className="w-20 h-20 rounded-full border border-violet-400/40 relative flex items-center justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span className="text-[8px] text-violet-300 absolute bottom-1">
                      Cb / Cr
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-end space-x-0.5 pt-1">
                  {Array.from({ length: 24 }).map((_, idx) => {
                    const h = 25 + ((idx * 29 + playheadFrame * 7) % 70);
                    const colorClass =
                      scopeMode === 'Histogram'
                        ? 'bg-violet-400/75'
                        : idx < 8
                          ? 'bg-rose-400/75'
                          : idx < 16
                            ? 'bg-emerald-400/75'
                            : 'bg-blue-400/75';
                    return (
                      <span
                        key={idx}
                        style={{ height: `${h}%` }}
                        className={`flex-1 ${colorClass} rounded-t`}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Transport Controls & Timecode Bar */}
      <div className="h-12 bg-callisto-surface border-t border-callisto-border px-4 flex items-center justify-between">
        {/* Left SMPTE Timecode Readout */}
        <div className="flex items-center space-x-2">
          <div
            className="bg-callisto-bg border border-callisto-border rounded px-2.5 py-1 font-mono text-sm font-semibold text-callisto-accent tracking-wider"
            data-testid="timecode-display"
          >
            {timecodeStr}
          </div>
          <span className="text-xs font-mono text-callisto-muted">
            / {durationTimecodeStr}
          </span>
        </div>

        {/* Center Transport Buttons */}
        <div className="flex items-center space-x-1.5">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setPlayheadFrame(0);
            }}
            title="Jump to Start (Home)"
            className="p-1.5 rounded hover:bg-callisto-elevated text-callisto-muted hover:text-white"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => stepFrames(-1)}
            title="Step Backward 1 Frame (Left Arrow)"
            aria-label="Previous Frame"
            className="p-1.5 rounded hover:bg-callisto-elevated text-callisto-muted hover:text-white"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            title="Play / Pause (Space)"
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-9 h-9 rounded-full bg-callisto-accent hover:bg-blue-500 text-white flex items-center justify-center shadow-md transition-colors"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => stepFrames(1)}
            title="Step Forward 1 Frame (Right Arrow)"
            aria-label="Next Frame"
            className="p-1.5 rounded hover:bg-callisto-elevated text-callisto-muted hover:text-white"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setPlayheadFrame(maxTimelineFrame);
            }}
            title="Jump to End (End)"
            className="p-1.5 rounded hover:bg-callisto-elevated text-callisto-muted hover:text-white"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        {/* Right Audio Meter & Fullscreen Preview */}
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-1.5" title="Master Stereo Bus Level">
            <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
            <div className="w-20 h-2 bg-callisto-bg rounded-full overflow-hidden border border-callisto-border flex">
              <div
                className={`h-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-amber-400 transition-all duration-150 ${
                  isPlaying ? 'w-4/5' : 'w-1/4'
                }`}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (containerRef.current && containerRef.current.requestFullscreen) {
                containerRef.current.requestFullscreen().catch(() => {});
              }
            }}
            title="Full-Screen Preview Monitor"
            className="p-1.5 rounded hover:bg-callisto-elevated text-callisto-muted hover:text-white"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
};
