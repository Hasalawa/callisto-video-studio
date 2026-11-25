export type MediaKind = 'Video' | 'Audio' | 'Image';
export type ProxyStatus = 'None' | 'Generating' | 'Ready' | 'Failed';
export type TrackKind = 'Video' | 'Audio' | 'Text';
export type ActiveTool = 'select' | 'split' | 'trim' | 'crop' | 'text' | 'shape' | 'hand';
export type PlaybackQuality = 'Full' | 'Half' | 'Quarter';
export type InspectorTab = 'transform' | 'effects' | 'color' | 'audio' | 'text';

export interface FrameRate {
  num: number;
  den: number;
}

export interface AspectRatio {
  num: number;
  den: number;
}

export interface MediaAsset {
  id: string;
  name: string;
  absolute_path: string;
  relative_path: string | null;
  media_kind: MediaKind;
  extension: string;
  duration_frames: number;
  duration_secs?: number;
  width: number | null;
  height: number | null;
  codec_name?: string | null;
  pixel_format?: string | null;
  audio_channels: number | null;
  sample_rate: number | null;
  bitrate_kbps?: number | null;
  file_size_bytes: number;
  fingerprint: string;
  is_missing: boolean;
  proxy_path: string | null;
  proxy_status?: ProxyStatus;
  thumbnail_path: string | null;
  waveform_peaks?: number[];
  folder: string;
  imported_at: string;
}

export interface CacheStats {
  total_entries: number;
  total_bytes: number;
  thumbnail_count: number;
  proxy_count: number;
}

export interface CacheCleanupReport {
  entries_removed: number;
  bytes_freed: number;
}

export interface MissingMediaReport {
  asset_id: string;
  name: string;
  last_known_path: string;
  relative_path: string | null;
}

export interface Transform2D {
  position_x: number;
  position_y: number;
  scale_x: number;
  scale_y: number;
  rotation_deg: number;
  anchor_x: number;
  anchor_y: number;
  opacity: number;
}

export interface CropRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface ColorGrading {
  exposure: number;
  contrast: number;
  highlights: number;
  shadows: number;
  whites: number;
  blacks: number;
  temperature: number;
  tint: number;
  saturation: number;
  hue: number;
  vignette: number;
  lut_path: string | null;
}

export interface AudioProperties {
  volume_db: number;
  gain_db: number;
  pan: number;
  fade_in_frames: number;
  fade_out_frames: number;
  muted: boolean;
  noise_reduction: boolean;
}

export interface TextOverlayStyle {
  content: string;
  font_family: string;
  font_size: number;
  font_weight: number;
  color_hex: string;
  outline_color_hex: string;
  outline_width: number;
  background_color_hex: string | null;
  alignment: string;
}

export interface EffectInstance {
  id: string;
  effect_type: string;
  name: string;
  enabled: boolean;
  intensity: number;
}

export interface KeyframePoint {
  id: string;
  property: string;
  frame_offset: number;
  value: number;
  interpolation: string;
}

export interface TransitionSpec {
  transition_type: string;
  duration_frames: number;
}

export interface TimelineMarker {
  id: string;
  frame: number;
  label: string;
  color_hex: string;
}

export interface SnapResult {
  snapped_frame: number;
  did_snap: boolean;
  snap_source: string | null;
}

export interface Clip {
  id: string;
  asset_id: string | null;
  name: string;
  start_frame: number;
  duration_frames: number;
  source_in_frame: number;
  source_out_frame: number;
  speed: number;
  reverse: boolean;
  transform: Transform2D;
  crop: CropRect;
  color: ColorGrading;
  audio: AudioProperties;
  text_style: TextOverlayStyle | null;
  effects: EffectInstance[];
  keyframes: KeyframePoint[];
  transition_in: TransitionSpec | null;
  transition_out: TransitionSpec | null;
  group_id: string | null;
  color_tag: string;
}

export interface Track {
  id: string;
  name: string;
  kind: TrackKind;
  index: number;
  locked: boolean;
  muted: boolean;
  solo: boolean;
  visible: boolean;
  height_px: number;
  clips: Clip[];
}

export interface Sequence {
  id: string;
  name: string;
  width: number;
  height: number;
  frame_rate: FrameRate;
  tracks: Track[];
  markers?: TimelineMarker[];
}

export interface ProjectMetadata {
  id: string;
  name: string;
  author: string;
  description: string;
  created_at: string;
  updated_at: string;
  file_path: string | null;
  dirty: boolean;
}

export interface ProjectSettings {
  width: number;
  height: number;
  frame_rate: FrameRate;
  aspect_ratio: AspectRatio;
  color_space: string;
  audio_sample_rate: number;
  audio_channels: number;
  autosave_interval_secs: number;
  proxy_enabled: boolean;
}

export interface ProjectDocument {
  schema_version: number;
  app_version: string;
  metadata: ProjectMetadata;
  settings: ProjectSettings;
  media_assets: MediaAsset[];
  sequences: Sequence[];
  active_sequence_id: string;
}

