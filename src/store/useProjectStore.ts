import { create } from 'zustand';
import {
  buildInitialProjectDocument,
  CallistoIPC,
  createDefaultClip,
} from '../services/ipc';
import {
  BackupInfo,
  CacheStats,
  Clip,
  CreateProjectRequest,
  EffectInstance,
  ProjectDocument,
  RecentProjectRecord,
  SystemCapabilities,
  TrackKind,
  UserPreferences,
} from '../types/callisto';
import { useNotificationStore } from './useNotificationStore';

interface ProjectState {
  project: ProjectDocument;
  selectedClipId: string | null;
  selectedTrackId: string | null;
  previewAssetId: string | null;
  activeMediaFolder: string;
  backgroundTasksCount: number;
  cacheStats: CacheStats | null;
  undoStack: ProjectDocument[];
  redoStack: ProjectDocument[];
  recentProjects: RecentProjectRecord[];
  backupSnapshots: BackupInfo[];
  recoverableProject: ProjectDocument | null;
  systemCapabilities: SystemCapabilities | null;
  preferences: UserPreferences | null;
  lastAutosaveTime: string | null;
  isSaving: boolean;

  initializeApp: () => Promise<void>;
  createNewProject: (req: CreateProjectRequest) => Promise<void>;
  openProjectFromFile: (path: string) => Promise<void>;
  saveCurrentProject: (customPath?: string) => Promise<void>;
  updateActiveProjectSettings: (settings: {
    width: number;
    height: number;
    fps_num: number;
    fps_den: number;
    aspect_num: number;
    aspect_den: number;
    autosave_interval_secs: number;
  }) => Promise<void>;
  runAutosaveCheckpoint: () => Promise<void>;
  restoreRecoveredProject: () => void;
  dismissRecoveredProject: () => Promise<void>;
  createSnapshot: () => Promise<void>;
  renameActiveProject: (newName: string) => Promise<void>;
  importMediaFile: (filePath: string) => Promise<void>;
  loadVerifiedSampleMedia: () => Promise<void>;
  generateProxyForAsset: (assetId: string) => Promise<void>;
  moveAssetToFolder: (assetId: string, folder: string) => Promise<void>;
  setActiveMediaFolder: (folder: string) => void;
  setPreviewAssetId: (assetId: string | null) => void;
  refreshCacheStats: () => Promise<void>;
  purgeApplicationCache: () => Promise<void>;
  relinkAsset: (assetId: string, newPath: string) => Promise<void>;
  simulateAssetMissing: (assetId: string) => void;
  selectClip: (clipId: string | null, trackId?: string | null) => void;
  addTrack: (kind: TrackKind, name?: string) => Promise<void>;
  toggleTrackFlag: (trackId: string, flag: 'locked' | 'muted' | 'solo' | 'visible') => void;
  addClipToTrack: (
    trackId: string,
    name: string,
    startFrame: number,
    durationFrames: number,
    assetId?: string | null,
    textContent?: string | null
  ) => void;
  splitClipAtFrame: (clipId: string, splitFrame: number) => Promise<void>;
  updateSelectedClip: (updater: (clip: Clip) => Clip) => void;
  deleteSelectedClip: () => void;
  duplicateSelectedClip: () => void;
  addEffectToSelectedClip: (effectType: string, name: string) => void;
  toggleEffectOnSelectedClip: (effectId: string) => void;
  removeEffectFromSelectedClip: (effectId: string) => void;
  undo: () => void;
  redo: () => void;
  updatePreferences: (prefs: UserPreferences) => Promise<void>;
}

const initialProject = buildInitialProjectDocument({
  name: 'Callisto Studio Production',
  width: 1920,
  height: 1080,
  fps_num: 30,
  fps_den: 1,
  aspect_num: 16,
  aspect_den: 9,
});

