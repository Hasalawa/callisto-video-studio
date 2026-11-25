import React, { useRef, useState } from 'react';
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
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { MediaAsset } from '../../types/callisto';

const FOLDER_BINS = ['ALL', 'Video', 'Audio', 'Images', 'B-Roll', 'VFX'];

export const MediaLibraryPanel: React.FC = () => {
  const [importPathInput, setImportPathInput] = useState('');
  const [relinkTargetId, setRelinkTargetId] = useState<string | null>(null);
  const [relinkNewPath, setRelinkNewPath] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const project = useProjectStore((s) => s.project);
  const previewAssetId = useProjectStore((s) => s.previewAssetId);
  const activeMediaFolder = useProjectStore((s) => s.activeMediaFolder);
  const backgroundTasksCount = useProjectStore((s) => s.backgroundTasksCount);
  const importMediaFile = useProjectStore((s) => s.importMediaFile);
  const loadVerifiedSampleMedia = useProjectStore((s) => s.loadVerifiedSampleMedia);
  const generateProxyForAsset = useProjectStore((s) => s.generateProxyForAsset);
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

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = importPathInput.trim();
    if (!trimmed) return;
    await importMediaFile(trimmed);
    setImportPathInput('');
  };

  const handleNativeFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    for (let i = 0; i < files.length; i++) {
      const f = files[i] as File & { path?: string };
      await importMediaFile(f.path || f.name);
    }
    e.target.value = '';
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = e.dataTransfer.files;
    for (let i = 0; i < files.length; i++) {
      const f = files[i] as File & { path?: string };
      await importMediaFile(f.path || f.name);
    }
  };

  const handleInsertToTimeline = (asset: MediaAsset) => {
    const seq = project.sequences[0];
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

  const filteredAssets = project.media_assets.filter((asset) => {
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
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-callisto-accent/20 text-callisto-accent flex items-center gap-1">
              <Loader2 className="w-3 h-3 animate-spin" />
              {backgroundTasksCount} Worker(s)
            </span>
          )}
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
            placeholder="Import file path (MP4, MOV, WAV, PNG...)"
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

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="py-1 px-2 rounded bg-callisto-elevated hover:bg-callisto-border text-callisto-text flex items-center justify-center gap-1 transition-colors text-[11px]"
          >
            <Folder className="w-3 h-3 text-callisto-accent" />
            <span>Browse Files...</span>
          </button>

          <button
            type="button"
            onClick={() => loadVerifiedSampleMedia()}
            className="py-1 px-2 rounded bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/40 text-violet-300 flex items-center justify-center gap-1 transition-colors text-[11px]"
            title="Generate real ISO-BMFF MP4 and 48kHz PCM WAV files on disk and probe them"
          >
            <Sparkles className="w-3 h-3" />
            <span>Generate Real Samples</span>
          </button>
        </div>
      </form>

      {/* Media Kind Tabs, Folder Bins & Search */}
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

        {/* Folder Bins Filter */}
        <div className="flex items-center space-x-1 overflow-x-auto pb-0.5">
          {FOLDER_BINS.map((bin) => (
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
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-callisto-muted absolute left-2.5 top-2" />
          <input
            type="text"
            value={mediaSearchQuery}
            onChange={(e) => setMediaSearchQuery(e.target.value)}
            placeholder="Search by name, extension, or codec..."
            aria-label="Search Media Assets"
            className="w-full bg-callisto-bg border border-callisto-border rounded pl-8 pr-2.5 py-1 text-callisto-text placeholder:text-callisto-muted/60 focus:outline-none focus:border-callisto-accent"
          />
        </div>
      </div>

      {/* Asset List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {filteredAssets.length === 0 ? (
          <div className="h-48 border border-dashed border-callisto-border rounded-lg flex flex-col items-center justify-center text-center p-4 text-callisto-muted">
            <Video className="w-7 h-7 mb-2 text-callisto-accent/60" />
            <p className="font-medium text-callisto-text mb-1">Drop Media Files Here</p>
            <p className="text-[11px]">
              Supports MP4, MOV, MKV, WebM, AVI, MP3, WAV, AAC, FLAC, OGG, PNG, JPG, WebP, and BMP with real container probing & proxy caching.
            </p>
          </div>
        ) : (
          filteredAssets.map((asset) => {
            const isPreviewing = previewAssetId === asset.id;
            return (
              <div
                key={asset.id}
                draggable={!asset.is_missing}
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/x-callisto-asset-id', asset.id);
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                className={`p-2.5 rounded-md border transition-colors ${
                  asset.is_missing
                    ? 'bg-rose-950/20 border-rose-500/40'
                    : isPreviewing
                      ? 'bg-callisto-elevated border-callisto-accent'
                      : 'bg-callisto-surface border-callisto-border hover:border-callisto-accent/50 cursor-grab active:cursor-grabbing'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center space-x-2 min-w-0">
                    <div
                      className={`w-9 h-9 rounded flex items-center justify-center shrink-0 border border-white/10 ${
                        asset.media_kind === 'Video'
                          ? 'bg-gradient-to-br from-blue-600/30 to-indigo-900/40 text-blue-400'
                          : asset.media_kind === 'Audio'
                            ? 'bg-gradient-to-br from-emerald-600/30 to-teal-900/40 text-emerald-400'
                            : 'bg-gradient-to-br from-violet-600/30 to-purple-900/40 text-violet-400'
                      }`}
                    >
                      {asset.media_kind === 'Video' && <Video className="w-4 h-4" />}
                      {asset.media_kind === 'Audio' && <Music className="w-4 h-4" />}
                      {asset.media_kind === 'Image' && <ImageIcon className="w-4 h-4" />}
                    </div>

                    <div className="min-w-0">
                      <p className="font-medium text-callisto-text truncate" title={asset.name}>
                        {asset.name}
                      </p>
                      <p className="text-[10px] text-callisto-muted font-mono">
                        {asset.extension.toUpperCase()}
                        {asset.codec_name ? ` (${asset.codec_name})` : ''} · {asset.duration_frames}f
                        {asset.width ? ` · ${asset.width}×${asset.height}` : ''}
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
                <div className="mt-2 pt-2 border-t border-callisto-border/60 flex items-center justify-between gap-1">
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
                      onClick={() =>
                        setPreviewAssetId(isPreviewing ? null : asset.id)
                      }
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

                    {asset.media_kind !== 'Audio' && asset.proxy_status !== 'Ready' && !asset.is_missing && (
                      <button
                        type="button"
                        onClick={() => generateProxyForAsset(asset.id)}
                        className="px-2 py-1 rounded bg-callisto-elevated hover:bg-callisto-border text-cyan-300 flex items-center gap-1"
                        title="Generate quarter-resolution proxy file in cache"
                      >
                        <Cpu className="w-3 h-3" />
                        <span>Proxy</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center space-x-1.5">
                    <select
                      aria-label={`Folder for ${asset.name}`}
                      value={asset.folder}
                      onChange={(e) => moveAssetToFolder(asset.id, e.target.value)}
                      className="bg-callisto-bg border border-callisto-border rounded px-1 py-0.5 text-[10px] text-callisto-muted"
                    >
                      {FOLDER_BINS.filter((b) => b !== 'ALL').map((b) => (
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
                  <div className="mt-2 p-2 rounded bg-callisto-bg border border-amber-500/40 space-y-1.5">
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
