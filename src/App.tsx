import React, { useEffect, useRef } from 'react';
import { TopMenuBar } from './components/shell/TopMenuBar';
import { MainToolbar } from './components/shell/MainToolbar';
import { StatusBar } from './components/shell/StatusBar';
import { MediaLibraryPanel } from './components/panels/MediaLibraryPanel';
import { PreviewMonitorPanel } from './components/panels/PreviewMonitorPanel';
import { InspectorPanel } from './components/panels/InspectorPanel';
import { TimelinePanel } from './components/panels/TimelinePanel';
import { ProjectManagerModal } from './components/modals/ProjectManagerModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { ExportModal } from './components/modals/ExportModal';
import { ShortcutsModal } from './components/modals/ShortcutsModal';
import { AiStudioModal } from './components/modals/AiStudioModal';
import { useProjectStore } from './store/useProjectStore';
import { useWorkspaceStore } from './store/useWorkspaceStore';

export const App: React.FC = () => {
  const initializeApp = useProjectStore((s) => s.initializeApp);
  const saveCurrentProject = useProjectStore((s) => s.saveCurrentProject);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const deleteSelectedClip = useProjectStore((s) => s.deleteSelectedClip);
  const rippleDeleteClip = useProjectStore((s) => s.rippleDeleteClip);
  const copySelectedClip = useProjectStore((s) => s.copySelectedClip);
  const pasteClipboardClip = useProjectStore((s) => s.pasteClipboardClip);
  const addMarkerAtFrame = useProjectStore((s) => s.addMarkerAtFrame);
  const splitClipAtFrame = useProjectStore((s) => s.splitClipAtFrame);
  const selectedClipId = useProjectStore((s) => s.selectedClipId);
  const project = useProjectStore((s) => s.project);
  const preferences = useProjectStore((s) => s.preferences);

  const leftPanelWidth = useWorkspaceStore((s) => s.leftPanelWidth);
  const rightPanelWidth = useWorkspaceStore((s) => s.rightPanelWidth);
  const timelineHeight = useWorkspaceStore((s) => s.timelineHeight);
  const leftPanelCollapsed = useWorkspaceStore((s) => s.leftPanelCollapsed);
  const rightPanelCollapsed = useWorkspaceStore((s) => s.rightPanelCollapsed);
  const timelineCollapsed = useWorkspaceStore((s) => s.timelineCollapsed);
  const setLeftPanelWidth = useWorkspaceStore((s) => s.setLeftPanelWidth);
  const setRightPanelWidth = useWorkspaceStore((s) => s.setRightPanelWidth);
  const setTimelineHeight = useWorkspaceStore((s) => s.setTimelineHeight);
  const togglePlay = useWorkspaceStore((s) => s.togglePlay);
  const stepFrames = useWorkspaceStore((s) => s.stepFrames);
  const setActiveTool = useWorkspaceStore((s) => s.setActiveTool);
  const toggleSnap = useWorkspaceStore((s) => s.toggleSnap);
  const setProjectModalOpen = useWorkspaceStore((s) => s.setProjectModalOpen);
  const playheadFrame = useWorkspaceStore((s) => s.playheadFrame);

  const draggingDivider = useRef<'left' | 'right' | 'bottom' | null>(null);

  useEffect(() => {
    initializeApp();
  }, [initializeApp]);

  // Periodic background autosave loop
  useEffect(() => {
    const intervalSecs = preferences?.autosave_interval_secs ?? project.settings.autosave_interval_secs ?? 60;
    if (preferences && !preferences.autosave_enabled) return;

    const timer = window.setInterval(() => {
      const state = useProjectStore.getState();
      if (state.project.metadata.dirty) {
        state.runAutosaveCheckpoint();
        state.saveCurrentProject();
      }
    }, Math.max(15, intervalSecs) * 1000);

    return () => window.clearInterval(timer);
  }, [preferences, project.settings.autosave_interval_secs]);

  // Global Keyboard Shortcut Manager
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveCurrentProject();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        setProjectModalOpen(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copySelectedClip();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteClipboardClip(playheadFrame);
        return;
      }
      if (e.shiftKey && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        rippleDeleteClip();
        return;
      }

      switch (e.key) {
        case ' ':
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          stepFrames(-1);
          break;
        case 'ArrowRight':
          e.preventDefault();
          stepFrames(1);
          break;
        case 'v':
        case 'V':
          setActiveTool('select');
          break;
        case 'c':
        case 'C':
          setActiveTool('split');
          break;
        case 't':
        case 'T':
          setActiveTool('trim');
          break;
        case 'k':
        case 'K':
          setActiveTool('crop');
          break;
        case 'x':
        case 'X':
          setActiveTool('text');
          break;
        case 'n':
        case 'N':
          toggleSnap();
          break;
        case 'm':
        case 'M':
          addMarkerAtFrame(playheadFrame, `Marker @ ${playheadFrame}f`);
          break;
        case 's':
        case 'S':
          if (selectedClipId) {
            splitClipAtFrame(selectedClipId, playheadFrame);
          }
          break;
        case 'Delete':
        case 'Backspace':
          deleteSelectedClip();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    saveCurrentProject,
    setProjectModalOpen,
    undo,
    redo,
    togglePlay,
    stepFrames,
    setActiveTool,
    toggleSnap,
    selectedClipId,
    splitClipAtFrame,
    playheadFrame,
    deleteSelectedClip,
    rippleDeleteClip,
    copySelectedClip,
    pasteClipboardClip,
    addMarkerAtFrame,
  ]);

  // Draggable panel dividers handler
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!draggingDivider.current) return;
      if (draggingDivider.current === 'left') {
        setLeftPanelWidth(e.clientX);
      } else if (draggingDivider.current === 'right') {
        setRightPanelWidth(window.innerWidth - e.clientX);
      } else if (draggingDivider.current === 'bottom') {
        setTimelineHeight(window.innerHeight - e.clientY - 28);
      }
    };

    const handleMouseUp = () => {
      draggingDivider.current = null;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [setLeftPanelWidth, setRightPanelWidth, setTimelineHeight]);

  return (
    <div className="h-screen w-screen flex flex-col bg-callisto-bg text-callisto-text overflow-hidden">
      {/* A. Top Menu Bar */}
      <TopMenuBar />

      {/* B. Main NLE Toolbar */}
      <MainToolbar />

      {/* Upper 3-Column Workspace (Left Media Library | Center Preview Monitor | Right Inspector) */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {!leftPanelCollapsed && (
          <>
            <div style={{ width: `${leftPanelWidth}px` }} className="shrink-0 h-full">
              <MediaLibraryPanel />
            </div>
            <div
              onMouseDown={() => {
                draggingDivider.current = 'left';
              }}
              title="Drag to resize Media Library"
              className="w-1 bg-callisto-border hover:bg-callisto-accent cursor-col-resize transition-colors shrink-0"
            />
          </>
        )}

        <div className="flex-1 min-w-0 h-full">
          <PreviewMonitorPanel />
        </div>

        {!rightPanelCollapsed && (
          <>
            <div
              onMouseDown={() => {
                draggingDivider.current = 'right';
              }}
              title="Drag to resize Inspector Panel"
              className="w-1 bg-callisto-border hover:bg-callisto-accent cursor-col-resize transition-colors shrink-0"
            />
            <div style={{ width: `${rightPanelWidth}px` }} className="shrink-0 h-full">
              <InspectorPanel />
            </div>
          </>
        )}
      </div>

      {/* Bottom Multi-Track Timeline */}
      {!timelineCollapsed && (
        <>
          <div
            onMouseDown={() => {
              draggingDivider.current = 'bottom';
            }}
            title="Drag to resize Timeline"
            className="h-1 bg-callisto-border hover:bg-callisto-accent cursor-row-resize transition-colors shrink-0"
          />
          <div style={{ height: `${timelineHeight}px` }} className="shrink-0 w-full">
            <TimelinePanel />
          </div>
        </>
      )}

      {/* Bottom Status Bar */}
      <StatusBar />

      {/* Modals */}
      <ProjectManagerModal />
      <SettingsModal />
      <ExportModal />
      <ShortcutsModal />
      <AiStudioModal />
    </div>
  );
};

export default App;
