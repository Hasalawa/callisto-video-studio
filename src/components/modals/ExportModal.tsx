import React, { useEffect, useState } from 'react';
import {
  Download,
  CheckCircle2,
  X,
  Cpu,
  Terminal,
  Ban,
  ShieldCheck,
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { CallistoIPC } from '../../services/ipc';
import {
  CompiledRenderPlan,
  ExportJobRecord,
  HardwareEncodingCapabilities,
} from '../../types/callisto';
import { useNotificationStore } from '../../store/useNotificationStore';

export const ExportModal: React.FC = () => {
  const exportModalOpen = useWorkspaceStore((s) => s.exportModalOpen);
  const setExportModalOpen = useWorkspaceStore((s) => s.setExportModalOpen);
  const project = useProjectStore((s) => s.project);

  const [format, setFormat] = useState<'MP4' | 'MOV' | 'WAV'>('MP4');
  const [codec, setCodec] = useState<'H.264' | 'H.265' | 'PCM'>('H.264');
  const [resolution, setResolution] = useState('1920x1080');
  const [fps, setFps] = useState(30);
  const [bitrateKbps, setBitrateKbps] = useState(18000);
  const [audioBitrateKbps, setAudioBitrateKbps] = useState(192);
  const [qualityPreset, setQualityPreset] = useState<'High' | 'Balanced' | 'Fast'>('High');
  const [useHardwareEncoding, setUseHardwareEncoding] = useState(true);
  const [overwriteExisting, setOverwriteExisting] = useState(true);
  const [outputPath, setOutputPath] = useState(
    `D:/CallistoExports/${project.metadata.name.replace(/\s+/g, '_')}.mp4`
  );

  const [jobs, setJobs] = useState<ExportJobRecord[]>([]);
  const [hwCaps, setHwCaps] = useState<HardwareEncodingCapabilities | null>(null);
  const [compiledPlan, setCompiledPlan] = useState<CompiledRenderPlan | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (exportModalOpen) {
      Promise.all([
        CallistoIPC.listExportJobs(project.metadata.id),
        CallistoIPC.getHardwareEncodingCapabilities(),
      ])
        .then(([jobList, caps]) => {
          setJobs(jobList);
          setHwCaps(caps);
        })
        .catch(() => {});
    }
  }, [exportModalOpen, project.metadata.id]);

  // Compile live render plan preview whenever settings or active project change while modal is open
  useEffect(() => {
    if (!exportModalOpen) return;
    const [w, h] = resolution.split('x').map(Number);
    CallistoIPC.compileRenderPlan(project, {
      project_id: project.metadata.id,
      output_path: outputPath,
      format,
      codec,
      width: w || 1920,
      height: h || 1080,
      fps_num: fps,
      fps_den: 1,
      bitrate_kbps: bitrateKbps,
      audio_bitrate_kbps: audioBitrateKbps,
      quality_preset: qualityPreset,
      use_hardware_encoding: useHardwareEncoding,
      overwrite_existing: overwriteExisting,
    })
      .then(setCompiledPlan)
      .catch(() => {});
  }, [
    exportModalOpen,
    project,
    outputPath,
    format,
    codec,
    resolution,
    fps,
    bitrateKbps,
    audioBitrateKbps,
    qualityPreset,
    useHardwareEncoding,
    overwriteExisting,
  ]);

  if (!exportModalOpen) return null;

  const handleQueueExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsExporting(true);
    try {
      const [w, h] = resolution.split('x').map(Number);
      const job = await CallistoIPC.enqueueExportJob({
        project,
        project_id: project.metadata.id,
        output_path: outputPath,
        format,
        codec,
        width: w || 1920,
        height: h || 1080,
        fps_num: fps,
        fps_den: 1,
        bitrate_kbps: bitrateKbps,
        audio_bitrate_kbps: audioBitrateKbps,
        quality_preset: qualityPreset,
        use_hardware_encoding: useHardwareEncoding,
        overwrite_existing: overwriteExisting,
      });
      setJobs([job, ...jobs]);
      useNotificationStore
        .getState()
        .pushNotification(
          'success',
          'Export Rendered & Validated',
          `Exported ${outputPath} (${codec} ${resolution})`
        );
    } catch (err) {
      useNotificationStore
        .getState()
        .pushNotification('error', 'Export Error', String(err));
    } finally {
      setIsExporting(false);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    try {
      await CallistoIPC.cancelExportJob(jobId);
      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? { ...j, status: 'Cancelled', progress_pct: 0, error_message: 'Cancelled by user' }
            : j
        )
      );
      useNotificationStore
        .getState()
        .pushNotification('info', 'Export Job Cancelled', `Cancelled job ${jobId}`);
    } catch (err) {
      useNotificationStore
        .getState()
        .pushNotification('error', 'Cancel Failed', String(err));
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center z-50 p-4 text-xs"
      role="dialog"
      aria-label="Export Manager"
    >
      <div className="bg-callisto-panel border border-callisto-border rounded-lg shadow-2xl w-full max-w-3xl overflow-hidden">
        <div className="px-5 py-3.5 bg-callisto-surface border-b border-callisto-border flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Download className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-bold text-white">
              Callisto Export Manager & Render Pipeline
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setExportModalOpen(false)}
            className="p-1.5 rounded hover:bg-callisto-elevated text-callisto-muted hover:text-white"
            aria-label="Close Export Manager"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[84vh] overflow-y-auto">
          {/* Hardware Encoder Probe Banner */}
          <div className="p-3 rounded bg-callisto-surface border border-callisto-border flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Cpu className="w-4 h-4 text-violet-400" />
              <div>
                <p className="font-semibold text-white">
                  Active Encoder:{' '}
                  <span className="text-cyan-300 font-mono">
                    {compiledPlan?.selected_encoder ?? hwCaps?.preferred_h264_encoder ?? 'libx264'}
                  </span>
                </p>
                <p className="text-[10px] text-callisto-muted">
                  {hwCaps?.ffmpeg_available
                    ? 'FFmpeg Detected (Hardware NVENC/QSV/AMF + libx264/libx265 Software Fallback)'
                    : 'Controlled Native ISO-BMFF Muxer & 48kHz Stereo Audio Mixer Active'}
                </p>
              </div>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" />
              Output Validation On
            </span>
          </div>

          <form
            onSubmit={handleQueueExport}
            className="space-y-3 bg-callisto-surface p-4 rounded border border-callisto-border"
          >
            <div className="grid grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-callisto-muted">Container Format</span>
                <select
                  aria-label="Container Format"
                  value={format}
                  onChange={(e) => {
                    const nextFmt = e.target.value as 'MP4' | 'MOV' | 'WAV';
                    setFormat(nextFmt);
                    if (nextFmt === 'WAV') {
                      setCodec('PCM');
                    } else if (codec === 'PCM') {
                      setCodec('H.264');
                    }
                    setOutputPath((prev) =>
                      prev.replace(/\.(mp4|mov|wav)$/i, `.${nextFmt.toLowerCase()}`)
                    );
                  }}
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-2.5 py-1.5 text-white"
                >
                  <option value="MP4">MP4 (MPEG-4 Part 14)</option>
                  <option value="MOV">MOV (QuickTime Container)</option>
                  <option value="WAV">WAV (48kHz Stereo Master Audio)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-callisto-muted">Encoder Codec</span>
                <select
                  aria-label="Video Codec"
                  value={codec}
                  onChange={(e) => setCodec(e.target.value as 'H.264' | 'H.265' | 'PCM')}
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-2.5 py-1.5 text-white"
                >
                  <option value="H.264">H.264 / AVC</option>
                  <option value="H.265">H.265 / HEVC</option>
                  <option value="PCM">PCM 16-bit 48kHz (WAV Audio)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-callisto-muted">Quality Profile</span>
                <select
                  aria-label="Quality Profile"
                  value={qualityPreset}
                  onChange={(e) =>
                    setQualityPreset(e.target.value as 'High' | 'Balanced' | 'Fast')
                  }
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-2.5 py-1.5 text-white"
                >
                  <option value="High">High (Master Archive)</option>
                  <option value="Balanced">Balanced (Web / Broadcast)</option>
                  <option value="Fast">Fast (Draft Review)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-callisto-muted">Output Resolution</span>
                <select
                  aria-label="Output Resolution"
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-2.5 py-1.5 text-white"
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
                  aria-label="Target Frame Rate"
                  value={fps}
                  onChange={(e) => setFps(Number(e.target.value))}
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-2.5 py-1.5 text-white"
                >
                  <option value={24}>24 FPS</option>
                  <option value={25}>25 FPS</option>
                  <option value={30}>30 FPS</option>
                  <option value={50}>50 FPS</option>
                  <option value={60}>60 FPS</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-callisto-muted">Audio Bitrate (AAC)</span>
                <select
                  aria-label="Audio Bitrate"
                  value={audioBitrateKbps}
                  onChange={(e) => setAudioBitrateKbps(Number(e.target.value))}
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-2.5 py-1.5 text-white"
                >
                  <option value={128}>128 kbps Stereo</option>
                  <option value={192}>192 kbps Stereo</option>
                  <option value={256}>256 kbps Studio</option>
                  <option value={320}>320 kbps Master</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-callisto-muted">Video Bitrate (kbps)</span>
                <input
                  type="number"
                  aria-label="Video Bitrate"
                  min={1000}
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
                  aria-label="Destination File Path"
                  value={outputPath}
                  onChange={(e) => setOutputPath(e.target.value)}
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-3 py-1.5 text-white font-mono"
                />
              </label>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useHardwareEncoding}
                  onChange={(e) => setUseHardwareEncoding(e.target.checked)}
                  className="accent-callisto-accent"
                />
                <span>Use GPU Hardware Encoding when available (NVENC / QSV / AMF)</span>
              </label>

              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={overwriteExisting}
                  onChange={(e) => setOverwriteExisting(e.target.checked)}
                  className="accent-callisto-accent"
                />
                <span>Allow Overwriting Existing Output File</span>
              </label>
            </div>

            {/* Compiled Render Plan Summary */}
            {compiledPlan && (
              <div className="p-2.5 rounded bg-callisto-bg border border-callisto-border space-y-1 font-mono text-[10px]">
                <div className="flex items-center justify-between text-callisto-muted">
                  <span className="flex items-center gap-1 text-cyan-300">
                    <Terminal className="w-3 h-3" />
                    Compiled Timeline Render Graph
                  </span>
                  <span>
                    {compiledPlan.total_frames} frames ({compiledPlan.total_duration_secs.toFixed(1)}
                    s) · {compiledPlan.video_instructions.length} video layers ·{' '}
                    {compiledPlan.audio_instructions.length} audio buses
                  </span>
                </div>
                <p className="text-callisto-muted truncate">
                  ffmpeg {compiledPlan.ffmpeg_args.join(' ')}
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={isExporting}
              className="w-full py-2 rounded bg-gradient-to-r from-callisto-accent to-callisto-violet text-white font-semibold shadow disabled:opacity-50"
            >
              {isExporting ? 'Rendering & Validating Output...' : 'Start Render & Export'}
            </button>
          </form>

          {/* Export Queue History */}
          <div className="space-y-2">
            <span className="font-semibold text-callisto-text">
              Export Queue & Render History ({jobs.length})
            </span>
            {jobs.length === 0 ? (
              <p className="text-callisto-muted">
                No export jobs recorded for this project yet.
              </p>
            ) : (
              jobs.map((job) => (
                <div
                  key={job.id}
                  className="p-3 rounded bg-callisto-surface border border-callisto-border space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-mono text-white">{job.output_path}</p>
                      <p className="text-[10px] text-callisto-muted">
                        {job.format} · {job.codec} · {job.width}×{job.height} @ {job.fps_num} FPS ·{' '}
                        {job.bitrate_kbps} kbps
                      </p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <span
                        className={`px-2 py-0.5 rounded flex items-center gap-1 ${
                          job.status === 'Cancelled' || job.status === 'Failed'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {job.status}
                      </span>

                      {job.status !== 'Cancelled' && (
                        <button
                          type="button"
                          onClick={() => handleCancelJob(job.id)}
                          title="Cancel Export Job"
                          className="px-2 py-0.5 rounded bg-callisto-elevated hover:bg-rose-500/20 text-callisto-muted hover:text-rose-300 flex items-center gap-1"
                        >
                          <Ban className="w-3 h-3" />
                          <span>Cancel</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-1.5 bg-callisto-bg rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, Math.max(0, job.progress_pct))}%` }}
                      className={`h-full transition-all ${
                        job.status === 'Cancelled' ? 'bg-rose-500' : 'bg-emerald-400'
                      }`}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
