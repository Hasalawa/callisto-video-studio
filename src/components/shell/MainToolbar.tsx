import React from 'react';
import {
  MousePointer,
  Scissors,
  SlidersHorizontal,
  Crop,
  Type,
  Shapes,
  Hand,
  Undo2,
  Redo2,
  Magnet,
  ZoomIn,
  ZoomOut,
  Copy,
  Trash2,
  CornerUpLeft,
  Link,
  Flag,
  Layers,
  Wand2,
} from 'lucide-react';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { useProjectStore } from '../../store/useProjectStore';
import { ActiveTool } from '../../types/callisto';

const TOOLS: { id: ActiveTool; label: string; shortcut: string; icon: React.ReactNode }[] = [
  { id: 'select', label: 'Selection', shortcut: 'V', icon: <MousePointer className="w-3.5 h-3.5" /> },
  { id: 'split', label: 'Split', shortcut: 'C', icon: <Scissors className="w-3.5 h-3.5" /> },
  { id: 'trim', label: 'Trim', shortcut: 'T', icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
  { id: 'crop', label: 'Crop', shortcut: 'K', icon: <Crop className="w-3.5 h-3.5" /> },
  { id: 'text', label: 'Text', shortcut: 'X', icon: <Type className="w-3.5 h-3.5" /> },
  { id: 'shape', label: 'Shape', shortcut: 'G', icon: <Shapes className="w-3.5 h-3.5" /> },
  { id: 'hand', label: 'Hand', shortcut: 'H', icon: <Hand className="w-3.5 h-3.5" /> },
];

export const MainToolbar: React.FC = () => {
  const activeTool = useWorkspaceStore((s) => s.activeTool);
  const setActiveTool = useWorkspaceStore((s) => s.setActiveTool);
  const snapEnabled = useWorkspaceStore((s) => s.snapEnabled);
  const toggleSnap = useWorkspaceStore((s) => s.toggleSnap);
  const timelineZoom = useWorkspaceStore((s) => s.timelineZoom);
  const setTimelineZoom = useWorkspaceStore((s) => s.setTimelineZoom);
  const playheadFrame = useWorkspaceStore((s) => s.playheadFrame);
  const setAiModalOpen = useWorkspaceStore((s) => s.setAiModalOpen);

  const project = useProjectStore((s) => s.project);
  const selectedClipId = useProjectStore((s) => s.selectedClipId);
  const undoStack = useProjectStore((s) => s.undoStack);
  const redoStack = useProjectStore((s) => s.redoStack);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const splitClipAtFrame = useProjectStore((s) => s.splitClipAtFrame);
  const duplicateSelectedClip = useProjectStore((s) => s.duplicateSelectedClip);
  const deleteSelectedClip = useProjectStore((s) => s.deleteSelectedClip);
  const rippleDeleteClip = useProjectStore((s) => s.rippleDeleteClip);
  const groupSelectedClips = useProjectStore((s) => s.groupSelectedClips);
  const nestSelectedClips = useProjectStore((s) => s.nestSelectedClips);
  const addMarkerAtFrame = useProjectStore((s) => s.addMarkerAtFrame);
  const addClipToTrack = useProjectStore((s) => s.addClipToTrack);

  const handleQuickAddTitle = () => {
    const textTrack = project.sequences[0]?.tracks.find((t) => t.kind === 'Text');
    if (textTrack) {
      const fpsBase = Math.max(
        1,
        Math.round(project.settings.frame_rate.num / project.settings.frame_rate.den)
      );
      addClipToTrack(
        textTrack.id,
        'Title Overlay',
        playheadFrame,
        fpsBase * 4,
        null,
        'Callisto Studio Heading'
      );
    }
  };

  return (
    <div className="h-10 bg-callisto-surface border-b border-callisto-border px-3 flex items-center justify-between text-xs">
      {/* Left Editing Tools */}
      <div className="flex items-center space-x-1">
        {TOOLS.map((tool) => {
          const isActive = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => {
                setActiveTool(tool.id);
                if (tool.id === 'text') {
                  handleQuickAddTitle();
                }
              }}
              title={`${tool.label} (${tool.shortcut})`}
              className={`px-2.5 py-1.5 rounded flex items-center space-x-1.5 transition-all ${
                isActive
                  ? 'bg-callisto-accent text-white shadow-sm'
                  : 'text-callisto-muted hover:text-white hover:bg-callisto-elevated'
              }`}
            >
              {tool.icon}
              <span className="font-medium">{tool.label}</span>
            </button>
          );
        })}

        <div className="h-5 w-px bg-callisto-border mx-2" />

        {/* Undo / Redo */}
        <button
          type="button"
          onClick={undo}
          disabled={undoStack.length === 0}
          title="Undo (Ctrl+Z)"
          className="p-1.5 rounded text-callisto-muted hover:text-white hover:bg-callisto-elevated disabled:opacity-35 disabled:pointer-events-none"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={redoStack.length === 0}
          title="Redo (Ctrl+Y)"
          className="p-1.5 rounded text-callisto-muted hover:text-white hover:bg-callisto-elevated disabled:opacity-35 disabled:pointer-events-none"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <div className="h-5 w-px bg-callisto-border mx-2" />

        {/* Direct Clip Operations */}
        <button
          type="button"
          onClick={() => {
            if (selectedClipId) {
              splitClipAtFrame(selectedClipId, playheadFrame);
            }
          }}
          disabled={!selectedClipId}
          title="Split Selected Clip at Playhead (S)"
          className="px-2 py-1 rounded bg-callisto-elevated hover:bg-callisto-border text-callisto-text flex items-center gap-1.5 disabled:opacity-40"
        >
          <Scissors className="w-3.5 h-3.5 text-callisto-accent" />
          <span>Split at Playhead</span>
        </button>

        <button
          type="button"
          onClick={duplicateSelectedClip}
          disabled={!selectedClipId}
          title="Duplicate Selected Clip (Ctrl+D)"
          className="p-1.5 rounded text-callisto-muted hover:text-white hover:bg-callisto-elevated disabled:opacity-40"
        >
          <Copy className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={deleteSelectedClip}
          disabled={!selectedClipId}
          title="Delete Selected Clip (Delete)"
          className="p-1.5 rounded text-callisto-muted hover:text-rose-400 hover:bg-callisto-elevated disabled:opacity-40"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => rippleDeleteClip()}
          disabled={!selectedClipId}
          title="Ripple Delete Selected Clip & Shift Track (Shift+Delete)"
          className="px-2 py-1 rounded bg-callisto-elevated hover:bg-rose-500/20 text-rose-300 flex items-center gap-1 disabled:opacity-40"
        >
          <CornerUpLeft className="w-3.5 h-3.5" />
          <span>Ripple Delete</span>
        </button>

        <button
          type="button"
          onClick={() => groupSelectedClips()}
          disabled={!selectedClipId}
          title="Group Selected Clips (Shift+Click 2+ clips)"
          className="p-1.5 rounded text-callisto-muted hover:text-violet-300 hover:bg-callisto-elevated disabled:opacity-40"
        >
          <Link className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => nestSelectedClips()}
          disabled={!selectedClipId}
          title="Nest Selected Clip(s) into Sub-Sequence"
          className="px-2 py-1 rounded bg-callisto-elevated hover:bg-cyan-500/20 text-cyan-300 flex items-center gap-1 disabled:opacity-40"
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Nest Sequence</span>
        </button>

        <button
          type="button"
          onClick={() => addMarkerAtFrame(playheadFrame, `Marker @ ${playheadFrame}f`)}
          title="Add Timeline Marker at Playhead (M)"
          className="p-1.5 rounded text-amber-400 hover:bg-callisto-elevated"
        >
          <Flag className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setAiModalOpen(true)}
          title="Open Callisto AI Studio (Subtitles, Scene Cuts, Denoise, TTS)"
          className="px-2.5 py-1 rounded bg-gradient-to-r from-violet-600/30 to-blue-600/30 hover:from-violet-600 hover:to-blue-600 border border-violet-500/40 text-violet-200 hover:text-white font-medium flex items-center gap-1.5 transition-all"
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span>AI Studio</span>
        </button>
      </div>

      {/* Right Snapping & Timeline Zoom */}
      <div className="flex items-center space-x-3">
        <button
          type="button"
          onClick={toggleSnap}
          title="Toggle Magnetic Snapping (N)"
          className={`px-2.5 py-1 rounded flex items-center gap-1.5 border transition-colors ${
            snapEnabled
              ? 'bg-callisto-accent/15 border-callisto-accent/50 text-callisto-accent'
              : 'bg-callisto-bg border-callisto-border text-callisto-muted'
          }`}
        >
          <Magnet className="w-3.5 h-3.5" />
          <span>Snap</span>
        </button>

        <div className="flex items-center space-x-1.5 bg-callisto-bg border border-callisto-border rounded px-2 py-1">
          <button
            type="button"
            onClick={() => setTimelineZoom(timelineZoom - 0.3)}
            title="Zoom Out Timeline"
            className="text-callisto-muted hover:text-white"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            aria-label="Timeline Zoom"
            min={0.5}
            max={8}
            step={0.1}
            value={timelineZoom}
            onChange={(e) => setTimelineZoom(parseFloat(e.target.value))}
            className="w-24 accent-callisto-accent cursor-pointer"
          />
          <button
            type="button"
            onClick={() => setTimelineZoom(timelineZoom + 0.3)}
            title="Zoom In Timeline"
            className="text-callisto-muted hover:text-white"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono text-callisto-muted w-10 text-right">
            {Math.round(timelineZoom * 45)}%
          </span>
        </div>
      </div>
    </div>
  );
};
