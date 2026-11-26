import React from 'react';
import {
  Scissors,
  Copy,
  ClipboardPaste,
  Trash2,
  Link,
  Unlink,
  Layers,
  CornerDownRight,
} from 'lucide-react';
import { Clip } from '../../../types/callisto';

interface TimelineContextMenuProps {
  x: number;
  y: number;
  clip: Clip;
  trackId: string;
  playheadFrame: number;
  hasClipboard: boolean;
  onClose: () => void;
  onSplitAtPlayhead: () => void;
  onInsertRippleDuplicate: () => void;
  onDuplicateClip: () => void;
  onCopyClip: () => void;
  onPasteClip: () => void;
  onRippleDeleteClip: () => void;
  onLiftDeleteClip: () => void;
  onGroupSelected: () => void;
  onUngroupClip: () => void;
  onNestSelected: () => void;
}

export const TimelineContextMenu: React.FC<TimelineContextMenuProps> = ({
  x,
  y,
  clip,
  playheadFrame,
  hasClipboard,
  onClose,
  onSplitAtPlayhead,
  onInsertRippleDuplicate,
  onDuplicateClip,
  onCopyClip,
  onPasteClip,
  onRippleDeleteClip,
  onLiftDeleteClip,
  onGroupSelected,
  onUngroupClip,
  onNestSelected,
}) => {
  return (
    <div
      style={{ left: `${x}px`, top: `${y}px` }}
      onClick={(e) => e.stopPropagation()}
      data-testid="timeline-context-menu"
      className="fixed z-50 w-52 bg-callisto-elevated border border-callisto-border rounded-md shadow-xl py-1 text-[11px] text-callisto-text"
    >
      <div className="px-2.5 py-1 border-b border-callisto-border text-[10px] font-semibold text-callisto-accent truncate">
        {clip.name}
      </div>

      <button
        type="button"
        onClick={() => {
          onSplitAtPlayhead();
          onClose();
        }}
        className="w-full px-2.5 py-1.5 hover:bg-callisto-accent hover:text-white flex items-center gap-2 text-left"
      >
        <Scissors className="w-3.5 h-3.5" />
        <span>Split at Playhead ({playheadFrame}f)</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onInsertRippleDuplicate();
          onClose();
        }}
        className="w-full px-2.5 py-1.5 hover:bg-callisto-accent hover:text-white flex items-center gap-2 text-left"
      >
        <CornerDownRight className="w-3.5 h-3.5" />
        <span>Ripple Insert Copy @ Playhead</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onDuplicateClip();
          onClose();
        }}
        className="w-full px-2.5 py-1.5 hover:bg-callisto-accent hover:text-white flex items-center gap-2 text-left"
      >
        <Copy className="w-3.5 h-3.5" />
        <span>Duplicate Clip</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onCopyClip();
          onClose();
        }}
        className="w-full px-2.5 py-1.5 hover:bg-callisto-accent hover:text-white flex items-center gap-2 text-left"
      >
        <Copy className="w-3.5 h-3.5" />
        <span>Copy Clip</span>
      </button>

      {hasClipboard && (
        <button
          type="button"
          onClick={() => {
            onPasteClip();
            onClose();
          }}
          className="w-full px-2.5 py-1.5 hover:bg-callisto-accent hover:text-white flex items-center gap-2 text-left"
        >
          <ClipboardPaste className="w-3.5 h-3.5" />
          <span>Paste at Playhead</span>
        </button>
      )}

      <div className="my-1 border-t border-callisto-border" />

      <button
        type="button"
        onClick={() => {
          onGroupSelected();
          onClose();
        }}
        className="w-full px-2.5 py-1.5 hover:bg-callisto-accent hover:text-white flex items-center gap-2 text-left"
      >
        <Link className="w-3.5 h-3.5" />
        <span>Group Selected Clips</span>
      </button>

      {clip.group_id && (
        <button
          type="button"
          onClick={() => {
            onUngroupClip();
            onClose();
          }}
          className="w-full px-2.5 py-1.5 hover:bg-callisto-accent hover:text-white flex items-center gap-2 text-left"
        >
          <Unlink className="w-3.5 h-3.5" />
          <span>Ungroup Clips</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => {
          onNestSelected();
          onClose();
        }}
        className="w-full px-2.5 py-1.5 hover:bg-callisto-accent hover:text-white flex items-center gap-2 text-left"
      >
        <Layers className="w-3.5 h-3.5" />
        <span>Nest into Sub-Sequence</span>
      </button>

      <div className="my-1 border-t border-callisto-border" />

      <button
        type="button"
        onClick={() => {
          onRippleDeleteClip();
          onClose();
        }}
        className="w-full px-2.5 py-1.5 hover:bg-rose-600 text-rose-300 hover:text-white flex items-center gap-2 text-left"
      >
        <Trash2 className="w-3.5 h-3.5" />
        <span>Ripple Delete Clip</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onLiftDeleteClip();
          onClose();
        }}
        className="w-full px-2.5 py-1.5 hover:bg-rose-600 text-rose-300 hover:text-white flex items-center gap-2 text-left"
      >
        <Trash2 className="w-3.5 h-3.5" />
        <span>Lift Delete Clip</span>
      </button>
    </div>
  );
};
