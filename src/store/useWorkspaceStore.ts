import { create } from 'zustand';
import { ActiveTool, InspectorTab, PlaybackQuality } from '../types/callisto';

interface WorkspaceState {
  activeTool: ActiveTool;
  inspectorTab: InspectorTab;
  playbackQuality: PlaybackQuality;
  isPlaying: boolean;
  playheadFrame: number;
  timelineZoom: number; // pixels per frame
  snapEnabled: boolean;
  leftPanelWidth: number;
  rightPanelWidth: number;
  timelineHeight: number;
  leftPanelCollapsed: boolean;
  rightPanelCollapsed: boolean;
  timelineCollapsed: boolean;
  projectModalOpen: boolean;
  settingsModalOpen: boolean;
  exportModalOpen: boolean;
  shortcutsModalOpen: boolean;
  aiModalOpen: boolean;
  mediaFilter: 'ALL' | 'Video' | 'Audio' | 'Image';
  mediaSearchQuery: string;

  setActiveTool: (tool: ActiveTool) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setPlaybackQuality: (quality: PlaybackQuality) => void;
  setIsPlaying: (playing: boolean) => void;
  togglePlay: () => void;
  setPlayheadFrame: (frame: number) => void;
  stepFrames: (delta: number) => void;
  setTimelineZoom: (zoom: number) => void;
  toggleSnap: () => void;
  setLeftPanelWidth: (width: number) => void;
  setRightPanelWidth: (width: number) => void;
  setTimelineHeight: (height: number) => void;
  toggleLeftPanel: () => void;
  toggleRightPanel: () => void;
  toggleTimeline: () => void;
  setProjectModalOpen: (open: boolean) => void;
  setSettingsModalOpen: (open: boolean) => void;
  setExportModalOpen: (open: boolean) => void;
  setShortcutsModalOpen: (open: boolean) => void;
  setAiModalOpen: (open: boolean) => void;
  setMediaFilter: (filter: 'ALL' | 'Video' | 'Audio' | 'Image') => void;
  setMediaSearchQuery: (query: string) => void;
  resetWorkspaceLayout: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  activeTool: 'select',
  inspectorTab: 'transform',
  playbackQuality: 'Full',
  isPlaying: false,
  playheadFrame: 0,
  timelineZoom: 2.2,
  snapEnabled: true,
  leftPanelWidth: 320,
  rightPanelWidth: 340,
  timelineHeight: 300,
  leftPanelCollapsed: false,
  rightPanelCollapsed: false,
  timelineCollapsed: false,
  projectModalOpen: false,
  settingsModalOpen: false,
  exportModalOpen: false,
  shortcutsModalOpen: false,
  aiModalOpen: false,
  mediaFilter: 'ALL',
  mediaSearchQuery: '',

  setActiveTool: (activeTool) => set({ activeTool }),
  setInspectorTab: (inspectorTab) => set({ inspectorTab }),
  setPlaybackQuality: (playbackQuality) => set({ playbackQuality }),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  togglePlay: () => set((s) => ({ isPlaying: !s.isPlaying })),
  setPlayheadFrame: (frame) => set({ playheadFrame: Math.max(0, Math.round(frame)) }),
  stepFrames: (delta) =>
    set((s) => ({ isPlaying: false, playheadFrame: Math.max(0, s.playheadFrame + delta) })),
  setTimelineZoom: (zoom) => set({ timelineZoom: Math.min(12, Math.max(0.4, zoom)) }),
  toggleSnap: () => set((s) => ({ snapEnabled: !s.snapEnabled })),
  setLeftPanelWidth: (w) => set({ leftPanelWidth: Math.min(540, Math.max(220, w)) }),
  setRightPanelWidth: (w) => set({ rightPanelWidth: Math.min(540, Math.max(240, w)) }),
  setTimelineHeight: (h) => set({ timelineHeight: Math.min(520, Math.max(180, h)) }),
  toggleLeftPanel: () => set((s) => ({ leftPanelCollapsed: !s.leftPanelCollapsed })),
  toggleRightPanel: () => set((s) => ({ rightPanelCollapsed: !s.rightPanelCollapsed })),
  toggleTimeline: () => set((s) => ({ timelineCollapsed: !s.timelineCollapsed })),
  setProjectModalOpen: (projectModalOpen) => set({ projectModalOpen }),
  setSettingsModalOpen: (settingsModalOpen) => set({ settingsModalOpen }),
  setExportModalOpen: (exportModalOpen) => set({ exportModalOpen }),
  setShortcutsModalOpen: (shortcutsModalOpen) => set({ shortcutsModalOpen }),
  setAiModalOpen: (aiModalOpen) => set({ aiModalOpen }),
  setMediaFilter: (mediaFilter) => set({ mediaFilter }),
  setMediaSearchQuery: (mediaSearchQuery) => set({ mediaSearchQuery }),
  resetWorkspaceLayout: () =>
    set({
      leftPanelWidth: 320,
      rightPanelWidth: 340,
      timelineHeight: 300,
      leftPanelCollapsed: false,
      rightPanelCollapsed: false,
      timelineCollapsed: false,
    }),
}));
