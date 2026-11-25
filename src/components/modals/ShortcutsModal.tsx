import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';

const SHORTCUTS = [
  { key: 'Space', action: 'Play / Pause Timeline Preview' },
  { key: 'Left / Right Arrow', action: 'Step Playhead Backward / Forward 1 Frame' },
  { key: 'V', action: 'Activate Selection Tool' },
  { key: 'C', action: 'Activate Split / Razor Tool' },
  { key: 'T', action: 'Activate Trim Tool' },
  { key: 'K', action: 'Activate Crop Tool' },
  { key: 'X', action: 'Activate Title / Text Tool' },
  { key: 'S', action: 'Split Selected Clip at Playhead' },
  { key: 'N', action: 'Toggle Magnetic Timeline Snapping' },
  { key: 'Ctrl + S', action: 'Save Active Project (.cvsproj)' },
  { key: 'Ctrl + O', action: 'Open Project Manager' },
  { key: 'Ctrl + Z / Ctrl + Y', action: 'Undo / Redo Timeline Action' },
  { key: 'Delete / Backspace', action: 'Delete Selected Timeline Clip' },
];

export const ShortcutsModal: React.FC = () => {
  const shortcutsModalOpen = useWorkspaceStore((s) => s.shortcutsModalOpen);
  const setShortcutsModalOpen = useWorkspaceStore((s) => s.setShortcutsModalOpen);

  if (!shortcutsModalOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center z-50 p-4 text-xs"
      role="dialog"
      aria-label="Keyboard Shortcuts"
    >
      <div className="bg-callisto-panel border border-callisto-border rounded-lg shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-3.5 bg-callisto-surface border-b border-callisto-border flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Keyboard className="w-4 h-4 text-callisto-accent" />
            <h2 className="text-sm font-bold text-white">Keyboard Shortcuts Reference</h2>
          </div>
          <button
            type="button"
            onClick={() => setShortcutsModalOpen(false)}
            className="p-1.5 rounded hover:bg-callisto-elevated text-callisto-muted hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 divide-y divide-callisto-border max-h-[70vh] overflow-y-auto">
          {SHORTCUTS.map((item) => (
            <div key={item.key} className="py-2 flex items-center justify-between">
              <span className="text-callisto-text">{item.action}</span>
              <kbd className="px-2 py-0.5 rounded bg-callisto-bg border border-callisto-border font-mono text-[11px] text-callisto-accent">
                {item.key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
