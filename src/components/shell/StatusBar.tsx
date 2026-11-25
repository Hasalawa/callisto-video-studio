import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Cpu,
  Database,
  Clock,
  X,
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useNotificationStore } from '../../store/useNotificationStore';

export const StatusBar: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const systemCapabilities = useProjectStore((s) => s.systemCapabilities);
  const lastAutosaveTime = useProjectStore((s) => s.lastAutosaveTime);
  const notifications = useNotificationStore((s) => s.notifications);
  const dismissNotification = useNotificationStore((s) => s.dismissNotification);

  const missingCount = project.media_assets.filter((a) => a.is_missing).length;
  const totalClips = project.sequences[0]?.tracks.reduce(
    (acc, t) => acc + t.clips.length,
    0
  ) ?? 0;

  const latestNotif = notifications[0] ?? null;

  return (
    <footer className="h-7 bg-callisto-bg border-t border-callisto-border px-3 flex items-center justify-between text-[11px] text-callisto-muted select-none">
      {/* Left engine status */}
      <div className="flex items-center space-x-4">
        <span className="flex items-center gap-1.5 text-emerald-400">
          <CheckCircle2 className="w-3 h-3" />
          <span>Non-Destructive Engine Ready</span>
        </span>

        <span className="flex items-center gap-1.5">
          <Database className="w-3 h-3 text-callisto-accent" />
          <span>SQLite WAL Active</span>
        </span>

        <span className="flex items-center gap-1.5">
          <Cpu className="w-3 h-3 text-violet-400" />
          <span>
            {systemCapabilities
              ? `${systemCapabilities.os_platform}/${systemCapabilities.os_arch} (${systemCapabilities.cpu_Threads} threads)`
              : 'Windows x64 Engine'}
          </span>
        </span>

        {missingCount > 0 && (
          <span className="flex items-center gap-1 text-amber-400 font-medium">
            <AlertTriangle className="w-3 h-3" />
            <span>{missingCount} Missing Media Asset(s)</span>
          </span>
        )}
      </div>

      {/* Center live notification toast */}
      {latestNotif && (
        <div className="flex items-center space-x-2 bg-callisto-elevated border border-callisto-border px-2.5 py-0.5 rounded text-callisto-text">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              latestNotif.kind === 'error'
                ? 'bg-rose-500'
                : latestNotif.kind === 'warning'
                  ? 'bg-amber-400'
                  : latestNotif.kind === 'success'
                    ? 'bg-emerald-400'
                    : 'bg-callisto-accent'
            }`}
          />
          <span className="font-medium">{latestNotif.title}:</span>
          <span className="text-callisto-muted truncate max-w-xs">{latestNotif.message}</span>
          <button
            type="button"
            onClick={() => dismissNotification(latestNotif.id)}
            className="text-callisto-muted hover:text-white"
            aria-label="Dismiss Notification"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Right stats */}
      <div className="flex items-center space-x-4 font-mono">
        <span>
          Tracks: {project.sequences[0]?.tracks.length ?? 0} | Clips: {totalClips}
        </span>
        <span className="flex items-center gap-1">
          <Clock className="w-3 h-3 text-callisto-accent" />
          <span>
            {lastAutosaveTime ? `Saved ${lastAutosaveTime}` : 'Autosave Armed (60s)'}
          </span>
        </span>
        <span>v{project.app_version}</span>
      </div>
    </footer>
  );
};
