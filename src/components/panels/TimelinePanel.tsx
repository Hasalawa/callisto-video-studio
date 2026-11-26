import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  MoveHorizontal,
  ZoomIn,
  ZoomOut,
  CornerDownRight,
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import {
  Clip,
  computeMagneticSnapFrame,
  framesToTimecode,
} from '../../types/callisto';
import { TimelineRuler } from './timeline/TimelineRuler';
import { TimelineTrackHeader } from './timeline/TimelineTrackHeader';
import { TimelineClipBlock } from './timeline/TimelineClipBlock';
import { TimelineContextMenu } from './timeline/TimelineContextMenu';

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

interface ContextMenuState {
  x: number;
  y: number;
  clip: Clip;
  trackId: string;
}

export const TimelinePanel: React.FC = () => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<DragMode | null>(null);
  const [activeSnapLabel, setActiveSnapLabel] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [scrollLeftPx, setScrollLeftPx] = useState(0);
  const [viewportWidthPx, setViewportWidthPx] = useState(1400);

  const project = useProjectStore((s) => s.project);
  const selectedClipId = useProjectStore((s) => s.selectedClipId);
  const secondarySelectedClipId = useProjectStore((s) => s.secondarySelectedClipId);
  const selectedTrackId = useProjectStore((s) => s.selectedTrackId);
  const clipboardClip = useProjectStore((s) => s.clipboardClip);

  const selectClip = useProjectStore((s) => s.selectClip);
  const selectTrack = useProjectStore((s) => s.selectTrack);
  const addTrack = useProjectStore((s) => s.addTrack);
  const deleteTrack = useProjectStore((s) => s.deleteTrack);
  const renameTrack = useProjectStore((s) => s.renameTrack);
  const reorderTrack = useProjectStore((s) => s.reorderTrack);
  const toggleTrackFlag = useProjectStore((s) => s.toggleTrackFlag);
  const addClipToTrack = useProjectStore((s) => s.addClipToTrack);
  const insertClipRippleAtFrame = useProjectStore((s) => s.insertClipRippleAtFrame);
  const splitClipAtFrame = useProjectStore((s) => s.splitClipAtFrame);
  const moveClipToFrame = useProjectStore((s) => s.moveClipToFrame);
  const trimClipBounds = useProjectStore((s) => s.trimClipBounds);
  const slipClipSource = useProjectStore((s) => s.slipClipSource);
  const rippleDeleteClip = useProjectStore((s) => s.rippleDeleteClip);
  const deleteSelectedClip = useProjectStore((s) => s.deleteSelectedClip);
  const duplicateSelectedClip = useProjectStore((s) => s.duplicateSelectedClip);
  const copySelectedClip = useProjectStore((s) => s.copySelectedClip);
  const pasteClipboardClip = useProjectStore((s) => s.pasteClipboardClip);
  const groupSelectedClips = useProjectStore((s) => s.groupSelectedClips);
  const ungroupSelectedClips = useProjectStore((s) => s.ungroupSelectedClips);
  const nestSelectedClips = useProjectStore((s) => s.nestSelectedClips);
  const setActiveSequenceId = useProjectStore((s) => s.setActiveSequenceId);

  const activeTool = useWorkspaceStore((s) => s.activeTool);
  const playheadFrame = useWorkspaceStore((s) => s.playheadFrame);
  const setPlayheadFrame = useWorkspaceStore((s) => s.setPlayheadFrame);
  const timelineZoom = useWorkspaceStore((s) => s.timelineZoom);
  const setTimelineZoom = useWorkspaceStore((s) => s.setTimelineZoom);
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

  // Horizontal viewport windowing bounds (with 600px overscan on each side for smooth scrolling)
  const overscanPx = 600;
  const visibleStartFrame = Math.max(
    0,
    Math.floor((scrollLeftPx - overscanPx) / Math.max(0.1, timelineZoom))
  );
  const visibleEndFrame = Math.min(
    totalFrames,
    Math.ceil(
      (scrollLeftPx + viewportWidthPx + overscanPx) / Math.max(0.1, timelineZoom)
    )
  );

  const selectedClip =
    sequence?.tracks
      .flatMap((t) => t.clips)
      .find((c) => c.id === selectedClipId) ?? null;

  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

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
        if (e.altKey) {
          // Alt+Drop performs a Ripple Insert Edit
          insertClipRippleAtFrame(
            targetTrackId,
            asset.name,
            dropFrame,
            asset.duration_frames,
            asset.id,
            null
          );
        } else {
          addClipToTrack(
            targetTrackId,
            asset.name,
            dropFrame,
            asset.duration_frames,
            asset.id,
            null
          );
        }
      }
      return;
    }

    // 2. Check if an existing timeline clip was dragged across tracks
    const draggedClipId = e.dataTransfer.getData('application/x-callisto-clip-id');
    if (draggedClipId) {
      moveClipToFrame(draggedClipId, targetTrackId, dropFrame);
    }
  };

  return (
    <section className="h-full bg-callisto-panel border-t border-callisto-border flex flex-col text-xs select-none">
      {/* Timeline Header Bar + Nested Sequence Tabs + Zoom & Insert Controls */}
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

        {/* Selected Clip Quick Frame Nudge / Slip / Insert Controls + Zoom + Add Tracks */}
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
              <button
                type="button"
                onClick={() => {
                  const targetTrack =
                    selectedTrackId ?? sequence?.tracks[2]?.id ?? sequence?.tracks[0]?.id;
                  if (targetTrack) {
                    insertClipRippleAtFrame(
                      targetTrack,
                      `${selectedClip.name} (Insert)`,
                      playheadFrame,
                      selectedClip.duration_frames,
                      selectedClip.asset_id,
                      selectedClip.text_style?.content ?? null
                    );
                  }
                }}
                title="Ripple Insert Edit at Playhead"
                className="px-1.5 py-0.5 rounded bg-callisto-bg hover:bg-callisto-elevated text-emerald-300 flex items-center gap-0.5 font-mono text-[10px]"
              >
                <CornerDownRight className="w-2.5 h-2.5" />
                <span>Insert</span>
              </button>
            </div>
          )}

          {/* Timeline Zoom Controls */}
          <div className="flex items-center space-x-1 pr-2 mr-1 border-r border-callisto-border">
            <button
              type="button"
              aria-label="Timeline Zoom Out"
              onClick={() => setTimelineZoom(timelineZoom - 0.4)}
              className="p-0.5 rounded bg-callisto-bg hover:bg-callisto-elevated text-callisto-muted hover:text-white"
              title="Zoom Out Timeline"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <span className="text-[10px] font-mono text-callisto-muted">
              {timelineZoom.toFixed(1)}x
            </span>
            <button
              type="button"
              aria-label="Timeline Zoom In"
              onClick={() => setTimelineZoom(timelineZoom + 0.4)}
              className="p-0.5 rounded bg-callisto-bg hover:bg-callisto-elevated text-callisto-muted hover:text-white"
              title="Zoom In Timeline"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
          </div>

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

      {/* Main Split Timeline Body (Left Track Headers + Right Virtualized Scrollable Time Canvas) */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Track Header Column */}
        <div className="w-60 shrink-0 bg-callisto-surface border-r border-callisto-border flex flex-col">
          <div className="h-7 border-b border-callisto-border px-2.5 flex items-center justify-between text-[10px] text-callisto-muted uppercase tracking-wider">
            <span>Tracks ({sequence?.tracks.length ?? 0})</span>
            <span>Order / Lock / Mute / Vis</span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-callisto-border">
            {sequence?.tracks.map((track) => (
              <TimelineTrackHeader
                key={track.id}
                track={track}
                trackCount={sequence.tracks.length}
                isSelected={selectedTrackId === track.id}
                onSelectTrack={selectTrack}
                onToggleFlag={toggleTrackFlag}
                onRenameTrack={renameTrack}
                onReorderTrack={reorderTrack}
                onDeleteTrack={deleteTrack}
              />
            ))}
          </div>
        </div>

        {/* Right Scrollable Multi-Track Timeline Canvas */}
        <div
          ref={scrollContainerRef}
          onScroll={(e) => {
            setScrollLeftPx(e.currentTarget.scrollLeft);
            setViewportWidthPx(e.currentTarget.clientWidth || 1400);
          }}
          className="flex-1 overflow-auto relative bg-[#0c1018]"
        >
          <div style={{ width: `${timelineWidthPx}px` }} className="relative min-h-full">
            {/* Virtualized Timecode Ruler + Sequence Markers */}
            <TimelineRuler
              totalFrames={totalFrames}
              timelineZoom={timelineZoom}
              frameRate={frameRate}
              markers={sequence?.markers ?? []}
              visibleStartFrame={visibleStartFrame}
              visibleEndFrame={visibleEndFrame}
              onScrub={handleRulerScrub}
              onJumpToFrame={setPlayheadFrame}
            />

            {/* Track Lanes with Horizontal Viewport Virtualization */}
            <div className="divide-y divide-callisto-border/70 relative">
              {sequence?.tracks.map((track) => {
                // Only mount clips overlapping the visible frame window (or currently selected/dragged)
                const visibleClips = track.clips.filter((clip) => {
                  const clipEnd = clip.start_frame + clip.duration_frames;
                  const isInWindow =
                    clipEnd >= visibleStartFrame && clip.start_frame <= visibleEndFrame;
                  const isSelected =
                    clip.id === selectedClipId || clip.id === secondarySelectedClipId;
                  return isInWindow || isSelected;
                });

                return (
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
                    {visibleClips.map((clip) => {
                      const isSelected =
                        clip.id === selectedClipId || clip.id === secondarySelectedClipId;
                      const asset = project.media_assets.find(
                        (a) => a.id === clip.asset_id
                      );

                      return (
                        <TimelineClipBlock
                          key={clip.id}
                          clip={clip}
                          track={track}
                          asset={asset}
                          timelineZoom={timelineZoom}
                          isSelected={isSelected}
                          activeTool={activeTool}
                          playheadFrame={playheadFrame}
                          onSelectClip={(cid, tid, multi) => selectClip(cid, tid, multi)}
                          onSplitClip={(cid, sf) => splitClipAtFrame(cid, sf)}
                          onTrimClip={(cid, ns, nd) => trimClipBounds(cid, ns, nd)}
                          onStartMoveDrag={(cid, sf, cx) =>
                            setDragState({
                              kind: 'move',
                              clipId: cid,
                              initialStartFrame: sf,
                              initialMouseX: cx,
                            })
                          }
                          onStartTrimLeftDrag={(cid, sf, df, cx) =>
                            setDragState({
                              kind: 'trim-left',
                              clipId: cid,
                              initialStartFrame: sf,
                              initialDurationFrames: df,
                              initialMouseX: cx,
                            })
                          }
                          onStartTrimRightDrag={(cid, sf, df, cx) =>
                            setDragState({
                              kind: 'trim-right',
                              clipId: cid,
                              initialStartFrame: sf,
                              initialDurationFrames: df,
                              initialMouseX: cx,
                            })
                          }
                          onOpenNestedSequence={(seqId) => setActiveSequenceId(seqId)}
                          onOpenContextMenu={(e, targetClip, tid) => {
                            e.preventDefault();
                            e.stopPropagation();
                            selectClip(targetClip.id, tid, false);
                            setContextMenu({
                              x: e.clientX,
                              y: e.clientY,
                              clip: targetClip,
                              trackId: tid,
                            });
                          }}
                        />
                      );
                    })}
                  </div>
                );
              })}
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

      {/* Right-Click Clip Context Menu */}
      {contextMenu && (
        <TimelineContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          clip={contextMenu.clip}
          trackId={contextMenu.trackId}
          playheadFrame={playheadFrame}
          hasClipboard={clipboardClip !== null}
          onClose={() => setContextMenu(null)}
          onSplitAtPlayhead={() =>
            splitClipAtFrame(contextMenu.clip.id, playheadFrame)
          }
          onInsertRippleDuplicate={() =>
            insertClipRippleAtFrame(
              contextMenu.trackId,
              `${contextMenu.clip.name} (Insert)`,
              playheadFrame,
              contextMenu.clip.duration_frames,
              contextMenu.clip.asset_id,
              contextMenu.clip.text_style?.content ?? null
            )
          }
          onDuplicateClip={() => duplicateSelectedClip()}
          onCopyClip={() => copySelectedClip()}
          onPasteClip={() => pasteClipboardClip(playheadFrame)}
          onRippleDeleteClip={() => rippleDeleteClip(contextMenu.clip.id)}
          onLiftDeleteClip={() => deleteSelectedClip()}
          onGroupSelected={() => groupSelectedClips()}
          onUngroupClip={() => ungroupSelectedClips()}
          onNestSelected={() => nestSelectedClips()}
        />
      )}
    </section>
  );
};
