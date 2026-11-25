import React, { useEffect, useState } from 'react';
import { Sliders, Cpu, HardDrive, X, Check } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { UserPreferences } from '../../types/callisto';

export const SettingsModal: React.FC = () => {
  const settingsModalOpen = useWorkspaceStore((s) => s.settingsModalOpen);
  const setSettingsModalOpen = useWorkspaceStore((s) => s.setSettingsModalOpen);

  const preferences = useProjectStore((s) => s.preferences);
  const systemCapabilities = useProjectStore((s) => s.systemCapabilities);
  const cacheStats = useProjectStore((s) => s.cacheStats);
  const updatePreferences = useProjectStore((s) => s.updatePreferences);
  const purgeApplicationCache = useProjectStore((s) => s.purgeApplicationCache);

  const [formState, setFormState] = useState<UserPreferences>({
    theme: 'callisto-dark',
    autosave_enabled: true,
    autosave_interval_secs: 60,
    default_resolution_width: 1920,
    default_resolution_height: 1080,
    default_fps_num: 30,
    default_fps_den: 1,
    max_cache_size_mb: 8192,
    hardware_acceleration_preferred: true,
    default_playback_quality: 'Full',
    snap_enabled_by_default: true,
  });

  useEffect(() => {
    if (preferences) {
      setFormState(preferences);
    }
  }, [preferences]);

  if (!settingsModalOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updatePreferences(formState);
    setSettingsModalOpen(false);
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center z-50 p-4 text-xs"
      role="dialog"
      aria-label="Settings and Diagnostics"
    >
      <div className="bg-callisto-panel border border-callisto-border rounded-lg shadow-2xl w-full max-w-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-callisto-surface border-b border-callisto-border flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Sliders className="w-4 h-4 text-callisto-accent" />
            <h2 className="text-sm font-bold text-white">
              Preferences, Cache & Hardware Diagnostics
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setSettingsModalOpen(false)}
            className="p-1.5 rounded hover:bg-callisto-elevated text-callisto-muted hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* System Capabilities Probe Card */}
          <div className="p-3.5 rounded bg-callisto-surface border border-callisto-border space-y-2">
            <div className="flex items-center space-x-2 text-violet-400 font-semibold">
              <Cpu className="w-4 h-4" />
              <span>Detected Workstation Capabilities</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
              <div>
                <span className="text-callisto-muted">OS / Arch: </span>
                <span className="text-white">
                  {systemCapabilities?.os_platform} ({systemCapabilities?.os_arch})
                </span>
              </div>
              <div>
                <span className="text-callisto-muted">Logical CPU Cores: </span>
                <span className="text-white">{systemCapabilities?.cpu_Threads ?? 8}</span>
              </div>
              <div className="col-span-2">
                <span className="text-callisto-muted">Pipeline Status: </span>
                <span className="text-emerald-400">
                  {systemCapabilities?.hardware_acceleration_status}
                </span>
              </div>
              <div className="col-span-2 truncate">
                <span className="text-callisto-muted">SQLite DB Path: </span>
                <span className="text-callisto-text">
                  {systemCapabilities?.database_path}
                </span>
              </div>
            </div>
          </div>

          {/* Preferences Controls */}
          <div className="p-3.5 rounded bg-callisto-surface border border-callisto-border flex items-center justify-between">
            <div>
              <p className="font-semibold text-white">
                Media Cache Registry (Thumbnails & Quarter-Res Proxies)
              </p>
              <p className="text-[11px] font-mono text-callisto-muted">
                {cacheStats
                  ? `${cacheStats.total_entries} files (${cacheStats.thumbnail_count} thumbnails, ${cacheStats.proxy_count} proxies) · ${(cacheStats.total_bytes / 1024).toFixed(1)} KB used`
                  : '0 files cached'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => purgeApplicationCache()}
              className="px-3 py-1.5 rounded bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white font-medium transition-colors"
            >
              Purge Media Cache
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className="space-y-1">
              <span className="text-callisto-muted">Autosave Interval (Seconds)</span>
              <input
                type="number"
                min={15}
                max={600}
                value={formState.autosave_interval_secs}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    autosave_interval_secs: parseInt(e.target.value, 10) || 60,
                  })
                }
                className="w-full bg-callisto-bg border border-callisto-border rounded px-3 py-1.5 text-white font-mono"
              />
            </label>

            <label className="space-y-1">
              <span className="text-callisto-muted flex items-center gap-1">
                <HardDrive className="w-3.5 h-3.5 text-callisto-accent" />
                Max Media Cache Budget (MB)
              </span>
              <input
                type="number"
                min={512}
                max={65536}
                value={formState.max_cache_size_mb}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    max_cache_size_mb: parseInt(e.target.value, 10) || 8192,
                  })
                }
                className="w-full bg-callisto-bg border border-callisto-border rounded px-3 py-1.5 text-white font-mono"
              />
            </label>
          </div>

          <div className="space-y-2">
            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formState.autosave_enabled}
                onChange={(e) =>
                  setFormState({ ...formState, autosave_enabled: e.target.checked })
                }
                className="accent-callisto-accent"
              />
              <span className="text-white">
                Enable background project autosave and crash recovery journal
              </span>
            </label>

            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formState.hardware_acceleration_preferred}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    hardware_acceleration_preferred: e.target.checked,
                  })
                }
                className="accent-callisto-accent"
              />
              <span className="text-white">
                Prefer GPU hardware decoding and encoding when supported
              </span>
            </label>
          </div>

          <div className="flex justify-end space-x-2 pt-3 border-t border-callisto-border">
            <button
              type="button"
              onClick={() => setSettingsModalOpen(false)}
              className="px-4 py-1.5 rounded bg-callisto-elevated text-callisto-muted hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded bg-callisto-accent hover:bg-blue-500 text-white font-semibold flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save Preferences</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