export const useProjectStore = create<ProjectState>((set, get) => {
  const pushUndoState = (current: ProjectDocument) => {
    const stack = [...get().undoStack, structuredClone(current)].slice(-30);
    set({ undoStack: stack, redoStack: [] });
  };

  return {
    project: initialProject,
    selectedClipId: initialProject.sequences[0]?.tracks[2]?.clips[0]?.id ?? null,
    selectedTrackId: initialProject.sequences[0]?.tracks[2]?.id ?? null,
    previewAssetId: null,
    activeMediaFolder: 'ALL',
    backgroundTasksCount: 0,
    cacheStats: null,
    undoStack: [],
    redoStack: [],
    recentProjects: [],
    backupSnapshots: [],
    recoverableProject: null,
    systemCapabilities: null,
    preferences: null,
    lastAutosaveTime: null,
    isSaving: false,

    initializeApp: async () => {
      try {
        const [caps, prefs, recents, snapshots, recovered, cacheStats] = await Promise.all([
          CallistoIPC.getSystemCapabilities(),
          CallistoIPC.getUserPreferences(),
          CallistoIPC.listRecentProjects(),
          CallistoIPC.listBackupSnapshots(),
          CallistoIPC.checkCrashRecovery(),
          CallistoIPC.getCacheStatistics(),
        ]);
        set({
          systemCapabilities: caps,
          preferences: prefs,
          recentProjects: recents,
          backupSnapshots: snapshots,
          recoverableProject: recovered,
          cacheStats,
        });
      } catch (err) {
        useNotificationStore
          .getState()
          .pushNotification('warning', 'Initialization Notice', String(err));
      }
    },

    createNewProject: async (req) => {
      try {
        const doc = await CallistoIPC.createProject(req);
        const recents = await CallistoIPC.listRecentProjects();
        const firstClip =
          doc.sequences[0]?.tracks.flatMap((t) => t.clips)[0]?.id ?? null;
        set({
          project: doc,
          selectedClipId: firstClip,
          selectedTrackId: doc.sequences[0]?.tracks[0]?.id ?? null,
          undoStack: [],
          redoStack: [],
          recentProjects: recents,
        });
        useNotificationStore
          .getState()
          .pushNotification(
            'success',
            'Project Created',
            `Created '${doc.metadata.name}' (${doc.settings.width}x${doc.settings.height})`
          );
      } catch (err) {
        useNotificationStore
          .getState()
          .pushNotification('error', 'Create Project Failed', String(err));
      }
    },

    openProjectFromFile: async (path) => {
      try {
        const doc = await CallistoIPC.openProject(path);
        const recents = await CallistoIPC.listRecentProjects();
        const firstClip =
          doc.sequences[0]?.tracks.flatMap((t) => t.clips)[0]?.id ?? null;
        set({
          project: doc,
          selectedClipId: firstClip,
          undoStack: [],
          redoStack: [],
          recentProjects: recents,
        });
        useNotificationStore
          .getState()
          .pushNotification('success', 'Project Opened', `Loaded ${doc.metadata.name}`);
      } catch (err) {
        useNotificationStore
          .getState()
          .pushNotification('error', 'Open Project Failed', String(err));
      }
    },

    saveCurrentProject: async (customPath) => {
      set({ isSaving: true });
      try {
        const res = await CallistoIPC.saveProject(get().project, customPath);
        const recents = await CallistoIPC.listRecentProjects();
        set({
          project: res.project,
          recentProjects: recents,
          lastAutosaveTime: new Date().toLocaleTimeString(),
          isSaving: false,
        });
        useNotificationStore
          .getState()
          .pushNotification('success', 'Project Saved', `Saved to ${res.saved_path}`);
      } catch (err) {
        set({ isSaving: false });
        useNotificationStore
          .getState()
          .pushNotification('error', 'Save Failed', String(err));
      }
    },

    createSnapshot: async () => {
      try {
        const info = await CallistoIPC.createBackupSnapshot(get().project);
        const [recents, snapshots] = await Promise.all([
          CallistoIPC.listRecentProjects(),
          CallistoIPC.listBackupSnapshots(),
        ]);
        set({
          recentProjects: recents,
          backupSnapshots: snapshots,
          lastAutosaveTime: new Date().toLocaleTimeString(),
        });
        useNotificationStore
          .getState()
          .pushNotification(
            'info',
            'Backup Snapshot Created',
            `Snapshot written (${Math.round(info.size_bytes / 1024)} KB)`
          );
      } catch (err) {
        useNotificationStore
          .getState()
          .pushNotification('error', 'Snapshot Error', String(err));
      }
    },

    updateActiveProjectSettings: async (settings) => {
      try {
        pushUndoState(get().project);
        const updated = await CallistoIPC.updateProjectSettings({
          project: get().project,
          ...settings,
        });
        const recents = await CallistoIPC.listRecentProjects();
        set({ project: updated, recentProjects: recents });
        useNotificationStore
          .getState()
          .pushNotification(
            'success',
            'Project Settings Updated',
            `Updated sequence to ${updated.settings.width}×${updated.settings.height} @ ${updated.settings.frame_rate.num}/${updated.settings.frame_rate.den} FPS`
          );
      } catch (err) {
        useNotificationStore
          .getState()
          .pushNotification('error', 'Settings Update Failed', String(err));
      }
    },

    runAutosaveCheckpoint: async () => {
      try {
        await CallistoIPC.autosaveRecoveryCheckpoint(get().project);
        set({ lastAutosaveTime: new Date().toLocaleTimeString() });
      } catch {
        // Silent background recovery checkpoint failure
      }
    },

    restoreRecoveredProject: () => {
      const recovered = get().recoverableProject;
      if (!recovered) return;
      set({
        project: recovered,
        recoverableProject: null,
        selectedClipId: recovered.sequences[0]?.tracks.flatMap((t) => t.clips)[0]?.id ?? null,
      });
      CallistoIPC.dismissCrashRecovery().catch(() => {});
      useNotificationStore
        .getState()
        .pushNotification(
          'success',
          'Crash Recovery Restored',
          `Restored unsaved session for '${recovered.metadata.name}'`
        );
    },

    dismissRecoveredProject: async () => {
      await CallistoIPC.dismissCrashRecovery();
      set({ recoverableProject: null });
    },

    renameActiveProject: async (newName) => {
      try {
        const updated = await CallistoIPC.renameProject(get().project, newName);
        const recents = await CallistoIPC.listRecentProjects();
        set({ project: updated, recentProjects: recents });
        useNotificationStore
          .getState()
          .pushNotification('success', 'Project Renamed', `Renamed to '${updated.metadata.name}'`);
      } catch (err) {
        useNotificationStore
          .getState()
          .pushNotification('error', 'Rename Error', String(err));
      }
    },

    importMediaFile: async (filePath) => {
      set((s) => ({ backgroundTasksCount: s.backgroundTasksCount + 1 }));
      try {
        pushUndoState(get().project);
        const updated = await CallistoIPC.registerMediaAsset(get().project, filePath);
        const cacheStats = await CallistoIPC.getCacheStatistics();
        set((s) => ({
          project: updated,
          cacheStats,
          backgroundTasksCount: Math.max(0, s.backgroundTasksCount - 1),
        }));
        useNotificationStore
          .getState()
          .pushNotification('success', 'Media Imported', `Probed & cached ${filePath.split(/[\\/]/).pop()}`);
      } catch (err) {
        set((s) => ({ backgroundTasksCount: Math.max(0, s.backgroundTasksCount - 1) }));
        useNotificationStore
          .getState()
          .pushNotification('error', 'Media Import Failed', String(err));
      }
    },

    loadVerifiedSampleMedia: async () => {
      set((s) => ({ backgroundTasksCount: s.backgroundTasksCount + 1 }));
      try {
        pushUndoState(get().project);
        const updated = await CallistoIPC.createSampleMediaFiles(get().project);
        const cacheStats = await CallistoIPC.getCacheStatistics();
        set((s) => ({
          project: updated,
          cacheStats,
          backgroundTasksCount: Math.max(0, s.backgroundTasksCount - 1),
        }));
        useNotificationStore
          .getState()
          .pushNotification(
            'success',
            'Sample Media Generated & Probed',
            'Created real MP4 video and 48kHz WAV audio files on disk with thumbnails and waveforms'
          );
      } catch (err) {
        set((s) => ({ backgroundTasksCount: Math.max(0, s.backgroundTasksCount - 1) }));
        useNotificationStore
          .getState()
          .pushNotification('error', 'Sample Media Failed', String(err));
      }
    },

    generateProxyForAsset: async (assetId) => {
      set((s) => ({ backgroundTasksCount: s.backgroundTasksCount + 1 }));
      try {
        const updated = await CallistoIPC.generateAssetProxy(get().project, assetId);
        const cacheStats = await CallistoIPC.getCacheStatistics();
        set((s) => ({
          project: updated,
          cacheStats,
          backgroundTasksCount: Math.max(0, s.backgroundTasksCount - 1),
        }));
        useNotificationStore
          .getState()
          .pushNotification('success', 'Proxy Generated', 'Quarter-resolution proxy ready in cache');
      } catch (err) {
        set((s) => ({ backgroundTasksCount: Math.max(0, s.backgroundTasksCount - 1) }));
        useNotificationStore
          .getState()
          .pushNotification('error', 'Proxy Generation Failed', String(err));
      }
    },

    moveAssetToFolder: async (assetId, folder) => {
      try {
        const updated = await CallistoIPC.organizeMediaAsset(get().project, assetId, folder);
        set({ project: updated });
      } catch (err) {
        useNotificationStore
          .getState()
          .pushNotification('error', 'Folder Move Failed', String(err));
      }
    },

    setActiveMediaFolder: (folder) => set({ activeMediaFolder: folder }),
    setPreviewAssetId: (assetId) => set({ previewAssetId: assetId }),

    refreshCacheStats: async () => {
      const cacheStats = await CallistoIPC.getCacheStatistics();
      set({ cacheStats });
    },

    purgeApplicationCache: async () => {
      try {
        const report = await CallistoIPC.clearApplicationCache();
        const cacheStats = await CallistoIPC.getCacheStatistics();
        set({ cacheStats });
        useNotificationStore
          .getState()
          .pushNotification(
            'info',
            'Media Cache Cleared',
            `Removed ${report.entries_removed} cached files (${Math.round(report.bytes_freed / 1024)} KB freed)`
          );
      } catch (err) {
        useNotificationStore
          .getState()
          .pushNotification('error', 'Cache Cleanup Error', String(err));
      }
    },

    relinkAsset: async (assetId, newPath) => {
      try {
        pushUndoState(get().project);
        const updated = await CallistoIPC.relinkMissingMedia(get().project, assetId, newPath);
        set({ project: updated });
        useNotificationStore
          .getState()
          .pushNotification('success', 'Media Relinked', `Relinked asset to ${newPath}`);
      } catch (err) {
        useNotificationStore
          .getState()
          .pushNotification('error', 'Relink Failed', String(err));
      }
    },

    simulateAssetMissing: (assetId) => {
      const current = get().project;
      pushUndoState(current);
      set({
        project: {
          ...current,
          media_assets: current.media_assets.map((a) =>
            a.id === assetId ? { ...a, is_missing: true } : a
          ),
        },
      });
    },

    selectClip: (clipId, trackId) =>
      set((s) => ({
        selectedClipId: clipId,
        selectedTrackId: trackId !== undefined ? trackId : s.selectedTrackId,
      })),

    addTrack: async (kind, name) => {
      try {
        pushUndoState(get().project);
        const updated = await CallistoIPC.addTimelineTrack(get().project, kind, name);
        set({ project: updated });
        useNotificationStore
          .getState()
          .pushNotification('info', 'Track Added', `Added new ${kind} track`);
      } catch (err) {
        useNotificationStore
          .getState()
          .pushNotification('error', 'Add Track Failed', String(err));
      }
    },

    toggleTrackFlag: (trackId, flag) => {
      const current = get().project;
      pushUndoState(current);
      set({
        project: {
          ...current,
          metadata: { ...current.metadata, dirty: true },
          sequences: current.sequences.map((seq) => ({
            ...seq,
            tracks: seq.tracks.map((t) =>
              t.id === trackId ? { ...t, [flag]: !t[flag] } : t
            ),
          })),
        },
      });
    },

    addClipToTrack: (trackId, name, startFrame, durationFrames, assetId = null, textContent = null) => {
      const current = get().project;
      const targetTrack = current.sequences[0]?.tracks.find((t) => t.id === trackId);
      if (targetTrack?.locked) {
        useNotificationStore
          .getState()
          .pushNotification('warning', 'Track Locked', `Unlock '${targetTrack.name}' before editing`);
        return;
      }
      pushUndoState(current);
      const colorTag =
        targetTrack?.kind === 'Text'
          ? '#8b5cf6'
          : targetTrack?.kind === 'Audio'
            ? '#10b981'
            : '#3b82f6';
      const newClip = createDefaultClip(
        name,
        startFrame,
        durationFrames,
        assetId,
        textContent,
        colorTag
      );
      set({
        selectedClipId: newClip.id,
        selectedTrackId: trackId,
        project: {
          ...current,
          metadata: { ...current.metadata, dirty: true, updated_at: new Date().toISOString() },
          sequences: current.sequences.map((seq) => ({
            ...seq,
            tracks: seq.tracks.map((t) =>
              t.id === trackId ? { ...t, clips: [...t.clips, newClip] } : t
            ),
          })),
        },
      });
    },

    splitClipAtFrame: async (clipId, splitFrame) => {
      try {
        pushUndoState(get().project);
        const updated = await CallistoIPC.splitTimelineClip(get().project, clipId, splitFrame);
        set({ project: updated });
        useNotificationStore
          .getState()
          .pushNotification('success', 'Clip Split', `Split clip at frame ${splitFrame}`);
      } catch (err) {
        useNotificationStore
          .getState()
          .pushNotification('warning', 'Split Clip Notice', String(err));
      }
    },

    updateSelectedClip: (updater) => {
      const { project, selectedClipId } = get();
      if (!selectedClipId) return;
      pushUndoState(project);
      set({
        project: {
          ...project,
          metadata: { ...project.metadata, dirty: true, updated_at: new Date().toISOString() },
          sequences: project.sequences.map((seq) => ({
            ...seq,
            tracks: seq.tracks.map((track) => {
              if (track.locked) return track;
              return {
                ...track,
                clips: track.clips.map((c) => (c.id === selectedClipId ? updater(c) : c)),
              };
            }),
          })),
        },
      });
    },

    deleteSelectedClip: () => {
      const { project, selectedClipId } = get();
      if (!selectedClipId) return;
      pushUndoState(project);
      set({
        selectedClipId: null,
        project: {
          ...project,
          metadata: { ...project.metadata, dirty: true },
          sequences: project.sequences.map((seq) => ({
            ...seq,
            tracks: seq.tracks.map((track) =>
              track.locked
                ? track
                : { ...track, clips: track.clips.filter((c) => c.id !== selectedClipId) }
            ),
          })),
        },
      });
      useNotificationStore
        .getState()
        .pushNotification('info', 'Clip Deleted', 'Removed selected clip from timeline');
    },

    duplicateSelectedClip: () => {
      const { project, selectedClipId } = get();
      if (!selectedClipId) return;
      pushUndoState(project);
      let newClipId: string | null = null;
      const nextSequences = project.sequences.map((seq) => ({
        ...seq,
        tracks: seq.tracks.map((track) => {
          const found = track.clips.find((c) => c.id === selectedClipId);
          if (!found || track.locked) return track;
          const copy: Clip = {
            ...structuredClone(found),
            id: `clip-${Date.now().toString(36)}`,
            name: `${found.name} (Copy)`,
            start_frame: found.start_frame + found.duration_frames,
          };
          newClipId = copy.id;
          return { ...track, clips: [...track.clips, copy] };
        }),
      }));
      set({
        selectedClipId: newClipId ?? selectedClipId,
        project: {
          ...project,
          metadata: { ...project.metadata, dirty: true },
          sequences: nextSequences,
        },
      });
    },

    addEffectToSelectedClip: (effectType, name) => {
      get().updateSelectedClip((clip) => {
        const nextEffect: EffectInstance = {
          id: `fx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          effect_type: effectType,
          name,
          enabled: true,
          intensity: 50,
        };
        return { ...clip, effects: [...clip.effects, nextEffect] };
      });
    },

    toggleEffectOnSelectedClip: (effectId) => {
      get().updateSelectedClip((clip) => ({
        ...clip,
        effects: clip.effects.map((fx) =>
          fx.id === effectId ? { ...fx, enabled: !fx.enabled } : fx
        ),
      }));
    },

    removeEffectFromSelectedClip: (effectId) => {
      get().updateSelectedClip((clip) => ({
        ...clip,
        effects: clip.effects.filter((fx) => fx.id !== effectId),
      }));
    },

    undo: () => {
      const { undoStack, redoStack, project } = get();
      if (undoStack.length === 0) return;
      const previous = undoStack[undoStack.length - 1];
      set({
        project: previous,
        undoStack: undoStack.slice(0, -1),
        redoStack: [structuredClone(project), ...redoStack].slice(0, 30),
      });
    },

    redo: () => {
      const { undoStack, redoStack, project } = get();
      if (redoStack.length === 0) return;
      const next = redoStack[0];
      set({
        project: next,
        redoStack: redoStack.slice(1),
        undoStack: [...undoStack, structuredClone(project)].slice(-30),
      });
    },

    updatePreferences: async (prefs) => {
      const saved = await CallistoIPC.saveUserPreferences(prefs);
      set({ preferences: saved });
      useNotificationStore
        .getState()
        .pushNotification('success', 'Preferences Saved', 'Application preferences updated in SQLite');
    },
  };
});
