import React, { useEffect, useRef, useState } from 'react';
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
  Link,
  Flag,
  MoveHorizontal,
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { computeMagneticSnapFrame, framesToTimecode } from '../../types/callisto';

type DragMode =
  | {
      kind: 'move';
      clipId: string;
      initialStartFrame: number;
      initialMouseX: number;
    }
  | {
      kind: 'trim-left';
      clipId: string;
      initialStartFrame: number;
      initialDurationFrames: number;
      initialMouseX: number;
    }
  | {
      kind: 'trim-right';
      clipId: string;
      initialStartFrame: number;
      initialDurationFrames: number;
      initialMouseX: number;
    };

export const TimelinePanel: React.FC = () => {
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<DragMode | null>(null);
  const [activeSnapLabel, setActiveSnapLabel] = useState<string | null>(null);

  const project = useProjectStore((s) => s.project);
  const selectedClipId = useProjectStore((s) => s.selectedClipId);
  const secondarySelectedClipId = useProjectStore((s) => s.secondarySelectedClipId);
  const selectClip = useProjectStore((s) => s.selectClip);
  const addTrack = useProjectStore((s) => s.addTrack);
  const toggleTrackFlag = useProjectStore((s) => s.toggleTrackFlag);
  const addClipToTrack = useProjectStore((s) => s.addClipToTrack);
  const splitClipAtFrame = useProjectStore((s) => s.splitClipAtFrame);
  const moveClipToFrame = useProjectStore((s) => s.moveClipToFrame);
  const trimClipBounds = useProjectStore((s) => s.trimClipBounds);
  const slipClipSource = useProjectStore((s) => s.slipClipSource);
  const setActiveSequenceId = useProjectStore((s) => s.setActiveSequenceId);

  const activeTool = useWorkspaceStore((s) => s.activeTool);
  const playheadFrame = useWorkspaceStore((s) => s.playheadFrame);
  const setPlayheadFrame = useWorkspaceStore((s) => s.setPlayheadFrame);
  const timelineZoom = useWorkspaceStore((s) => s.timelineZoom);
  const snapEnabled = useWorkspaceStore((s) => s.snapEnabled);

  const sequence =
    project.sequences.find((s) => s.id === project.active_sequence_id) ??
    project.sequences[0];
  const frameRate = project.settings.frame_rate;
  const fpsBase = Math.max(1, Math.round(frameRate.num / frameRate.den));
  const totalFrames = Math.max(
    fpsBase * 30,
    ...(sequence?.tracks.flatMap((t) =>
      t.clips.map((c) => c.start_frame + c.duration_frames + fpsBase * 5)
    ) ?? [900])
  );

  const timelineWidthPx = Math.max(900, Math.round(totalFrames * timelineZoom));

  const selectedClip =
    sequence?.tracks
      .flatMap((t) => t.clips)
      .find((c) => c.id === selectedClipId) ?? null;

  // Interactive mouse drag handler for clip move, left-trim, and right-trim
  useEffect(() => {
    if (!dragState || !sequence) return;

    const handleMouseMove = (e: MouseEvent) => {
      const deltaPx = e.clientX - dragState.initialMouseX;
      const deltaFrames = Math.round(deltaPx / timelineZoom);

      if (dragState.kind === 'move') {
        let candidateStart = Math.max(0, dragState.initialStartFrame + deltaFrames);
        if (snapEnabled) {
          const snap = computeMagneticSnapFrame(
            sequence,
            candidateStart,
            playheadFrame,
            6,
            dragState.clipId
          );
          candidateStart = snap.snapped_frame;
          setActiveSnapLabel(snap.snap_source);
        } else {
          setActiveSnapLabel(null);
        }
        moveClipToFrame(dragState.clipId, null, candidateStart);
      } else if (dragState.kind === 'trim-left') {
        const maxShift = dragState.initialDurationFrames - 5;
        const clampedDelta = Math.min(maxShift, deltaFrames);
        let newStart = Math.max(0, dragState.initialStartFrame + clampedDelta);
        if (snapEnabled) {
          const snap = computeMagneticSnapFrame(
            sequence,
            newStart,
            playheadFrame,
            5,
            dragState.clipId
          );
          newStart = snap.snapped_frame;
          setActiveSnapLabel(snap.snap_source);
        }
        const actualShift = newStart - dragState.initialStartFrame;
        const newDuration = Math.max(5, dragState.initialDurationFrames - actualShift);
        trimClipBounds(dragState.clipId, newStart, newDuration);
      } else if (dragState.kind === 'trim-right') {
        let newEnd = Math.max(
          dragState.initialStartFrame + 5,
          dragState.initialStartFrame + dragState.initialDurationFrames + deltaFrames
        );
        if (snapEnabled) {
          const snap = computeMagneticSnapFrame(
            sequence,
            newEnd,
            playheadFrame,
            5,
            dragState.clipId
          );
          newEnd = Math.max(dragState.initialStartFrame + 5, snap.snapped_frame);
          setActiveSnapLabel(snap.snap_source);
        }
        const newDuration = Math.max(5, newEnd - dragState.initialStartFrame);
        trimClipBounds(dragState.clipId, dragState.initialStartFrame, newDuration);
      }
    };

    const handleMouseUp = () => {
      setDragState(null);
      setActiveSnapLabel(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [
    dragState,
    sequence,
    timelineZoom,
    snapEnabled,
    playheadFrame,
    moveClipToFrame,
    trimClipBounds,
  ]);

  const handleRulerScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const offsetX = Math.max(0, e.clientX - rect.left);
    let targetFrame = Math.round(offsetX / timelineZoom);

    if (snapEnabled && sequence) {
      const snap = computeMagneticSnapFrame(sequence, targetFrame, playheadFrame, 5, null);
      targetFrame = snap.snapped_frame;
      setActiveSnapLabel(snap.snap_source);
    }

    setPlayheadFrame(targetFrame);
  };

  const handleTrackDrop = (
    e: React.DragEvent<HTMLDivElement>,
    targetTrackId: string
  ) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const dropX = Math.max(0, e.clientX - rect.left);
    let dropFrame = Math.round(dropX / timelineZoom);

    if (snapEnabled && sequence) {
      const snap = computeMagneticSnapFrame(sequence, dropFrame, playheadFrame, 6, null);
      dropFrame = snap.snapped_frame;
    }

    // 1. Check if a MediaAsset from MediaLibraryPanel was dragged onto this track
    const assetId = e.dataTransfer.getData('application/x-callisto-asset-id');
    if (assetId) {
      const asset = project.media_assets.find((a) => a.id === assetId);
      if (asset) {
        addClipToTrack(
          targetTrackId,
          asset.name,
          dropFrame,
          asset.duration_frames,
          asset.id,
          null
        );
      }
      return;
    }

    // 2. Check if an existing timeline clip was dragged across tracks
    const draggedClipId = e.dataTransfer.getData('application/x-callisto-clip-id');
    if (draggedClipId) {
      moveClipToFrame(draggedClipId, targetTrackId, dropFrame);
    }
  };

  const tickStepFrames = timelineZoom < 1.2 ? fpsBase * 5 : fpsBase * 2;
  const ticks: number[] = [];
  for (let f = 0; f <= totalFrames; f += tickStepFrames) {
    ticks.push(f);
  }

  return (
    <section className="h-full bg-callisto-panel border-t border-callisto-border flex flex-col text-xs select-none">
      {/* Timeline Header Bar + Nested Sequence Tabs */}
      <div className="h-8 bg-callisto-surface border-b border-callisto-border px-3 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <div className="flex items-center space-x-1">
            {project.sequences.map((seq) => {
              const isActiveSeq = seq.id === sequence?.id;
              return (
                <button
                  key={seq.id}
                  type="button"
                  onClick={() => setActiveSequenceId(seq.id)}
                  data-testid={`sequence-tab-${seq.id}`}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                    isActiveSeq
                      ? 'bg-callisto-accent text-white'
                      : 'bg-callisto-bg text-callisto-muted hover:text-white border border-callisto-border'
                  }`}
                >
                  {seq.name}
                </button>
              );
            })}
          </div>
          <span className="text-[11px] font-mono text-callisto-accent">
            Playhead: {framesToTimecode(playheadFrame, frameRate)} ({playheadFrame}f)
          </span>

          {activeSnapLabel && (
            <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono">
              Snapped: {activeSnapLabel}
            </span>
          )}
        </div>

        {/* Selected Clip Quick Frame Nudge / Slip Controls + Add Tracks */}
        <div className="flex items-center space-x-1.5">
          {selectedClip && (
            <div className="flex items-center space-x-1 pr-2 mr-1 border-r border-callisto-border">
              <button
                type="button"
                onClick={() =>
                  moveClipToFrame(
                    selectedClip.id,
                    null,
                    Math.max(0, selectedClip.start_frame - 5)
                  )
                }
                title="Nudge Selected Clip Left (-5 frames)"
                className="px-1.5 py-0.5 rounded bg-callisto-bg hover:bg-callisto-elevated text-callisto-muted hover:text-white font-mono text-[10px]"
              >
                -5f
              </button>
              <button
                type="button"
                onClick={() =>
                  moveClipToFrame(selectedClip.id, null, selectedClip.start_frame + 5)
                }
                title="Nudge Selected Clip Right (+5 frames)"
                className="px-1.5 py-0.5 rounded bg-callisto-bg hover:bg-callisto-elevated text-callisto-muted hover:text-white font-mono text-[10px]"
              >
                +5f
              </button>
              <button
                type="button"
                onClick={() => slipClipSource(selectedClip.id, 10)}
                title="Slip Clip Source In/Out (+10 frames)"
                className="px-1.5 py-0.5 rounded bg-callisto-bg hover:bg-callisto-elevated text-cyan-300 flex items-center gap-0.5 font-mono text-[10px]"
              >
                <MoveHorizontal className="w-2.5 h-2.5" />
                <span>Slip +10f</span>
              </button>
            </div>
          )}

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
            {/* Timecode Ruler + Sequence Markers */}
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

              {/* Timeline Markers on Ruler */}
              {(sequence?.markers ?? []).map((marker) => (
                <div
                  key={marker.id}
                  style={{ left: `${marker.frame * timelineZoom}px` }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPlayheadFrame(marker.frame);
                  }}
                  title={`${marker.label} (${marker.frame}f)`}
                  data-testid={`timeline-marker-${marker.id}`}
                  className="absolute top-0.5 flex items-center gap-0.5 px-1 py-0.2 rounded bg-amber-500/25 border border-amber-400 text-amber-300 text-[9px] font-mono z-30"
                >
                  <Flag className="w-2.5 h-2.5 fill-amber-400" />
                  <span>{marker.label}</span>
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
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => handleTrackDrop(e, track.id)}
                  data-testid={`timeline-track-${track.id}`}
                  className={`relative transition-opacity ${
                    track.locked ? 'bg-stripes opacity-75' : ''
                  } ${!track.visible ? 'opacity-40' : ''}`}
                >
                  {track.clips.map((clip) => {
                    const leftPx = clip.start_frame * timelineZoom;
                    const widthPx = Math.max(28, clip.duration_frames * timelineZoom);
                    const isSelected =
                      clip.id === selectedClipId || clip.id === secondarySelectedClipId;

                    const bgClass =
                      track.kind === 'Text'
                        ? 'from-violet-600/85 to-purple-800/85 border-violet-400'
                        : track.kind === 'Audio'
                          ? 'from-emerald-600/85 to-teal-800/85 border-emerald-400'
                          : 'from-blue-600/85 to-indigo-800/85 border-blue-400';

                    return (
                      <div
                        key={clip.id}
                        draggable={!track.locked}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/x-callisto-clip-id', clip.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onMouseDown={(e) => {
                          if (track.locked || activeTool === 'split') return;
                          if (e.button !== 0) return;
                          setDragState({
                            kind: 'move',
                            clipId: clip.id,
                            initialStartFrame: clip.start_frame,
                            initialMouseX: e.clientX,
                          });
                        }}
                        style={{
                          left: `${leftPx}px`,
                          width: `${widthPx}px`,
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          selectClip(clip.id, track.id, e.shiftKey);
                          if (activeTool === 'split') {
                            splitClipAtFrame(clip.id, playheadFrame);
                          }
                        }}
                        onDoubleClick={() => {
                          if (clip.nested_sequence_id) {
                            setActiveSequenceId(clip.nested_sequence_id);
                          }
                        }}
                        data-testid={`timeline-clip-${clip.id}`}
                        className={`absolute top-1.5 bottom-1.5 rounded-md bg-gradient-to-r ${bgClass} border px-2.5 py-1 flex flex-col justify-between cursor-grab active:cursor-grabbing overflow-hidden shadow-md transition-shadow ${
                          isSelected
                            ? 'ring-2 ring-white border-white z-10'
                            : 'border-white/25 hover:border-white/70'
                        }`}
                      >
                        {/* Left Frame-Accurate Trim Handle */}
                        {!track.locked && (
                          <div
                            title="Drag left edge to trim clip in-point"
                            data-testid={`trim-left-${clip.id}`}
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              selectClip(clip.id, track.id);
                              setDragState({
                                kind: 'trim-left',
                                clipId: clip.id,
                                initialStartFrame: clip.start_frame,
                                initialDurationFrames: clip.duration_frames,
                                initialMouseX: e.clientX,
                              });
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (clip.duration_frames > 15) {
                                trimClipBounds(
                                  clip.id,
                                  clip.start_frame + 10,
                                  clip.duration_frames - 10
                                );
                              }
                            }}
                            className="absolute left-0 top-0 bottom-0 w-2 bg-white/30 hover:bg-amber-300 cursor-ew-resize z-20"
                          />
                        )}

                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-white text-[11px] truncate flex items-center gap-1">
                            {clip.group_id && (
                              <Link className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                            )}
                            {clip.name}
                          </span>
                          <span className="text-[10px] font-mono text-white/85 shrink-0">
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
                                Split
                              </span>
                            )}
                            <span>Out: {clip.source_out_frame}</span>
                          </div>
                        )}

                        {/* Right Frame-Accurate Trim Handle */}
                        {!track.locked && (
                          <div
                            title="Drag right edge to trim clip out-point"
                            data-testid={`trim-right-${clip.id}`}
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              selectClip(clip.id, track.id);
                              setDragState({
                                kind: 'trim-right',
                                clipId: clip.id,
                                initialStartFrame: clip.start_frame,
                                initialDurationFrames: clip.duration_frames,
                                initialMouseX: e.clientX,
                              });
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              trimClipBounds(
                                clip.id,
                                clip.start_frame,
                                clip.duration_frames + 15
                              );
                            }}
                            className="absolute right-0 top-0 bottom-0 w-2 bg-white/30 hover:bg-amber-300 cursor-ew-resize z-20"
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
