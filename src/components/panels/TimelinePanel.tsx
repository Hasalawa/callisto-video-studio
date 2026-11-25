import React, { useRef } from 'react';
import {
  Lock,
  Unlock,
  Volume2,
  VolumeX,
  Eye,
  EyeOff,
  Plus,
  Video,
  Music,
  Type,
  Scissors,
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { framesToTimecode } from '../../types/callisto';

export const TimelinePanel: React.FC = () => {
  const rulerRef = useRef<HTMLDivElement | null>(null);

  const project = useProjectStore((s) => s.project);
  const selectedClipId = useProjectStore((s) => s.selectedClipId);
  const selectClip = useProjectStore((s) => s.selectClip);
  const addTrack = useProjectStore((s) => s.addTrack);
  const toggleTrackFlag = useProjectStore((s) => s.toggleTrackFlag);
  const splitClipAtFrame = useProjectStore((s) => s.splitClipAtFrame);
  const updateSelectedClip = useProjectStore((s) => s.updateSelectedClip);

  const activeTool = useWorkspaceStore((s) => s.activeTool);
  const playheadFrame = useWorkspaceStore((s) => s.playheadFrame);
  const setPlayheadFrame = useWorkspaceStore((s) => s.setPlayheadFrame);
  const timelineZoom = useWorkspaceStore((s) => s.timelineZoom);
  const snapEnabled = useWorkspaceStore((s) => s.snapEnabled);

  const sequence = project.sequences[0];
  const frameRate = project.settings.frame_rate;
  const fpsBase = Math.max(1, Math.round(frameRate.num / frameRate.den));
  const totalFrames = Math.max(
    fpsBase * 30,
    ...(sequence?.tracks.flatMap((t) =>
      t.clips.map((c) => c.start_frame + c.duration_frames + fpsBase * 5)
    ) ?? [900])
  );

  const timelineWidthPx = Math.max(900, Math.round(totalFrames * timelineZoom));

  const handleRulerScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const offsetX = Math.max(0, e.clientX - rect.left);
    let targetFrame = Math.round(offsetX / timelineZoom);

    if (snapEnabled && sequence) {
      // Magnetic snap to nearby clip boundaries within 6 frames
      const snapPoints = sequence.tracks.flatMap((t) =>
        t.clips.flatMap((c) => [c.start_frame, c.start_frame + c.duration_frames])
      );
      for (const pt of snapPoints) {
        if (Math.abs(targetFrame - pt) <= 5) {
          targetFrame = pt;
          break;
        }
      }
    }

    setPlayheadFrame(targetFrame);
  };

  // Generate ruler tick marks every 1 second (or 2 seconds when zoomed out)
  const tickStepFrames = timelineZoom < 1.2 ? fpsBase * 5 : fpsBase * 2;
  const ticks: number[] = [];
  for (let f = 0; f <= totalFrames; f += tickStepFrames) {
    ticks.push(f);
  }

  return (
    <section className="h-full bg-callisto-panel border-t border-callisto-border flex flex-col text-xs select-none">
      {/* Timeline Header Bar */}
      <div className="h-8 bg-callisto-surface border-b border-callisto-border px-3 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <span className="font-semibold text-callisto-text">
            Sequence: {sequence?.name ?? 'Main Sequence'}
          </span>
          <span className="text-[11px] font-mono text-callisto-accent">
            Playhead: {framesToTimecode(playheadFrame, frameRate)} ({playheadFrame}f)
          </span>
        </div>

        <div className="flex items-center space-x-1.5">
          <button
            type="button"
            onClick={() => addTrack('Video')}
            className="px-2 py-0.5 rounded bg-callisto-elevated hover:bg-callisto-border text-callisto-text flex items-center gap-1"
          >
            <Plus className="w-3 h-3 text-blue-400" />
            <span>Video Track</span>
          </button>
          <button
            type="button"
            onClick={() => addTrack('Audio')}
            className="px-2 py-0.5 rounded bg-callisto-elevated hover:bg-callisto-border text-callisto-text flex items-center gap-1"
          >
            <Plus className="w-3 h-3 text-emerald-400" />
            <span>Audio Track</span>
          </button>
          <button
            type="button"
            onClick={() => addTrack('Text')}
            className="px-2 py-0.5 rounded bg-callisto-elevated hover:bg-callisto-border text-callisto-text flex items-center gap-1"
          >
            <Plus className="w-3 h-3 text-violet-400" />
            <span>Text Track</span>
          </button>
        </div>
      </div>

      {/* Main Split Timeline Body (Left Track Headers + Right Scrollable Time Canvas) */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Track Header Column */}
        <div className="w-56 shrink-0 bg-callisto-surface border-r border-callisto-border flex flex-col">
          {/* Corner Ruler Spacer */}
          <div className="h-7 border-b border-callisto-border px-3 flex items-center justify-between text-[10px] text-callisto-muted uppercase tracking-wider">
            <span>Tracks</span>
            <span>Lock / Mute / Solo / Vis</span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-callisto-border">
            {sequence?.tracks.map((track) => (
              <div
                key={track.id}
                style={{ height: `${track.height_px}px` }}
                className="px-2.5 flex items-center justify-between bg-callisto-surface hover:bg-callisto-elevated/50 transition-colors"
              >
                <div className="flex items-center space-x-2 min-w-0">
                  {track.kind === 'Video' && <Video className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
                  {track.kind === 'Audio' && <Music className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                  {track.kind === 'Text' && <Type className="w-3.5 h-3.5 text-violet-400 shrink-0" />}
                  <span className="font-medium text-callisto-text truncate" title={track.name}>
                    {track.name}
                  </span>
                </div>

                <div className="flex items-center space-x-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleTrackFlag(track.id, 'locked')}
                    title={track.locked ? 'Unlock Track' : 'Lock Track'}
                    className={`p-1 rounded ${
                      track.locked
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'text-callisto-muted hover:text-white'
                    }`}
                  >
                    {track.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleTrackFlag(track.id, 'muted')}
                    title={track.muted ? 'Unmute Track' : 'Mute Track'}
                    className={`p-1 rounded ${
                      track.muted
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'text-callisto-muted hover:text-white'
                    }`}
                  >
                    {track.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleTrackFlag(track.id, 'solo')}
                    title="Solo Track"
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      track.solo
                        ? 'bg-amber-400 text-black'
                        : 'text-callisto-muted hover:text-white'
                    }`}
                  >
                    S
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleTrackFlag(track.id, 'visible')}
                    title={track.visible ? 'Hide Track' : 'Show Track'}
                    className={`p-1 rounded ${
                      !track.visible
                        ? 'bg-slate-700 text-slate-400'
                        : 'text-callisto-muted hover:text-white'
                    }`}
                  >
                    {track.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Scrollable Multi-Track Timeline Canvas */}
        <div className="flex-1 overflow-auto relative bg-[#0c1018]">
          <div style={{ width: `${timelineWidthPx}px` }} className="relative min-h-full">
            {/* Timecode Ruler */}
            <div
              ref={rulerRef}
              onClick={handleRulerScrub}
              data-testid="timeline-ruler"
              className="h-7 bg-callisto-bg border-b border-callisto-border relative cursor-pointer sticky top-0 z-20"
            >
              {ticks.map((tickFrame) => (
                <div
                  key={tickFrame}
                  style={{ left: `${tickFrame * timelineZoom}px` }}
                  className="absolute top-0 bottom-0 border-l border-callisto-border/70 pl-1 flex items-center text-[10px] font-mono text-callisto-muted pointer-events-none"
                >
                  {framesToTimecode(tickFrame, frameRate)}
                </div>
              ))}
            </div>

            {/* Track Lanes */}
            <div className="divide-y divide-callisto-border/70 relative">
              {sequence?.tracks.map((track) => (
                <div
                  key={track.id}
                  style={{ height: `${track.height_px}px` }}
                  onClick={handleRulerScrub}
                  className={`relative transition-opacity ${
                    track.locked ? 'bg-stripes opacity-75' : ''
                  } ${!track.visible ? 'opacity-40' : ''}`}
                >
                  {track.clips.map((clip) => {
                    const leftPx = clip.start_frame * timelineZoom;
                    const widthPx = Math.max(24, clip.duration_frames * timelineZoom);
                    const isSelected = clip.id === selectedClipId;

                    const bgClass =
                      track.kind === 'Text'
                        ? 'from-violet-600/80 to-purple-800/80 border-violet-400'
                        : track.kind === 'Audio'
                          ? 'from-emerald-600/80 to-teal-800/80 border-emerald-400'
                          : 'from-blue-600/80 to-indigo-800/80 border-blue-400';

                    return (
                      <div
                        key={clip.id}
                        style={{
                          left: `${leftPx}px`,
                          width: `${widthPx}px`,
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          selectClip(clip.id, track.id);
                          if (activeTool === 'split') {
                            splitClipAtFrame(clip.id, playheadFrame);
                          }
                        }}
                        data-testid={`timeline-clip-${clip.id}`}
                        className={`absolute top-1.5 bottom-1.5 rounded-md bg-gradient-to-r ${bgClass} border px-2 py-1 flex flex-col justify-between cursor-pointer overflow-hidden shadow-md transition-shadow ${
                          isSelected
                            ? 'ring-2 ring-white border-white z-10'
                            : 'border-white/25 hover:border-white/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-white text-[11px] truncate">
                            {clip.name}
                          </span>
                          <span className="text-[10px] font-mono text-white/80 shrink-0">
                            {clip.duration_frames}f
                          </span>
                        </div>

                        {/* Probed Audio Waveform or Filmstrip ticks */}
                        {track.kind === 'Audio' ? (
                          <div className="h-3 flex items-end space-x-0.5 opacity-80 overflow-hidden">
                            {(
                              project.media_assets.find((a) => a.id === clip.asset_id)
                                ?.waveform_peaks ??
                              Array.from({ length: 28 }, (_, i) => 0.25 + ((i * 37) % 75) / 100)
                            )
                              .slice(0, 32)
                              .map((peak, i) => (
                                <span
                                  key={i}
                                  style={{
                                    height: `${Math.max(20, Math.round(peak * 100))}%`,
                                  }}
                                  className="w-1 bg-emerald-200 rounded-t"
                                />
                              ))}
                          </div>
                        ) : (
                          <div className="flex items-center justify-between text-[9px] font-mono text-white/75">
                            <span>In: {clip.source_in_frame}</span>
                            {activeTool === 'split' && (
                              <span className="flex items-center gap-0.5 text-amber-200">
                                <Scissors className="w-2.5 h-2.5" />
                                Click to Split
                              </span>
                            )}
                            <span>Out: {clip.source_out_frame}</span>
                          </div>
                        )}

                        {/* Right Trim Handle (+30 frames or -30 frames quick nudge on double-click) */}
                        {isSelected && !track.locked && (
                          <div
                            title="Drag or click to extend clip duration (+15 frames)"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateSelectedClip((c) => ({
                                ...c,
                                duration_frames: c.duration_frames + 15,
                                source_out_frame: c.source_out_frame + 15,
                              }));
                            }}
                            className="absolute right-0 top-0 bottom-0 w-2 bg-white/40 hover:bg-white cursor-ew-resize"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>

            {/* Vertical Red Playhead Line */}
            <div
              style={{ left: `${playheadFrame * timelineZoom}px` }}
              className="absolute top-0 bottom-0 w-0.5 bg-rose-500 pointer-events-none z-30"
              data-testid="timeline-playhead"
            >
              <div className="w-3 h-3 -ml-[5px] bg-rose-500 rotate-45 rounded-xs shadow" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
