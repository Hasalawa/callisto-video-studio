import React, { useState } from 'react';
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
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { MediaAsset } from '../../types/callisto';

const SAMPLE_PRESET_PATHS = [
  'D:/Media/Studio_Interview_4K.mp4',
  'D:/Media/B_Roll_City_Skyline.mov',
  'D:/Media/Cinematic_Score_Master.wav',
  'D:/Media/Voiceover_Take1.mp3',
  'D:/Media/Callisto_Logo_Watermark.png',
];

export const MediaLibraryPanel: React.FC = () => {
  const [importPathInput, setImportPathInput] = useState('');
  const [relinkTargetId, setRelinkTargetId] = useState<string | null>(null);
  const [relinkNewPath, setRelinkNewPath] = useState('');

  const project = useProjectStore((s) => s.project);
  const importMediaFile = useProjectStore((s) => s.importMediaFile);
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
    const matchesQuery =
      !mediaSearchQuery.trim() ||
      asset.name.toLowerCase().includes(mediaSearchQuery.toLowerCase()) ||
      asset.extension.toLowerCase().includes(mediaSearchQuery.toLowerCase());
    return matchesKind && matchesQuery;
  });

  return (
    <aside className="h-full bg-callisto-panel border-r border-callisto-border flex flex-col text-xs select-none">
      {/* Header */}
      <div className="p-2.5 border-b border-callisto-border flex items-center justify-between bg-callisto-surface">
        <div className="flex items-center space-x-2">
          <Layers className="w-4 h-4 text-callisto-accent" />
          <span className="font-semibold text-callisto-text">Media Library</span>
        </div>
        <span className="text-[11px] px-1.5 py-0.5 rounded bg-callisto-elevated text-callisto-muted font-mono">
          {project.media_assets.length} Assets
        </span>
      </div>

      {/* Import Form */}
      <form onSubmit={handleImportSubmit} className="p-2.5 border-b border-callisto-border space-y-2">
        <div className="flex items-center space-x-1.5">
          <input
            type="text"
            value={importPathInput}
            onChange={(e) => setImportPathInput(e.target.value)}
            placeholder="Import path (e.g. D:/Footage/clip.mp4)"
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

        {/* Quick Import Sample Media Pills */}
        <div className="flex flex-wrap gap-1">
          {SAMPLE_PRESET_PATHS.map((samplePath) => {
            const label = samplePath.split('/').pop()!;
            return (
              <button
                key={samplePath}
                type="button"
                onClick={() => importMediaFile(samplePath)}
                className="text-[10px] px-2 py-0.5 rounded bg-callisto-elevated hover:bg-callisto-border text-callisto-muted hover:text-white transition-colors"
                title={`Import ${samplePath}`}
              >
                + {label}
              </button>
            );
          })}
        </div>
      </form>

      {/* Filter Tabs & Search */}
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
              {tab === 'ALL' ? 'All' : tab}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-callisto-muted absolute left-2.5 top-2" />
          <input
            type="text"
            value={mediaSearchQuery}
            onChange={(e) => setMediaSearchQuery(e.target.value)}
            placeholder="Search project assets..."
            aria-label="Search Media Assets"
            className="w-full bg-callisto-bg border border-callisto-border rounded pl-8 pr-2.5 py-1 text-callisto-text placeholder:text-callisto-muted/60 focus:outline-none focus:border-callisto-accent"
          />
        </div>
      </div>

      {/* Asset List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {filteredAssets.length === 0 ? (
          <div className="h-44 border border-dashed border-callisto-border rounded-lg flex flex-col items-center justify-center text-center p-4 text-callisto-muted">
            <Video className="w-7 h-7 mb-2 text-callisto-accent/60" />
            <p className="font-medium text-callisto-text mb-1">No Media Assets Found</p>
            <p className="text-[11px]">
              Import MP4, MOV, MKV, WebM, AVI, MP3, WAV, AAC, FLAC, OGG, PNG, JPG, WebP, or BMP files above.
            </p>
          </div>
        ) : (
          filteredAssets.map((asset) => (
            <div
              key={asset.id}
              className={`p-2.5 rounded-md border transition-colors ${
                asset.is_missing
                  ? 'bg-rose-950/20 border-rose-500/40'
                  : 'bg-callisto-surface border-callisto-border hover:border-callisto-accent/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center space-x-2 min-w-0">
                  <div
                    className={`w-8 h-8 rounded flex items-center justify-center shrink-0 ${
                      asset.media_kind === 'Video'
                        ? 'bg-blue-500/20 text-blue-400'
                        : asset.media_kind === 'Audio'
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-violet-500/20 text-violet-400'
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
                      {asset.extension.toUpperCase()} · {asset.duration_frames}f
                      {asset.width ? ` · ${asset.width}×${asset.height}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-1 shrink-0">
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
                </div>
              </div>

              {/* Asset Actions */}
              <div className="mt-2 pt-2 border-t border-callisto-border/60 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => handleInsertToTimeline(asset)}
                  disabled={asset.is_missing}
                  className="px-2 py-1 rounded bg-callisto-accent/20 hover:bg-callisto-accent text-callisto-accent hover:text-white font-medium flex items-center gap-1 transition-colors disabled:opacity-40"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add to Timeline</span>
                </button>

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
          ))
        )}
      </div>
    </aside>
  );
};