export interface RecentProjectRecord {
  id: string;
  name: string;
  file_path: string;
  width: number;
  height: number;
  fps_num: number;
  fps_den: number;
  duration_frames: number;
  last_opened_at: string;
  exists_on_disk: boolean;
  backup_count: number;
}

export interface UserPreferences {
  theme: string;
  autosave_enabled: boolean;
  autosave_interval_secs: number;
  default_resolution_width: number;
  default_resolution_height: number;
  default_fps_num: number;
  default_fps_den: number;
  max_cache_size_mb: number;
  hardware_acceleration_preferred: boolean;
  default_playback_quality: string;
  snap_enabled_by_default: boolean;
}

export interface SystemCapabilities {
  app_version: string;
  os_platform: string;
  os_arch: string;
  cpu_Threads: number;
  ffmpeg_available: boolean;
  ffmpeg_version: string | null;
  hardware_acceleration_status: string;
  database_path: string;
  default_projects_dir: string;
}

export interface CreateProjectRequest {
  name: string;
  width: number;
  height: number;
  fps_num: number;
  fps_den: number;
  aspect_num: number;
  aspect_den: number;
  save_path?: string | null;
}

export interface SaveProjectResponse {
  project: ProjectDocument;
  saved_path: string;
  saved_at: string;
}

export interface BackupInfo {
  snapshot_path: string;
  project_name: string;
  created_at: string;
  size_bytes: number;
}

export interface UpdateProjectSettingsRequest {
  project: ProjectDocument;
  width: number;
  height: number;
  fps_num: number;
  fps_den: number;
  aspect_num: number;
  aspect_den: number;
  autosave_interval_secs: number;
}

export interface ExportJobRecord {
  id: string;
  project_id: string;
  output_path: string;
  format: string;
  codec: string;
  width: number;
  height: number;
  fps_num: number;
  fps_den: number;
  bitrate_kbps: number;
  status: string;
  progress_pct: number;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

/**
 * Formats an integer frame index into SMPTE timecode "HH:MM:SS:FF".
 */
export function framesToTimecode(frameIndex: number, rate: FrameRate): string {
  const clamped = Math.max(0, Math.floor(frameIndex));
  const base = Math.max(1, Math.round(rate.num / rate.den));
  const ff = clamped % base;
  const totalSeconds = Math.floor(clamped / base);
  const ss = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const mm = totalMinutes % 60;
  const hh = Math.floor(totalMinutes / 60);

  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hh)}:${pad(mm)}:${pad(ss)}:${pad(ff)}`;
}

export function formatFpsLabel(rate: FrameRate): string {
  if (rate.den === 1) {
    return `${rate.num} FPS`;
  }
  return `${(rate.num / rate.den).toFixed(3)} FPS`;
}

/**
 * Pure frame-accurate magnetic snap calculation across timeline start (0), playhead,
 * sequence markers, and all clip start/end edges.
 */
export function computeMagneticSnapFrame(
  sequence: Sequence,
  candidateFrame: number,
  playheadFrame: number,
  thresholdFrames = 6,
  ignoreClipId?: string | null
): SnapResult {
  const clamped = Math.max(0, Math.round(candidateFrame));
  let bestDistance = thresholdFrames + 1;
  let bestFrame = clamped;
  let snapSource: string | null = null;

  if (clamped <= thresholdFrames) {
    bestDistance = clamped;
    bestFrame = 0;
    snapSource = 'Timeline Start (0f)';
  }

  const distPlayhead = Math.abs(clamped - playheadFrame);
  if (distPlayhead <= thresholdFrames && distPlayhead < bestDistance) {
    bestDistance = distPlayhead;
    bestFrame = playheadFrame;
    snapSource = `Playhead (${playheadFrame}f)`;
  }

  for (const m of sequence.markers ?? []) {
    const dist = Math.abs(clamped - m.frame);
    if (dist <= thresholdFrames && dist < bestDistance) {
      bestDistance = dist;
      bestFrame = m.frame;
      snapSource = `Marker '${m.label}'`;
    }
  }

  for (const track of sequence.tracks) {
    for (const clip of track.clips) {
      if (ignoreClipId && clip.id === ignoreClipId) continue;
      const distStart = Math.abs(clamped - clip.start_frame);
      if (distStart <= thresholdFrames && distStart < bestDistance) {
        bestDistance = distStart;
        bestFrame = clip.start_frame;
        snapSource = `Clip Start '${clip.name}'`;
      }
      const clipEnd = clip.start_frame + clip.duration_frames;
      const distEnd = Math.abs(clamped - clipEnd);
      if (distEnd <= thresholdFrames && distEnd < bestDistance) {
        bestDistance = distEnd;
        bestFrame = clipEnd;
        snapSource = `Clip End '${clip.name}'`;
      }
    }
  }

  return {
    snapped_frame: bestFrame,
    did_snap: snapSource !== null,
    snap_source: snapSource,
  };
}
