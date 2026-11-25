import React, { useState } from 'react';
import {
  FolderPlus,
  FolderOpen,
  Clock,
  ShieldCheck,
  Edit3,
  X,
  Check,
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';

const RESOLUTION_PRESETS = [
  { label: '1080p Full HD (1920×1080 · 16:9)', width: 1920, height: 1080, aspectNum: 16, aspectDen: 9 },
  { label: '4K UHD (3840×2160 · 16:9)', width: 3840, height: 2160, aspectNum: 16, aspectDen: 9 },
  { label: '1440p QHD (2560×1440 · 16:9)', width: 2560, height: 1440, aspectNum: 16, aspectDen: 9 },
  { label: '720p HD (1280×720 · 16:9)', width: 1280, height: 720, aspectNum: 16, aspectDen: 9 },
  { label: 'Vertical Social HD (1080×1920 · 9:16)', width: 1080, height: 1920, aspectNum: 9, aspectDen: 16 },
  { label: 'Square Post (1080×1080 · 1:1)', width: 1080, height: 1080, aspectNum: 1, aspectDen: 1 },
];

const FPS_PRESETS = [
  { label: '23.976 FPS (24000/1001 NTSC Film)', num: 24000, den: 1001 },
  { label: '24 FPS (True Cinema)', num: 24, den: 1 },
  { label: '25 FPS (PAL Broadcast)', num: 25, den: 1 },
  { label: '29.97 FPS (30000/1001 NTSC Broadcast)', num: 30000, den: 1001 },
  { label: '30 FPS (Digital Progressive)', num: 30, den: 1 },
  { label: '50 FPS (PAL High Frame Rate)', num: 50, den: 1 },
  { label: '60 FPS (High Frame Rate 60p)', num: 60, den: 1 },
];

export const ProjectManagerModal: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const recentProjects = useProjectStore((s) => s.recentProjects);
  const backupSnapshots = useProjectStore((s) => s.backupSnapshots);
  const recoverableProject = useProjectStore((s) => s.recoverableProject);
  const createNewProject = useProjectStore((s) => s.createNewProject);
  const openProjectFromFile = useProjectStore((s) => s.openProjectFromFile);
  const saveCurrentProject = useProjectStore((s) => s.saveCurrentProject);
  const createSnapshot = useProjectStore((s) => s.createSnapshot);
  const renameActiveProject = useProjectStore((s) => s.renameActiveProject);
  const updateActiveProjectSettings = useProjectStore((s) => s.updateActiveProjectSettings);
  const restoreRecoveredProject = useProjectStore((s) => s.restoreRecoveredProject);
  const dismissRecoveredProject = useProjectStore((s) => s.dismissRecoveredProject);

  const projectModalOpen = useWorkspaceStore((s) => s.projectModalOpen);
  const setProjectModalOpen = useWorkspaceStore((s) => s.setProjectModalOpen);

  const [newProjectName, setNewProjectName] = useState('Callisto Documentary Cut');
  const [selectedResIndex, setSelectedResIndex] = useState(0);
  const [selectedFpsIndex, setSelectedFpsIndex] = useState(4);
  const [customSavePath, setCustomSavePath] = useState('');
  const [openFilePath, setOpenFilePath] = useState('');
  const [saveAsPath, setSaveAsPath] = useState(project.metadata.file_path || '');
  const [renameInput, setRenameInput] = useState(project.metadata.name);
  const [activeResIndex, setActiveResIndex] = useState(0);
  const [activeFpsIndex, setActiveFpsIndex] = useState(4);

  if (!projectModalOpen) return null;

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = RESOLUTION_PRESETS[selectedResIndex];
    const fps = FPS_PRESETS[selectedFpsIndex];
    await createNewProject({
      name: newProjectName,
      width: res.width,
      height: res.height,
      fps_num: fps.num,
      fps_den: fps.den,
      aspect_num: res.aspectNum,
      aspect_den: res.aspectDen,
      save_path: customSavePath.trim() ? customSavePath.trim() : null,
    });
    setProjectModalOpen(false);
  };

  const handleOpenByPath = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openFilePath.trim()) return;
    await openProjectFromFile(openFilePath.trim());
    setProjectModalOpen(false);
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center z-50 p-4 text-xs"
      role="dialog"
      aria-label="Project Manager"
    >
      <div className="bg-callisto-panel border border-callisto-border rounded-lg shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Modal Header */}
        <div className="px-5 py-3.5 bg-callisto-surface border-b border-callisto-border flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white tracking-wide">
              Callisto Project Manager (.cvsproj)
            </h2>
            <p className="text-[11px] text-callisto-muted">
              Create, open, rename, save-as, or snapshot non-destructive video projects
            </p>
          </div>
          <button
            type="button"
            onClick={() => setProjectModalOpen(false)}
            className="p-1.5 rounded hover:bg-callisto-elevated text-callisto-muted hover:text-white"
            aria-label="Close Project Manager"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Grid */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Crash Recovery Alert Banner */}
          {recoverableProject && (
            <div className="p-3.5 rounded-md bg-amber-500/15 border border-amber-500/50 flex items-center justify-between">
              <div>
                <p className="font-bold text-amber-300">
                  Crash Recovery Checkpoint Detected: '{recoverableProject.metadata.name}'
                </p>
                <p className="text-[11px] text-amber-200/80">
                  An unsaved autosave journal from a previous session is available to restore.
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => dismissRecoveredProject()}
                  className="px-3 py-1 rounded bg-callisto-elevated text-callisto-muted hover:text-white"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    restoreRecoveredProject();
                    setProjectModalOpen(false);
                  }}
                  className="px-3 py-1 rounded bg-amber-400 text-black font-semibold"
                >
                  Restore Unsaved Project
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Left Column: Create New Project */}
          <div className="space-y-4">
            <div className="flex items-center space-x-2 text-callisto-accent font-semibold">
              <FolderPlus className="w-4 h-4" />
              <span>Create New Project</span>
            </div>

            <form onSubmit={handleCreateProject} className="space-y-3 bg-callisto-surface p-4 rounded-md border border-callisto-border">
              <label className="block space-y-1">
                <span className="text-callisto-muted">Project Name</span>
                <input
                  type="text"
                  required
                  aria-label="New Project Name"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-3 py-1.5 text-white focus:outline-none focus:border-callisto-accent"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-callisto-muted">Resolution & Aspect Ratio</span>
                <select
                  aria-label="Resolution Preset"
                  value={selectedResIndex}
                  onChange={(e) => setSelectedResIndex(Number(e.target.value))}
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-3 py-1.5 text-white"
                >
                  {RESOLUTION_PRESETS.map((p, idx) => (
                    <option key={p.label} value={idx}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-callisto-muted">Rational Frame Rate</span>
                <select
                  aria-label="Frame Rate Preset"
                  value={selectedFpsIndex}
                  onChange={(e) => setSelectedFpsIndex(Number(e.target.value))}
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-3 py-1.5 text-white"
                >
                  {FPS_PRESETS.map((p, idx) => (
                    <option key={p.label} value={idx}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-callisto-muted">
                  Custom Project File Path (.cvsproj) — Optional
                </span>
                <input
                  type="text"
                  value={customSavePath}
                  onChange={(e) => setCustomSavePath(e.target.value)}
                  placeholder="Default: AppData/projects/<name>.cvsproj"
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-3 py-1.5 text-white font-mono text-[11px]"
                />
              </label>

              <button
                type="submit"
                className="w-full py-2 rounded bg-callisto-accent hover:bg-blue-500 text-white font-semibold shadow transition-colors"
              >
                Create & Initialize Project
              </button>
            </form>

            {/* Active Project Management Actions (Rename, Save As, Backup Snapshot) */}
            <div className="bg-callisto-surface p-4 rounded-md border border-callisto-border space-y-3">
              <div className="flex items-center space-x-2 text-violet-400 font-semibold">
                <Edit3 className="w-4 h-4" />
                <span>Active Project Actions ({project.metadata.name})</span>
              </div>

              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  aria-label="Rename Active Project"
                  value={renameInput}
                  onChange={(e) => setRenameInput(e.target.value)}
                  className="flex-1 bg-callisto-bg border border-callisto-border rounded px-2.5 py-1 text-white"
                />
                <button
                  type="button"
                  onClick={() => renameActiveProject(renameInput)}
                  className="px-3 py-1 rounded bg-callisto-elevated hover:bg-callisto-border text-white flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Rename</span>
                </button>
              </div>

              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  aria-label="Save As Path"
                  value={saveAsPath}
                  onChange={(e) => setSaveAsPath(e.target.value)}
                  placeholder="Save As .cvsproj path..."
                  className="flex-1 bg-callisto-bg border border-callisto-border rounded px-2.5 py-1 text-white font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => saveCurrentProject(saveAsPath.trim() || undefined)}
                  className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                >
                  Save As
                </button>
              </div>

              <button
                type="button"
                onClick={() => createSnapshot()}
                className="w-full py-1.5 rounded bg-callisto-elevated hover:bg-callisto-border text-violet-300 flex items-center justify-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Create Timestamped Recovery Snapshot</span>
              </button>

              {/* Live Active Project Resolution / FPS / Aspect Ratio Reconfiguration */}
              <div className="pt-2 border-t border-callisto-border space-y-2">
                <span className="text-[11px] font-semibold text-callisto-muted">
                  Modify Active Project Resolution & Frame Rate
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Modify Active Project Resolution"
                    value={activeResIndex}
                    onChange={(e) => setActiveResIndex(Number(e.target.value))}
                    className="bg-callisto-bg border border-callisto-border rounded px-2 py-1 text-white text-[11px]"
                  >
                    {RESOLUTION_PRESETS.map((p, idx) => (
                      <option key={p.label} value={idx}>
                        {p.width}×{p.height} ({p.aspectNum}:{p.aspectDen})
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Modify Active Project FPS"
                    value={activeFpsIndex}
                    onChange={(e) => setActiveFpsIndex(Number(e.target.value))}
                    className="bg-callisto-bg border border-callisto-border rounded px-2 py-1 text-white text-[11px]"
                  >
                    {FPS_PRESETS.map((p, idx) => (
                      <option key={p.label} value={idx}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const res = RESOLUTION_PRESETS[activeResIndex];
                    const fps = FPS_PRESETS[activeFpsIndex];
                    updateActiveProjectSettings({
                      width: res.width,
                      height: res.height,
                      fps_num: fps.num,
                      fps_den: fps.den,
                      aspect_num: res.aspectNum,
                      aspect_den: res.aspectDen,
                      autosave_interval_secs: project.settings.autosave_interval_secs,
                    });
                  }}
                  className="w-full py-1.5 rounded bg-callisto-accent/20 hover:bg-callisto-accent text-callisto-accent hover:text-white font-semibold transition-colors"
                >
                  Apply Active Project Settings
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Open Project & Recent Projects from SQLite */}
          <div className="space-y-4">
            <div className="flex items-center space-x-2 text-emerald-400 font-semibold">
              <FolderOpen className="w-4 h-4" />
              <span>Open Existing Project (.cvsproj)</span>
            </div>

            <form
              onSubmit={handleOpenByPath}
              className="bg-callisto-surface p-3.5 rounded-md border border-callisto-border flex space-x-2"
            >
              <input
                type="text"
                value={openFilePath}
                onChange={(e) => setOpenFilePath(e.target.value)}
                placeholder="Enter path to .cvsproj file..."
                className="flex-1 bg-callisto-bg border border-callisto-border rounded px-3 py-1.5 text-white font-mono text-[11px]"
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
              >
                Open
              </button>
            </form>

            {/* Recent Projects List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-callisto-muted">
                <span className="flex items-center gap-1.5 font-semibold text-callisto-text">
                  <Clock className="w-3.5 h-3.5 text-callisto-accent" />
                  Recent Projects (SQLite Index)
                </span>
                <span className="text-[11px]">{recentProjects.length} saved</span>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {recentProjects.length === 0 ? (
                  <div className="p-6 rounded border border-dashed border-callisto-border text-center text-callisto-muted">
                    No recent projects indexed yet. Save or create a project to populate SQLite history.
                  </div>
                ) : (
                  recentProjects.map((rec) => (
                    <div
                      key={rec.id}
                      className="p-3 rounded bg-callisto-surface border border-callisto-border hover:border-callisto-accent/50 flex items-center justify-between transition-colors"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="font-semibold text-white truncate">{rec.name}</p>
                        <p className="text-[10px] font-mono text-callisto-muted truncate">
                          {rec.file_path}
                        </p>
                        <p className="text-[10px] text-callisto-muted mt-0.5">
                          {rec.width}×{rec.height} · {rec.fps_num}/{rec.fps_den} FPS ·{' '}
                          {rec.backup_count} backups
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await openProjectFromFile(rec.file_path);
                          setProjectModalOpen(false);
                        }}
                        className="px-3 py-1 rounded bg-callisto-accent/20 hover:bg-callisto-accent text-callisto-accent hover:text-white font-medium shrink-0"
                      >
                        Load
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Backup Snapshots Recovery List */}
            {backupSnapshots.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-callisto-border">
                <span className="flex items-center gap-1.5 font-semibold text-violet-300">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Recovery Backup Snapshots ({backupSnapshots.length})
                </span>
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {backupSnapshots.map((snap) => (
                    <div
                      key={snap.snapshot_path}
                      className="p-2 rounded bg-callisto-surface border border-callisto-border flex items-center justify-between"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="font-medium text-white truncate">{snap.project_name}</p>
                        <p className="text-[10px] font-mono text-callisto-muted truncate">
                          {snap.snapshot_path}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await openProjectFromFile(snap.snapshot_path);
                          setProjectModalOpen(false);
                        }}
                        className="px-2.5 py-1 rounded bg-violet-500/20 hover:bg-violet-500 text-violet-300 hover:text-white font-medium shrink-0"
                      >
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
};
