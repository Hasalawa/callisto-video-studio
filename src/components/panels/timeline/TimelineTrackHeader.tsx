import React, { useState } from 'react';
import {
  Lock,
  Unlock,
  Volume2,
  VolumeX,
  Eye,
  EyeOff,
  Video,
  Music,
  Type,
  ChevronUp,
  ChevronDown,
  Trash2,
  Edit3,
} from 'lucide-react';
import { Track } from '../../../types/callisto';

interface TimelineTrackHeaderProps {
  track: Track;
  trackCount: number;
  isSelected: boolean;
  onSelectTrack: (trackId: string) => void;
  onToggleFlag: (
    trackId: string,
    flag: 'locked' | 'muted' | 'solo' | 'visible'
  ) => void;
  onRenameTrack: (trackId: string, newName: string) => Promise<void>;
  onReorderTrack: (trackId: string, newIndex: number) => Promise<void>;
  onDeleteTrack: (trackId: string) => Promise<void>;
}

export const TimelineTrackHeader: React.FC<TimelineTrackHeaderProps> = ({
  track,
  trackCount,
  isSelected,
  onSelectTrack,
  onToggleFlag,
  onRenameTrack,
  onReorderTrack,
  onDeleteTrack,
}) => {
  const [isRenaming, setIsRenaming] = useState(false);
  const [nameInput, setNameInput] = useState(track.name);

  return (
    <div
      style={{ height: `${track.height_px}px` }}
      onClick={() => onSelectTrack(track.id)}
      data-testid={`track-header-${track.id}`}
      className={`px-2 flex items-center justify-between transition-colors cursor-pointer ${
        isSelected
          ? 'bg-callisto-elevated border-l-2 border-l-callisto-accent'
          : 'bg-callisto-surface hover:bg-callisto-elevated/50'
      }`}
    >
      <div className="flex items-center space-x-1.5 min-w-0">
        {track.kind === 'Video' && <Video className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
        {track.kind === 'Audio' && <Music className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
        {track.kind === 'Text' && <Type className="w-3.5 h-3.5 text-violet-400 shrink-0" />}

        {isRenaming ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onRenameTrack(track.id, nameInput);
              setIsRenaming(false);
            }}
            onClick={(e) => e.stopPropagation()}
            className="flex items-center space-x-1"
          >
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              aria-label={`Rename Track ${track.name}`}
              className="w-24 bg-callisto-bg border border-callisto-accent rounded px-1 py-0.5 text-[11px] text-callisto-text"
              autoFocus
            />
          </form>
        ) : (
          <span
            onDoubleClick={() => {
              setNameInput(track.name);
              setIsRenaming(true);
            }}
            className="font-medium text-callisto-text truncate text-[11px]"
            title={`${track.name} (double-click to rename)`}
          >
            {track.name}
          </span>
        )}
      </div>

      <div
        className="flex items-center space-x-0.5 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label={`Rename ${track.name}`}
          onClick={() => {
            setNameInput(track.name);
            setIsRenaming((v) => !v);
          }}
          title="Rename Track"
          className="p-0.5 rounded text-callisto-muted hover:text-white"
        >
          <Edit3 className="w-2.5 h-2.5" />
        </button>

        <button
          type="button"
          aria-label={`Move ${track.name} Up`}
          disabled={track.index === 0}
          onClick={() => onReorderTrack(track.id, Math.max(0, track.index - 1))}
          title="Move Track Up"
          className="p-0.5 rounded text-callisto-muted hover:text-white disabled:opacity-30"
        >
          <ChevronUp className="w-2.5 h-2.5" />
        </button>

        <button
          type="button"
          aria-label={`Move ${track.name} Down`}
          disabled={track.index >= trackCount - 1}
          onClick={() =>
            onReorderTrack(track.id, Math.min(trackCount - 1, track.index + 1))
          }
          title="Move Track Down"
          className="p-0.5 rounded text-callisto-muted hover:text-white disabled:opacity-30"
        >
          <ChevronDown className="w-2.5 h-2.5" />
        </button>

        <button
          type="button"
          onClick={() => onToggleFlag(track.id, 'locked')}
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
          onClick={() => onToggleFlag(track.id, 'muted')}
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
          onClick={() => onToggleFlag(track.id, 'solo')}
          title="Solo Track"
          className={`px-1 py-0.5 rounded text-[9px] font-bold ${
            track.solo
              ? 'bg-amber-400 text-black'
              : 'text-callisto-muted hover:text-white'
          }`}
        >
          S
        </button>

        <button
          type="button"
          onClick={() => onToggleFlag(track.id, 'visible')}
          title={track.visible ? 'Hide Track' : 'Show Track'}
          className={`p-1 rounded ${
            !track.visible
              ? 'bg-slate-700 text-slate-400'
              : 'text-callisto-muted hover:text-white'
          }`}
        >
          {track.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
        </button>

        {trackCount > 1 && (
          <button
            type="button"
            aria-label={`Delete ${track.name}`}
            disabled={track.locked}
            onClick={() => onDeleteTrack(track.id)}
            title="Delete Track"
            className="p-0.5 rounded text-callisto-muted hover:text-rose-400 disabled:opacity-30"
          >
            <Trash2 className="w-2.5 h-2.5" />
          </button>
        )}
      </div>
    </div>
  );
};
