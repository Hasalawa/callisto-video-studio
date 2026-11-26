import React, { useMemo, useRef, useState } from 'react';
import {
  FolderPlus,
  Search,
  Video,
  Music,
  Image as ImageIcon,
  Layers,
  Plus,
  AlertTriangle,
  Link2,
  CheckCircle,
  Sparkles,
  Cpu,
  Eye,
  Folder,
  Loader2,
  LayoutGrid,
  List as ListIcon,
  ArrowUpDown,
  Trash2,
  Edit3,
  XCircle,
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import {
  MediaAsset,
  MediaSortDirection,
  MediaSortField,
  MediaViewMode,
  ProxyQualityPreset,
} from '../../types/callisto';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatDurationLabel(asset: MediaAsset, projectFps: number): string {
  const secs =
    asset.duration_secs && asset.duration_secs > 0
      ? asset.duration_secs
      : asset.duration_frames / Math.max(1, projectFps);
  const mins = Math.floor(secs / 60);
  const remSecs = (secs % 60).toFixed(1);
  return mins > 0 ? `${mins}m ${remSecs}s (${asset.duration_frames}f)` : `${remSecs}s (${asset.duration_frames}f)`;
}

function formatChannelsLabel(channels: number | null): string {
  if (!channels) return '';
  if (channels === 1) return 'Mono (1ch)';
  if (channels === 2) return 'Stereo (2ch)';
  return `${channels}ch Surround`;
}

export const MediaLibraryPanel: React.FC = () => {
  const [importPathInput, setImportPathInput] = useState('');
  const [folderImportPathInput, setFolderImportPathInput] = useState('');
  const [showFolderImportBar, setShowFolderImportBar] = useState(false);
  const [newBinInput, setNewBinInput] = useState('');
  const [showNewBinBar, setShowNewBinBar] = useState(false);
  const [viewMode, setViewMode] = useState<MediaViewMode>('list');
  const [sortField, setSortField] = useState<MediaSortField>('date');
  const [sortDir, setSortDir] = useState<MediaSortDirection>('desc');
  const [relinkTargetId, setRelinkTargetId] = useState<string | null>(null);
  const [relinkNewPath, setRelinkNewPath] = useState('');
  const [renamingAssetId, setRenamingAssetId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [contextMenuAssetId, setContextMenuAssetId] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const project = useProjectStore((s) => s.project);
  const previewAssetId = useProjectStore((s) => s.previewAssetId);
  const selectedAssetIds = useProjectStore((s) => s.selectedAssetIds);
  const customMediaFolders = useProjectStore((s) => s.customMediaFolders);
  const proxyQualityPreset = useProjectStore((s) => s.proxyQualityPreset);
  const activeMediaFolder = useProjectStore((s) => s.activeMediaFolder);
  const backgroundTasksCount = useProjectStore((s) => s.backgroundTasksCount);

  const importMediaFile = useProjectStore((s) => s.importMediaFile);
  const importMediaBatch = useProjectStore((s) => s.importMediaBatch);
  const importMediaFolder = useProjectStore((s) => s.importMediaFolder);
  const cancelActiveMediaOperation = useProjectStore((s) => s.cancelActiveMediaOperation);
  const loadVerifiedSampleMedia = useProjectStore((s) => s.loadVerifiedSampleMedia);
  const generateProxyForAsset = useProjectStore((s) => s.generateProxyForAsset);
  const toggleProjectProxyEnabled = useProjectStore((s) => s.toggleProjectProxyEnabled);
  const setProxyQualityPreset = useProjectStore((s) => s.setProxyQualityPreset);
  const renameMediaAssetLabel = useProjectStore((s) => s.renameMediaAssetLabel);
  const removeMediaAssetsFromLibrary = useProjectStore((s) => s.removeMediaAssetsFromLibrary);
  const toggleAssetSelection = useProjectStore((s) => s.toggleAssetSelection);
  const clearAssetSelection = useProjectStore((s) => s.clearAssetSelection);
  const addCustomMediaFolder = useProjectStore((s) => s.addCustomMediaFolder);
  const moveAssetToFolder = useProjectStore((s) => s.moveAssetToFolder);
  const setActiveMediaFolder = useProjectStore((s) => s.setActiveMediaFolder);
  const setPreviewAssetId = useProjectStore((s) => s.setPreviewAssetId);
  const relinkAsset = useProjectStore((s) => s.relinkAsset);
  const simulateAssetMissing = useProjectStore((s) => s.simulateAssetMissing);
  const addClipToTrack = useProjectStore((s) => s.addClipToTrack);

  const mediaFilter = useWorkspaceStore((s) => s.mediaFilter);
  const setMediaFilter = useWorkspaceStore((s) => s.setMediaFilter);
  const mediaSearchQuery = useWorkspaceStore((s) => s.mediaSearchQuery);
  const setMediaSearchQuery = useWorkspaceStore((s) => s.setMediaSearchQuery);
  const playheadFrame = useWorkspaceStore((s) => s.playheadFrame);

  const projectFps = useMemo(
    () =>
      Math.max(
        1,
        Math.round(project.settings.frame_rate.num / project.settings.frame_rate.den)
      ),
    [project.settings.frame_rate]
  );

  const folderBins = useMemo(() => {
    const set = new Set<string>(['ALL', ...customMediaFolders]);
    for (const a of project.media_assets) {
      if (a.folder) set.add(a.folder);
    }
    return Array.from(set);
  }, [customMediaFolders, project.media_assets]);

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = importPathInput.trim();
    if (!trimmed) return;
    if (trimmed.includes(',') || trimmed.includes(';')) {
      const paths = trimmed
        .split(/[,;]/)
        .map((p) => p.trim())
        .filter(Boolean);
      await importMediaBatch(paths, activeMediaFolder);
    } else {
      await importMediaFile(trimmed);
    }
    setImportPathInput('');
  };

  const handleFolderImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = folderImportPathInput.trim();
    if (!trimmed) return;
    await importMediaFolder(trimmed, activeMediaFolder);
    setFolderImportPathInput('');
    setShowFolderImportBar(false);
  };

  const handleCreateBinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newBinInput.trim();
    if (!trimmed) return;
    addCustomMediaFolder(trimmed);
    setNewBinInput('');
    setShowNewBinBar(false);
  };

  const handleNativeFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const paths: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i] as File & { path?: string };
      paths.push(f.path || f.name);
    }
    if (paths.length === 1) {
      await importMediaFile(paths[0]);
    } else {
      await importMediaBatch(paths, activeMediaFolder);
    }
    e.target.value = '';
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = e.dataTransfer.files;
    if (!files || files.length === 0) return;
    const paths: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i] as File & { path?: string };
      paths.push(f.path || f.name);
    }
    if (paths.length === 1) {
      await importMediaFile(paths[0]);
    } else {
      await importMediaBatch(paths, activeMediaFolder);
    }
  };

  const handleInsertToTimeline = (asset: MediaAsset) => {
    const seq =
      project.sequences.find((s) => s.id === project.active_sequence_id) ??
      project.sequences[0];
    if (!seq) return;
    const targetTrack =
      asset.media_kind === 'Audio'
        ? seq.tracks.find((t) => t.kind === 'Audio')
        : seq.tracks.find((t) => t.kind === 'Video');

    if (targetTrack) {
      addClipToTrack(
        targetTrack.id,
        asset.name,
        playheadFrame,
        asset.duration_frames,
        asset.id,
        null
      );
    }
  };

  const filteredAndSortedAssets = useMemo(() => {
    const filtered = project.media_assets.filter((asset) => {
      const matchesKind = mediaFilter === 'ALL' || asset.media_kind === mediaFilter;
      const matchesFolder =
        activeMediaFolder === 'ALL' ||
        asset.folder.toLowerCase() === activeMediaFolder.toLowerCase();
      const matchesQuery =
        !mediaSearchQuery.trim() ||
        asset.name.toLowerCase().includes(mediaSearchQuery.toLowerCase()) ||
        asset.extension.toLowerCase().includes(mediaSearchQuery.toLowerCase()) ||
        (asset.codec_name ?? '').toLowerCase().includes(mediaSearchQuery.toLowerCase());
      return matchesKind && matchesFolder && matchesQuery;
    });

    const dirMultiplier = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortField) {
        case 'name':
          return a.name.localeCompare(b.name) * dirMultiplier;
        case 'duration':
          return (a.duration_frames - b.duration_frames) * dirMultiplier;
        case 'size':
          return (a.file_size_bytes - b.file_size_bytes) * dirMultiplier;
        case 'kind':
          return a.media_kind.localeCompare(b.media_kind) * dirMultiplier;
        case 'date':
        default:
          return a.imported_at.localeCompare(b.imported_at) * dirMultiplier;
      }
    });
  }, [
    project.media_assets,
    mediaFilter,
    activeMediaFolder,
    mediaSearchQuery,
    sortField,
    sortDir,
  ]);

  return (
    <aside
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className={`h-full bg-callisto-panel border-r border-callisto-border flex flex-col text-xs select-none transition-colors ${
        isDragOver ? 'ring-2 ring-callisto-accent bg-callisto-accent/5' : ''
      }`}
    >
      {/* Header */}
      <div className="p-2.5 border-b border-callisto-border flex items-center justify-between bg-callisto-surface">
        <div className="flex items-center space-x-2">
          <Layers className="w-4 h-4 text-callisto-accent" />
          <span className="font-semibold text-callisto-text">Media Library</span>
        </div>

        <div className="flex items-center space-x-1.5">
          {backgroundTasksCount > 0 && (
            <button
              type="button"
              onClick={() => cancelActiveMediaOperation()}
              title="Click to cancel active media background worker"
              className="text-[10px] px-1.5 py-0.5 rounded bg-callisto-accent/20 hover:bg-rose-500/30 text-callisto-accent hover:text-rose-200 flex items-center gap-1"
            >
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>{backgroundTasksCount} Worker(s)</span>
              <XCircle className="w-3 h-3" />
            </button>
          )}

          {/* Grid / List View Mode Toggle */}
          <div className="flex items-center bg-callisto-bg rounded border border-callisto-border p-0.5">
            <button
              type="button"
              aria-label="List View"
              onClick={() => setViewMode('list')}
              className={`p-1 rounded ${
                viewMode === 'list'
                  ? 'bg-callisto-accent text-white'
                  : 'text-callisto-muted hover:text-white'
              }`}
              title="List View"
            >
              <ListIcon className="w-3 h-3" />
            </button>
            <button
              type="button"
              aria-label="Grid View"
              onClick={() => setViewMode('grid')}
              className={`p-1 rounded ${
                viewMode === 'grid'
                  ? 'bg-callisto-accent text-white'
                  : 'text-callisto-muted hover:text-white'
              }`}
              title="Grid View"
            >
              <LayoutGrid className="w-3 h-3" />
            </button>
          </div>

          <span className="text-[11px] px-1.5 py-0.5 rounded bg-callisto-elevated text-callisto-muted font-mono">
            {project.media_assets.length} Assets
          </span>
        </div>
      </div>

      {/* Import Form & Real Sample Media Generator */}
      <form onSubmit={handleImportSubmit} className="p-2.5 border-b border-callisto-border space-y-2">
        <div className="flex items-center space-x-1.5">
          <input
            type="text"
            value={importPathInput}
            onChange={(e) => setImportPathInput(e.target.value)}
            placeholder="Import file path(s) (MP4, MOV, WAV, PNG...)"
            aria-label="Import Media Path"
            className="flex-1 bg-callisto-bg border border-callisto-border rounded px-2.5 py-1.5 text-callisto-text placeholder:text-callisto-muted/60 focus:outline-none focus:border-callisto-accent"
          />
          <button
            type="submit"
            className="px-2.5 py-1.5 rounded bg-callisto-accent hover:bg-blue-600 text-white font-medium flex items-center gap-1"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Import</span>
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".mp4,.mov,.mkv,.webm,.avi,.mp3,.wav,.aac,.flac,.ogg,.png,.jpeg,.jpg,.webp,.bmp"
          onChange={handleNativeFileChange}
          className="hidden"
        />

        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="py-1 px-1.5 rounded bg-callisto-elevated hover:bg-callisto-border text-callisto-text flex items-center justify-center gap-1 transition-colors text-[10px]"
          >
            <Folder className="w-3 h-3 text-callisto-accent" />
            <span>Browse Files</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFolderImportBar((v) => !v)}
            className="py-1 px-1.5 rounded bg-callisto-elevated hover:bg-callisto-border text-callisto-text flex items-center justify-center gap-1 transition-colors text-[10px]"
          >
            <FolderPlus className="w-3 h-3 text-emerald-400" />
            <span>Import Folder</span>
          </button>

          <button
            type="button"
            onClick={() => loadVerifiedSampleMedia()}
            className="py-1 px-1.5 rounded bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/40 text-violet-300 flex items-center justify-center gap-1 transition-colors text-[10px]"
            title="Generate real ISO-BMFF MP4 and 48kHz PCM WAV files on disk and probe them"
          >
            <Sparkles className="w-3 h-3" />
            <span>Generate Real Samples</span>
          </button>
        </div>
      </form>

      {/* Optional Folder Import Bar */}
      {showFolderImportBar && (
        <form
          onSubmit={handleFolderImportSubmit}
          className="px-2.5 py-2 border-b border-callisto-border bg-callisto-bg/60 flex items-center space-x-1.5"
        >
          <input
            type="text"
            value={folderImportPathInput}
            onChange={(e) => setFolderImportPathInput(e.target.value)}
            placeholder="Directory path to scan (e.g. D:/CameraRoll)"
            aria-label="Import Folder Path"
            className="flex-1 bg-callisto-surface border border-callisto-border rounded px-2 py-1 text-callisto-text text-[11px]"
          />
          <button
            type="submit"
            className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-[11px]"
          >
            Scan Folder
          </button>
        </form>
      )}

      {/* Proxy Workflow Bar */}
      <div className="px-2.5 py-1.5 border-b border-callisto-border bg-callisto-surface/50 flex items-center justify-between gap-2 text-[10px]">
        <div className="flex items-center space-x-1.5">
          <button
            type="button"
            onClick={() => toggleProjectProxyEnabled()}
            className={`px-2 py-0.5 rounded font-medium border transition-colors ${
              project.settings.proxy_enabled
                ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300'
                : 'bg-callisto-bg border-callisto-border text-callisto-muted hover:text-white'
            }`}
          >
            {project.settings.proxy_enabled ? 'Proxies: ON' : 'Proxies: OFF'}
          </button>
          <select
            aria-label="Proxy Quality Preset"
            value={proxyQualityPreset}
            onChange={(e) => setProxyQualityPreset(e.target.value as ProxyQualityPreset)}
            className="bg-callisto-bg border border-callisto-border rounded px-1.5 py-0.5 text-callisto-muted"
          >
            <option value="Quarter">1/4 Res Proxy</option>
            <option value="Half">1/2 Res Proxy</option>
            <option value="Standard720p">720p Proxy</option>
          </select>
        </div>

        {/* Multi-selection batch controls */}
        {selectedAssetIds.length > 0 && (
          <div className="flex items-center space-x-1">
            <span className="text-callisto-accent font-mono">
              {selectedAssetIds.length} sel
            </span>
            <button
              type="button"
              onClick={() => removeMediaAssetsFromLibrary(selectedAssetIds)}
              className="px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 flex items-center gap-0.5"
              title="Remove selected items from library (original files on disk are preserved)"
            >
              <Trash2 className="w-2.5 h-2.5" />
              <span>Remove</span>
            </button>
            <button
              type="button"
              onClick={() => clearAssetSelection()}
              className="text-callisto-muted hover:text-white px-1"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Media Kind Tabs, Folder Bins, Search & Sorting */}
      <div className="p-2.5 border-b border-callisto-border space-y-2">
        <div className="grid grid-cols-4 gap-1 bg-callisto-bg p-1 rounded border border-callisto-border">
          {(['ALL', 'Video', 'Audio', 'Image'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setMediaFilter(tab)}
              className={`py-1 rounded text-[11px] font-medium transition-colors ${
                mediaFilter === tab
                  ? 'bg-callisto-accent text-white'
                  : 'text-callisto-muted hover:text-white'
              }`}
            >
              {tab === 'ALL' ? 'All Types' : tab}
            </button>
          ))}
        </div>

        {/* Folder Bins Filter + Add Bin */}
        <div className="flex items-center space-x-1 overflow-x-auto pb-0.5">
          {folderBins.map((bin) => (
            <button
              key={bin}
              type="button"
              onClick={() => setActiveMediaFolder(bin)}
              className={`px-2 py-0.5 rounded text-[10px] font-medium shrink-0 border transition-colors ${
                activeMediaFolder === bin
                  ? 'bg-callisto-elevated border-callisto-accent text-white'
                  : 'bg-callisto-bg border-callisto-border text-callisto-muted hover:text-white'
              }`}
            >
              {bin === 'ALL' ? 'All Bins' : bin}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowNewBinBar((v) => !v)}
            className="px-1.5 py-0.5 rounded text-[10px] bg-callisto-bg border border-dashed border-callisto-border text-callisto-muted hover:text-white shrink-0"
            title="Create new folder bin"
          >
            + Bin
          </button>
        </div>

        {showNewBinBar && (
          <form onSubmit={handleCreateBinSubmit} className="flex items-center space-x-1">
            <input
              type="text"
              value={newBinInput}
              onChange={(e) => setNewBinInput(e.target.value)}
              placeholder="New folder bin name..."
              aria-label="New Folder Bin Name"
              className="flex-1 bg-callisto-bg border border-callisto-border rounded px-2 py-0.5 text-[11px] text-callisto-text"
            />
            <button
              type="submit"
              className="px-2 py-0.5 rounded bg-callisto-accent text-white text-[10px]"
            >
              Add
            </button>
          </form>
        )}

        {/* Search & Sort Controls */}
        <div className="flex items-center space-x-1.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-callisto-muted absolute left-2.5 top-2" />
            <input
              type="text"
              value={mediaSearchQuery}
              onChange={(e) => setMediaSearchQuery(e.target.value)}
              placeholder="Search name, ext, codec..."
              aria-label="Search Media Assets"
              className="w-full bg-callisto-bg border border-callisto-border rounded pl-8 pr-2 py-1 text-callisto-text placeholder:text-callisto-muted/60 focus:outline-none focus:border-callisto-accent"
            />
          </div>

          <select
            aria-label="Sort Media By"
            value={sortField}
            onChange={(e) => setSortField(e.target.value as MediaSortField)}
            className="bg-callisto-bg border border-callisto-border rounded px-1.5 py-1 text-[10px] text-callisto-muted"
          >
            <option value="date">Sort: Date</option>
            <option value="name">Sort: Name</option>
            <option value="duration">Sort: Duration</option>
            <option value="size">Sort: Size</option>
            <option value="kind">Sort: Type</option>
          </select>

          <button
            type="button"
            aria-label="Toggle Sort Direction"
            onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
            className="p-1 rounded bg-callisto-bg border border-callisto-border text-callisto-muted hover:text-white"
            title={`Sort ${sortDir === 'asc' ? 'Ascending' : 'Descending'}`}
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Asset List / Grid */}
      <div
        className={`flex-1 overflow-y-auto p-2.5 ${
          viewMode === 'grid' ? 'grid grid-cols-2 gap-2 content-start' : 'space-y-2'
        }`}
      >
        {filteredAndSortedAssets.length === 0 ? (
          <div
            className={`${
              viewMode === 'grid' ? 'col-span-2' : ''
            } h-48 border border-dashed border-callisto-border rounded-lg flex flex-col items-center justify-center text-center p-4 text-callisto-muted`}
          >
            <Video className="w-7 h-7 mb-2 text-callisto-accent/60" />
            <p className="font-medium text-callisto-text mb-1">Drop Media Files Here</p>
            <p className="text-[11px]">
              Supports MP4, MOV, MKV, WebM, AVI, MP3, WAV, AAC, FLAC, OGG, PNG, JPG, WebP, and BMP with real container probing & proxy caching.
            </p>
          </div>
        ) : (
          filteredAndSortedAssets.map((asset) => {
            const isPreviewing = previewAssetId === asset.id;
            const isSelected = selectedAssetIds.includes(asset.id);
            const isContextOpen = contextMenuAssetId === asset.id;
            const channelsLabel = formatChannelsLabel(asset.audio_channels);

            return (
              <div
                key={asset.id}
                draggable={!asset.is_missing}
                onClick={(e) => toggleAssetSelection(asset.id, e.ctrlKey || e.metaKey || e.shiftKey)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenuAssetId(isContextOpen ? null : asset.id);
                }}
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/x-callisto-asset-id', asset.id);
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                className={`p-2.5 rounded-md border transition-colors ${
                  asset.is_missing
                    ? 'bg-rose-950/20 border-rose-500/40'
                    : isSelected || isPreviewing
                      ? 'bg-callisto-elevated border-callisto-accent'
                      : 'bg-callisto-surface border-callisto-border hover:border-callisto-accent/50 cursor-grab active:cursor-grabbing'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center space-x-2 min-w-0">
                    {/* Thumbnail Visual Slate */}
                    <div
                      className={`w-11 h-9 rounded flex flex-col items-center justify-center shrink-0 border border-white/10 relative overflow-hidden ${
                        asset.media_kind === 'Video'
                          ? 'bg-gradient-to-br from-blue-600/30 to-indigo-900/40 text-blue-400'
                          : asset.media_kind === 'Audio'
                            ? 'bg-gradient-to-br from-emerald-600/30 to-teal-900/40 text-emerald-400'
                            : 'bg-gradient-to-br from-violet-600/30 to-purple-900/40 text-violet-400'
                      }`}
                      title={asset.thumbnail_path ? `Cached Thumbnail: ${asset.thumbnail_path}` : asset.name}
                    >
                      {asset.media_kind === 'Video' && <Video className="w-4 h-4" />}
                      {asset.media_kind === 'Audio' && <Music className="w-4 h-4" />}
                      {asset.media_kind === 'Image' && <ImageIcon className="w-4 h-4" />}
                      <span className="text-[8px] font-mono uppercase opacity-80">
                        {asset.extension}
                      </span>
                    </div>

                    <div className="min-w-0">
                      {renamingAssetId === asset.id ? (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            await renameMediaAssetLabel(asset.id, renameValue);
                            setRenamingAssetId(null);
                          }}
                          className="flex items-center space-x-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            aria-label="Rename Media Asset Label"
                            className="bg-callisto-bg border border-callisto-accent rounded px-1.5 py-0.5 text-callisto-text text-[11px] w-32"
                            autoFocus
                          />
                          <button
                            type="submit"
                            className="px-1.5 py-0.5 rounded bg-callisto-accent text-white text-[10px]"
                          >
                            Save
                          </button>
                        </form>
                      ) : (
                        <p className="font-medium text-callisto-text truncate" title={asset.name}>
                          {asset.name}
                        </p>
                      )}
                      <p className="text-[10px] text-callisto-muted font-mono truncate">
                        {asset.extension.toUpperCase()}
                        {asset.codec_name ? ` (${asset.codec_name})` : ''} ·{' '}
                        {formatDurationLabel(asset, projectFps)}
                        {asset.width ? ` · ${asset.width}×${asset.height}` : ''}
                      </p>
                      <p className="text-[9px] text-callisto-muted/80 font-mono truncate">
                        {formatBytes(asset.file_size_bytes)} · {projectFps} FPS
                        {channelsLabel ? ` · ${channelsLabel}` : ''}
                        {asset.sample_rate ? ` · ${Math.round(asset.sample_rate / 1000)}kHz` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Status & Proxy Badges */}
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {asset.is_missing ? (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        Missing
                      </span>
                    ) : (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 flex items-center gap-1">
                        <CheckCircle className="w-2.5 h-2.5" />
                        Online
                      </span>
                    )}

                    {asset.proxy_status === 'Ready' && (
                      <span
                        className="text-[9px] px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-mono"
                        title={`Proxy cached at ${asset.proxy_path}`}
                      >
                        PROXY
                      </span>
                    )}
                  </div>
                </div>

                {/* Probed Audio Waveform Preview Bar */}
                {asset.waveform_peaks && asset.waveform_peaks.length > 0 && (
                  <div
                    className="mt-2 h-5 bg-callisto-bg/80 rounded px-1.5 py-0.5 flex items-end space-x-0.5 overflow-hidden border border-callisto-border/50"
                    data-testid={`asset-waveform-${asset.id}`}
                  >
                    {asset.waveform_peaks.slice(0, 36).map((peak, idx) => (
                      <span
                        key={idx}
                        style={{ height: `${Math.max(15, Math.round(peak * 100))}%` }}
                        className="flex-1 bg-emerald-400/75 rounded-t"
                      />
                    ))}
                  </div>
                )}

                {/* Asset Actions Bar */}
                <div
                  className="mt-2 pt-2 border-t border-callisto-border/60 flex items-center justify-between gap-1 flex-wrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center space-x-1">
                    <button
                      type="button"
                      onClick={() => handleInsertToTimeline(asset)}
                      disabled={asset.is_missing}
                      className="px-2 py-1 rounded bg-callisto-accent/20 hover:bg-callisto-accent text-callisto-accent hover:text-white font-medium flex items-center gap-1 transition-colors disabled:opacity-40"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Timeline</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPreviewAssetId(isPreviewing ? null : asset.id)}
                      className={`px-2 py-1 rounded flex items-center gap-1 transition-colors ${
                        isPreviewing
                          ? 'bg-violet-500 text-white'
                          : 'bg-callisto-elevated hover:bg-callisto-border text-callisto-muted hover:text-white'
                      }`}
                      title="Preview source asset in Monitor"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Preview</span>
                    </button>

                    {asset.media_kind !== 'Audio' &&
                      asset.proxy_status !== 'Ready' &&
                      !asset.is_missing && (
                        <button
                          type="button"
                          onClick={() => generateProxyForAsset(asset.id, proxyQualityPreset)}
                          className="px-2 py-1 rounded bg-callisto-elevated hover:bg-callisto-border text-cyan-300 flex items-center gap-1"
                          title={`Generate ${proxyQualityPreset} resolution proxy file in cache`}
                        >
                          <Cpu className="w-3 h-3" />
                          <span>Proxy</span>
                        </button>
                      )}

                    <button
                      type="button"
                      aria-label={`Rename ${asset.name}`}
                      onClick={() => {
                        setRenamingAssetId(asset.id);
                        setRenameValue(asset.name);
                      }}
                      className="p-1 rounded bg-callisto-elevated hover:bg-callisto-border text-callisto-muted hover:text-white"
                      title="Rename display label"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>

                    <button
                      type="button"
                      aria-label={`Remove ${asset.name}`}
                      onClick={() => removeMediaAssetsFromLibrary([asset.id])}
                      className="p-1 rounded bg-callisto-elevated hover:bg-rose-500/30 text-callisto-muted hover:text-rose-300"
                      title="Remove from library (does not delete file on disk)"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex items-center space-x-1.5">
                    <select
                      aria-label={`Folder for ${asset.name}`}
                      value={asset.folder}
                      onChange={(e) => moveAssetToFolder(asset.id, e.target.value)}
                      className="bg-callisto-bg border border-callisto-border rounded px-1 py-0.5 text-[10px] text-callisto-muted"
                    >
                      {folderBins
                        .filter((b) => b !== 'ALL')
                        .map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                    </select>

                    {!asset.is_missing ? (
                      <button
                        type="button"
                        onClick={() => simulateAssetMissing(asset.id)}
                        className="text-[10px] text-callisto-muted hover:text-amber-300"
                        title="Simulate file offline to test missing-media relinking"
                      >
                        Mark Offline
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setRelinkTargetId(asset.id);
                          setRelinkNewPath(asset.absolute_path);
                        }}
                        className="px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 flex items-center gap-1"
                      >
                        <Link2 className="w-3 h-3" />
                        <span>Relink Media...</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Relink Prompt */}
                {relinkTargetId === asset.id && (
                  <div
                    className="mt-2 p-2 rounded bg-callisto-bg border border-amber-500/40 space-y-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <p className="text-[10px] text-amber-300 font-medium">
                      Locate new path for '{asset.name}':
                    </p>
                    <input
                      type="text"
                      value={relinkNewPath}
                      onChange={(e) => setRelinkNewPath(e.target.value)}
                      className="w-full bg-callisto-surface border border-callisto-border rounded px-2 py-1 text-callisto-text font-mono text-[11px]"
                    />
                    <div className="flex justify-end space-x-1.5">
                      <button
                        type="button"
                        onClick={() => setRelinkTargetId(null)}
                        className="px-2 py-0.5 rounded bg-callisto-elevated text-callisto-muted"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await relinkAsset(asset.id, relinkNewPath);
                          setRelinkTargetId(null);
                        }}
                        className="px-2 py-0.5 rounded bg-amber-500 text-black font-semibold"
                      >
                        Confirm Relink
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
