import React, { useEffect, useState } from 'react';
import { Download, CheckCircle2, X } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { CallistoIPC } from '../../services/ipc';
import { ExportJobRecord } from '../../types/callisto';
import { useNotificationStore } from '../../store/useNotificationStore';

export const ExportModal: React.FC = () => {
  const exportModalOpen = useWorkspaceStore((s) => s.exportModalOpen);
  const setExportModalOpen = useWorkspaceStore((s) => s.setExportModalOpen);
  const project = useProjectStore((s) => s.project);

  const [format, setFormat] = useState<'MP4' | 'MOV'>('MP4');
  const [codec, setCodec] = useState<'H.264' | 'H.265'>('H.264');
  const [resolution, setResolution] = useState('1920x1080');
  const [fps, setFps] = useState(30);
  const [bitrateKbps, setBitrateKbps] = useState(18000);
  const [outputPath, setOutputPath] = useState(
    `D:/CallistoExports/${project.metadata.name.replace(/\s+/g, '_')}.mp4`
  );
  const [jobs, setJobs] = useState<ExportJobRecord[]>([]);

  useEffect(() => {
    if (exportModalOpen) {
      CallistoIPC.listExportJobs(project.metadata.id).then(setJobs).catch(() => {});
    }
  }, [exportModalOpen, project.metadata.id]);

  if (!exportModalOpen) return null;

  const handleQueueExport = async (e: React.FormEvent) => {
    e.preventDefault();
    const [w, h] = resolution.split('x').map(Number);
    const job = await CallistoIPC.enqueueExportJob({
      project_id: project.metadata.id,
      output_path: outputPath,
      format,
      codec,
      width: w || 1920,
      height: h || 1080,
      fps_num: fps,
      fps_den: 1,
      bitrate_kbps: bitrateKbps,
    });
    setJobs([job, ...jobs]);
    useNotificationStore
      .getState()
      .pushNotification('success', 'Export Job Queued', `Queued ${outputPath} (${codec} ${resolution})`);
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center z-50 p-4 text-xs"
      role="dialog"
      aria-label="Export Manager"
    >
      <div className="bg-callisto-panel border border-callisto-border rounded-lg shadow-2xl w-full max-w-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-callisto-surface border-b border-callisto-border flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Download className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-bold text-white">Callisto Export Manager & Render Queue</h2>
          </div>
          <button
            type="button"
            onClick={() => setExportModalOpen(false)}
            className="p-1.5 rounded hover:bg-callisto-elevated text-callisto-muted hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          <form onSubmit={handleQueueExport} className="space-y-3 bg-callisto-surface p-4 rounded border border-callisto-border">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-callisto-muted">Container Format</span>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as 'MP4' | 'MOV')}
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-3 py-1.5 text-white"
                >
                  <option value="MP4">MP4 (MPEG-4 Part 14)</option>
                  <option value="MOV">MOV (QuickTime Container)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-callisto-muted">Video Codec</span>
                <select
                  value={codec}
                  onChange={(e) => setCodec(e.target.value as 'H.264' | 'H.265')}
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-3 py-1.5 text-white"
                >
                  <option value="H.264">H.264 / AVC</option>
                  <option value="H.265">H.265 / HEVC</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-callisto-muted">Output Resolution</span>
                <select
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-3 py-1.5 text-white"
                >
                  <option value="854x480">480p SD (854×480)</option>
                  <option value="1280x720">720p HD (1280×720)</option>
                  <option value="1920x1080">1080p Full HD (1920×1080)</option>
                  <option value="2560x1440">1440p QHD (2560×1440)</option>
                  <option value="3840x2160">4K UHD (3840×2160)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-callisto-muted">Target Frame Rate</span>
                <select
                  value={fps}
                  onChange={(e) => setFps(Number(e.target.value))}
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-3 py-1.5 text-white"
                >
                  <option value={24}>24 FPS</option>
                  <option value={25}>25 FPS</option>
                  <option value={30}>30 FPS</option>
                  <option value={50}>50 FPS</option>
                  <option value={60}>60 FPS</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-callisto-muted">Target Bitrate (kbps)</span>
                <input
                  type="number"
                  min={2000}
                  max={120000}
                  value={bitrateKbps}
                  onChange={(e) => setBitrateKbps(Number(e.target.value))}
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-3 py-1.5 text-white font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="text-callisto-muted">Destination File Path</span>
                <input
                  type="text"
                  value={outputPath}
                  onChange={(e) => setOutputPath(e.target.value)}
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-3 py-1.5 text-white font-mono"
                />
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-2 rounded bg-gradient-to-r from-callisto-accent to-callisto-violet text-white font-semibold shadow"
            >
              Add to SQLite Export Queue
            </button>
          </form>

          {/* Export Queue History */}
          <div className="space-y-2">
            <span className="font-semibold text-callisto-text">
              Export Queue History ({jobs.length})
            </span>
            {jobs.length === 0 ? (
              <p className="text-callisto-muted">No export jobs recorded for this project yet.</p>
            ) : (
              jobs.map((job) => (
                <div
                  key={job.id}
                  className="p-2.5 rounded bg-callisto-surface border border-callisto-border flex items-center justify-between"
                >
                  <div>
                    <p className="font-mono text-white">{job.output_path}</p>
                    <p className="text-[10px] text-callisto-muted">
                      {job.format} · {job.codec} · {job.width}×{job.height} @ {job.fps_num} FPS ·{' '}
                      {job.bitrate_kbps} kbps
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    {job.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
