import React, { useState } from 'react';
import {
  Film,
  FolderOpen,
  Save,
  ShieldCheck,
  Sliders,
  Download,
  Keyboard,
  Maximize2,
  Minimize2,
  Square,
  X,
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { formatFpsLabel } from '../../types/callisto';

type MenuKey = 'File' | 'Edit' | 'View' | 'Tools' | 'Window' | 'Help' | null;

export const TopMenuBar: React.FC = () => {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const isDesktopApp =
    typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

  const project = useProjectStore((s) => s.project);
  const saveCurrentProject = useProjectStore((s) => s.saveCurrentProject);
  const createSnapshot = useProjectStore((s) => s.createSnapshot);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const duplicateSelectedClip = useProjectStore((s) => s.duplicateSelectedClip);
  const deleteSelectedClip = useProjectStore((s) => s.deleteSelectedClip);
  const splitClipAtFrame = useProjectStore((s) => s.splitClipAtFrame);
  const selectedClipId = useProjectStore((s) => s.selectedClipId);

  const playheadFrame = useWorkspaceStore((s) => s.playheadFrame);
  const setActiveTool = useWorkspaceStore((s) => s.setActiveTool);
  const toggleLeftPanel = useWorkspaceStore((s) => s.toggleLeftPanel);
  const toggleRightPanel = useWorkspaceStore((s) => s.toggleRightPanel);
  const toggleTimeline = useWorkspaceStore((s) => s.toggleTimeline);
  const resetWorkspaceLayout = useWorkspaceStore((s) => s.resetWorkspaceLayout);
  const setProjectModalOpen = useWorkspaceStore((s) => s.setProjectModalOpen);
  const setSettingsModalOpen = useWorkspaceStore((s) => s.setSettingsModalOpen);
  const setExportModalOpen = useWorkspaceStore((s) => s.setExportModalOpen);
  const setShortcutsModalOpen = useWorkspaceStore((s) => s.setShortcutsModalOpen);

  const handleToggleFullscreen = async () => {
    try {
      if ('__TAURI_INTERNALS__' in window) {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        const win = getCurrentWindow();
        const current = await win.isFullscreen();
        await win.setFullscreen(!current);
        setIsFullscreen(!current);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } else {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  };

  const handleWindowControl = async (action: 'minimize' | 'maximize' | 'close') => {
    try {
      if ('__TAURI_INTERNALS__' in window) {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        const win = getCurrentWindow();
        if (action === 'minimize') await win.minimize();
        if (action === 'maximize') {
          await win.toggleMaximize();
          setIsMaximized(await win.isMaximized());
        }
        if (action === 'close') await win.close();
      }
    } catch {
      // Ignored in browser test environment
    }
  };

  const handleHeaderDoubleClick = (e: React.MouseEvent<HTMLElement>) => {
    if (!isDesktopApp) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, nav, input, select')) return;
    handleWindowControl('maximize');
  };

  const closeMenu = () => setOpenMenu(null);

  return (
    <header
      data-tauri-drag-region
      onDoubleClick={handleHeaderDoubleClick}
      className="h-10 bg-callisto-bg border-b border-callisto-border flex items-center justify-between px-3 text-xs select-none relative z-40"
      onMouseLeave={closeMenu}
    >
      {/* Left Brand + Top Menu Items */}
      <div className="flex items-center space-x-3" data-tauri-drag-region>
        <div
          className="flex items-center space-x-2 pr-2 border-r border-callisto-border"
          data-tauri-drag-region
        >
          <div
            className="w-6 h-6 rounded bg-gradient-to-br from-callisto-accent to-callisto-violet flex items-center justify-center shadow-sm"
            data-tauri-drag-region
          >
            <Film className="w-3.5 h-3.5 text-white pointer-events-none" />
          </div>
          <span
            className="font-bold tracking-wider text-callisto-text text-[11px]"
            data-tauri-drag-region
          >
            CALLISTO VIDEO STUDIO
          </span>
        </div>

        <nav className="flex items-center space-x-1" aria-label="Main Menu">
          {(['File', 'Edit', 'View', 'Tools', 'Window', 'Help'] as const).map((menu) => (
            <div key={menu} className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === menu ? null : menu)}
                className={`px-2.5 py-1 rounded transition-colors ${
                  openMenu === menu
                    ? 'bg-callisto-elevated text-white'
                    : 'text-callisto-muted hover:text-white hover:bg-callisto-surface'
                }`}
              >
                {menu}
              </button>

              {openMenu === menu && (
                <div className="absolute left-0 top-full mt-1 w-56 bg-callisto-panel border border-callisto-border rounded-md shadow-2xl py-1.5 z-50 text-callisto-text">
                  {menu === 'File' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setProjectModalOpen(true);
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20 flex items-center justify-between"
                      >
                        <span className="flex items-center gap-2">
                          <FolderOpen className="w-3.5 h-3.5 text-callisto-accent" />
                          New / Open Project...
                        </span>
                        <span className="text-[10px] text-callisto-muted">Ctrl+O</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          saveCurrentProject();
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20 flex items-center justify-between"
                      >
                        <span className="flex items-center gap-2">
                          <Save className="w-3.5 h-3.5 text-emerald-400" />
                          Save Project (.cvsproj)
                        </span>
                        <span className="text-[10px] text-callisto-muted">Ctrl+S</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          createSnapshot();
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20 flex items-center justify-between"
                      >
                        <span className="flex items-center gap-2">
                          <ShieldCheck className="w-3.5 h-3.5 text-violet-400" />
                          Create Backup Snapshot
                        </span>
                        <span className="text-[10px] text-callisto-muted">Ctrl+B</span>
                      </button>
                      <div className="my-1 border-t border-callisto-border" />
                      <button
                        type="button"
                        onClick={() => {
                          setExportModalOpen(true);
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20 flex items-center justify-between"
                      >
                        <span className="flex items-center gap-2">
                          <Download className="w-3.5 h-3.5 text-cyan-400" />
                          Export Media...
                        </span>
                        <span className="text-[10px] text-callisto-muted">Ctrl+M</span>
                      </button>
                    </>
                  )}

                  {menu === 'Edit' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          undo();
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20 flex justify-between"
                      >
                        <span>Undo</span>
                        <span className="text-[10px] text-callisto-muted">Ctrl+Z</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          redo();
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20 flex justify-between"
                      >
                        <span>Redo</span>
                        <span className="text-[10px] text-callisto-muted">Ctrl+Y</span>
                      </button>
                      <div className="my-1 border-t border-callisto-border" />
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedClipId) splitClipAtFrame(selectedClipId, playheadFrame);
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20 flex justify-between"
                      >
                        <span>Split Clip at Playhead</span>
                        <span className="text-[10px] text-callisto-muted">S</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          duplicateSelectedClip();
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20 flex justify-between"
                      >
                        <span>Duplicate Selected Clip</span>
                        <span className="text-[10px] text-callisto-muted">Ctrl+D</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteSelectedClip();
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20 text-rose-400 flex justify-between"
                      >
                        <span>Delete Selected Clip</span>
                        <span className="text-[10px] text-callisto-muted">Del</span>
                      </button>
                    </>
                  )}

                  {menu === 'View' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          toggleLeftPanel();
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20"
                      >
                        Toggle Media Library Panel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          toggleRightPanel();
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20"
                      >
                        Toggle Inspector Panel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          toggleTimeline();
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20"
                      >
                        Toggle Bottom Timeline
                      </button>
                      <div className="my-1 border-t border-callisto-border" />
                      <button
                        type="button"
                        onClick={() => {
                          handleToggleFullscreen();
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20 flex justify-between"
                      >
                        <span>Toggle Fullscreen</span>
                        <span className="text-[10px] text-callisto-muted">F11</span>
                      </button>
                    </>
                  )}

                  {menu === 'Tools' && (
                    <>
                      {(
                        [
                          ['select', 'Selection Tool (V)'],
                          ['split', 'Razor / Split Tool (C)'],
                          ['trim', 'Slip / Trim Tool (T)'],
                          ['crop', 'Crop & Pan Tool (K)'],
                          ['text', 'Title / Text Tool (X)'],
                          ['shape', 'Graphic Shape Tool'],
                          ['hand', 'Hand Navigation Tool (H)'],
                        ] as const
                      ).map(([tool, label]) => (
                        <button
                          key={tool}
                          type="button"
                          onClick={() => {
                            setActiveTool(tool);
                            closeMenu();
                          }}
                          className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20"
                        >
                          {label}
                        </button>
                      ))}
                      <div className="my-1 border-t border-callisto-border" />
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsModalOpen(true);
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20 flex items-center gap-2"
                      >
                        <Sliders className="w-3.5 h-3.5 text-callisto-accent" />
                        Preferences & Cache Settings...
                      </button>
                    </>
                  )}

                  {menu === 'Window' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          resetWorkspaceLayout();
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20"
                      >
                        Reset Standard Editing Workspace
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setProjectModalOpen(true);
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20"
                      >
                        Project Manager...
                      </button>
                    </>
                  )}

                  {menu === 'Help' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setShortcutsModalOpen(true);
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20 flex items-center gap-2"
                      >
                        <Keyboard className="w-3.5 h-3.5 text-callisto-accent" />
                        Keyboard Shortcuts Reference
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsModalOpen(true);
                          closeMenu();
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-callisto-accent/20"
                      >
                        System & Hardware Diagnostics
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </nav>
      </div>

      {/* Center Active Project Pill (Draggable Title Region) */}
      <div
        data-tauri-drag-region
        className="flex items-center space-x-2.5 bg-callisto-surface border border-callisto-border px-3 py-1 rounded-full cursor-default"
      >
        <span data-tauri-drag-region className="font-medium text-callisto-text">
          {project.metadata.name}
        </span>
        {project.metadata.dirty && (
          <span
            data-tauri-drag-region
            className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30"
            title="Project has unsaved changes"
          >
            Unsaved
          </span>
        )}
        <span
          data-tauri-drag-region
          className="text-[11px] text-callisto-muted font-mono"
        >
          {project.settings.width}×{project.settings.height} ·{' '}
          {formatFpsLabel(project.settings.frame_rate)}
        </span>
      </div>

      {/* Right Quick Actions & Window Controls */}
      <div className="flex items-center space-x-2">
        <button
          type="button"
          onClick={() => setProjectModalOpen(true)}
          className="px-2.5 py-1 rounded bg-callisto-surface hover:bg-callisto-elevated border border-callisto-border text-callisto-text flex items-center gap-1.5 transition-colors"
          title="Open Project Manager"
        >
          <FolderOpen className="w-3.5 h-3.5 text-callisto-accent" />
          <span>Projects</span>
        </button>

        <button
          type="button"
          onClick={() => saveCurrentProject()}
          className="px-2.5 py-1 rounded bg-callisto-surface hover:bg-callisto-elevated border border-callisto-border text-callisto-text flex items-center gap-1.5 transition-colors"
          title="Save Project (.cvsproj)"
        >
          <Save className="w-3.5 h-3.5 text-emerald-400" />
          <span>Save</span>
        </button>

        <button
          type="button"
          onClick={() => setExportModalOpen(true)}
          className="px-3 py-1 rounded bg-gradient-to-r from-callisto-accent to-callisto-violet hover:opacity-95 text-white font-medium flex items-center gap-1.5 shadow-sm transition-opacity"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>

        <div className="h-4 w-px bg-callisto-border mx-1" />

        <button
          type="button"
          onClick={handleToggleFullscreen}
          className="p-1.5 rounded hover:bg-callisto-elevated text-callisto-muted hover:text-white"
          title="Toggle Fullscreen"
          aria-label="Toggle Fullscreen"
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>

        {isDesktopApp && (
          <>
            <button
              type="button"
              onClick={() => handleWindowControl('minimize')}
              className="p-1.5 rounded hover:bg-callisto-elevated text-callisto-muted hover:text-white"
              title="Minimize Window"
              aria-label="Minimize Window"
            >
              <span className="block w-3 h-0.5 bg-current" />
            </button>
            <button
              type="button"
              onClick={() => handleWindowControl('maximize')}
              className="p-1.5 rounded hover:bg-callisto-elevated text-callisto-muted hover:text-white"
              title={isMaximized ? 'Restore Down' : 'Maximize Window'}
              aria-label={isMaximized ? 'Restore Down' : 'Maximize Window'}
            >
              <Square className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => handleWindowControl('close')}
              className="p-1.5 rounded hover:bg-rose-600/80 text-callisto-muted hover:text-white"
              title="Close Window"
              aria-label="Close Window"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>
    </header>
  );
};
