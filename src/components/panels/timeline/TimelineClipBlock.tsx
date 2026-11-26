import React from 'react';
import { Link, Scissors, Film } from 'lucide-react';
import { ActiveTool, Clip, MediaAsset, Track } from '../../../types/callisto';

interface TimelineClipBlockProps {
  clip: Clip;
  track: Track;
  asset: MediaAsset | undefined;
  timelineZoom: number;
  isSelected: boolean;
  activeTool: ActiveTool;
  playheadFrame: number;
  onSelectClip: (clipId: string, trackId: string, multiSelect: boolean) => void;
  onSplitClip: (clipId: string, splitFrame: number) => void;
  onTrimClip: (clipId: string, newStart: number, newDuration: number) => void;
  onStartMoveDrag: (clipId: string, startFrame: number, clientX: number) => void;
  onStartTrimLeftDrag: (
    clipId: string,
    startFrame: number,
    durationFrames: number,
    clientX: number
  ) => void;
  onStartTrimRightDrag: (
    clipId: string,
    startFrame: number,
    durationFrames: number,
    clientX: number
  ) => void;
  onOpenNestedSequence: (sequenceId: string) => void;
  onOpenContextMenu: (
    e: React.MouseEvent,
    clip: Clip,
    trackId: string
  ) => void;
}

export const TimelineClipBlock: React.FC<TimelineClipBlockProps> = ({
  clip,
  track,
  asset,
  timelineZoom,
  isSelected,
  activeTool,
  playheadFrame,
  onSelectClip,
  onSplitClip,
  onTrimClip,
  onStartMoveDrag,
  onStartTrimLeftDrag,
  onStartTrimRightDrag,
  onOpenNestedSequence,
  onOpenContextMenu,
}) => {
  const leftPx = clip.start_frame * timelineZoom;
  const widthPx = Math.max(28, clip.duration_frames * timelineZoom);

  const bgClass =
    track.kind === 'Text'
      ? 'from-violet-600/85 to-purple-800/85 border-violet-400'
      : track.kind === 'Audio'
        ? 'from-emerald-600/85 to-teal-800/85 border-emerald-400'
        : 'from-blue-600/85 to-indigo-800/85 border-blue-400';

  return (
    <div
      draggable={!track.locked}
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-callisto-clip-id', clip.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onContextMenu={(e) => onOpenContextMenu(e, clip, track.id)}
      onMouseDown={(e) => {
        if (track.locked || activeTool === 'split') return;
        if (e.button !== 0) return;
        onStartMoveDrag(clip.id, clip.start_frame, e.clientX);
      }}
      style={{
        left: `${leftPx}px`,
        width: `${widthPx}px`,
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelectClip(clip.id, track.id, e.shiftKey || e.ctrlKey || e.metaKey);
        if (activeTool === 'split') {
          onSplitClip(clip.id, playheadFrame);
        }
      }}
      onDoubleClick={() => {
        if (clip.nested_sequence_id) {
          onOpenNestedSequence(clip.nested_sequence_id);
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
            onSelectClip(clip.id, track.id, false);
            onStartTrimLeftDrag(
              clip.id,
              clip.start_frame,
              clip.duration_frames,
              e.clientX
            );
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (clip.duration_frames > 15) {
              onTrimClip(clip.id, clip.start_frame + 10, clip.duration_frames - 10);
            }
          }}
          className="absolute left-0 top-0 bottom-0 w-2 bg-white/30 hover:bg-amber-300 cursor-ew-resize z-20"
        />
      )}

      <div className="flex items-center justify-between gap-1">
        <span className="font-semibold text-white text-[11px] truncate flex items-center gap-1">
          {asset?.thumbnail_path && track.kind === 'Video' && (
            <span
              className="w-3.5 h-3.5 rounded-xs bg-black/40 border border-white/20 flex items-center justify-center shrink-0"
              title={`Thumbnail: ${asset.thumbnail_path}`}
            >
              <Film className="w-2.5 h-2.5 text-cyan-200" />
            </span>
          )}
          {clip.group_id && <Link className="w-2.5 h-2.5 text-amber-300 shrink-0" />}
          {clip.name}
        </span>
        <span className="text-[10px] font-mono text-white/85 shrink-0">
          {clip.duration_frames}f
        </span>
      </div>

      {/* Probed Audio Waveform or Video Source Range */}
      {track.kind === 'Audio' ? (
        <div className="h-3 flex items-end space-x-0.5 opacity-80 overflow-hidden">
          {(
            asset?.waveform_peaks ??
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
            onSelectClip(clip.id, track.id, false);
            onStartTrimRightDrag(
              clip.id,
              clip.start_frame,
              clip.duration_frames,
              e.clientX
            );
          }}
          onClick={(e) => {
            e.stopPropagation();
            onTrimClip(clip.id, clip.start_frame, clip.duration_frames + 15);
          }}
          className="absolute right-0 top-0 bottom-0 w-2 bg-white/30 hover:bg-amber-300 cursor-ew-resize z-20"
        />
      )}
    </div>
  );
};
