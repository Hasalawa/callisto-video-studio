export type MediaKind = 'Video' | 'Audio' | 'Image';
export type ProxyStatus = 'None' | 'Generating' | 'Ready' | 'Failed';
export type TrackKind = 'Video' | 'Audio' | 'Text';
export type ActiveTool = 'select' | 'split' | 'trim' | 'crop' | 'text' | 'shape' | 'hand';
export type PlaybackQuality = 'Full' | 'Half' | 'Quarter';
export type InspectorTab = 'transform' | 'effects' | 'color' | 'audio' | 'text' | 'vfx';
export type MaskShapeKind = 'Rectangle' | 'Ellipse' | 'Polygon';
export type BlendMode =
  | 'Normal'
  | 'Multiply'
  | 'Screen'
  | 'Overlay'
  | 'Add'
  | 'Darken'
  | 'Lighten';
export type ScopeViewMode = 'Waveform' | 'Histogram' | 'Vectorscope';

export interface MotionTrackSample {
  frame_offset: number;
  x: number;
  y: number;
  confidence: number;
}

export interface MotionTrackPath {
  id: string;
  name: string;
  target_kind: string;
  samples: MotionTrackSample[];
}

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

export type ProxyQualityPreset = 'Quarter' | 'Half' | 'Standard720p';
export type MediaViewMode = 'grid' | 'list';
export type MediaSortField = 'name' | 'duration' | 'size' | 'date' | 'kind';
export type MediaSortDirection = 'asc' | 'desc';

export type ImportItemOutcome =
  | 'Imported'
  | 'DuplicateSkipped'
  | 'UnsupportedFormat'
  | 'ValidationFailed'
  | 'Cancelled';

export interface ImportFileResult {
  file_path: string;
  file_name: string;
  outcome: ImportItemOutcome;
  asset_id: string | null;
  message: string;
}

export interface BatchImportReport {
  job_id: string;
  total_candidates: number;
  imported_count: number;
  duplicate_count: number;
  failed_count: number;
  cancelled: boolean;
  results: ImportFileResult[];
}

export interface BatchImportResponse {
  project: ProjectDocument;
  report: BatchImportReport;
}

export interface CacheRecoveryReport {
  thumbnails_verified: number;
  thumbnails_regenerated: number;
  waveforms_verified: number;
  waveforms_regenerated: number;
  proxies_verified: number;
  proxies_reset_to_original: number;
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

export interface ColorWheelOffset {
  r: number;
  g: number;
  b: number;
  luma: number;
}

export interface RgbCurvePoint {
  input: number;
  output: number;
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
  lift?: ColorWheelOffset;
  gamma?: ColorWheelOffset;
  gain?: ColorWheelOffset;
  rgb_curve_luma?: RgbCurvePoint[];
}

export interface MaskShape {
  id: string;
  name: string;
  kind: MaskShapeKind;
  enabled: boolean;
  inverted: boolean;
  center_x: number;
  center_y: number;
  width_pct: number;
  height_pct: number;
  feather_px: number;
  opacity_pct: number;
  expansion_px: number;
}

export interface ChromaKeyConfig {
  enabled: boolean;
  key_color_hex: string;
  similarity: number;
  smoothness: number;
  spill_suppression: number;
  edge_feather_px: number;
}

export interface SpeedRampPoint {
  id: string;
  frame_offset: number;
  speed_multiplier: number;
}

export interface MotionGraphicShape {
  id: string;
  shape_kind: string;
  fill_color_hex: string;
  stroke_color_hex: string;
  stroke_width: number;
  width_pct: number;
  height_pct: number;
  corner_radius: number;
}

export interface AudioProperties {
  volume_db: number;
  gain_db: number;
  pan: number;
  fade_in_frames: number;
  fade_out_frames: number;
  muted: boolean;
  noise_reduction: boolean;
  eq_low_db?: number;
  eq_mid_db?: number;
  eq_high_db?: number;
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
  shadow_color_hex?: string;
  shadow_blur?: number;
  letter_spacing?: number;
  animation_preset?: string;
  template_kind?: string;
}

export interface EffectInstance {
  id: string;
  effect_type: string;
  name: string;
  enabled: boolean;
  intensity: number;
  parameters?: Record<string, number>;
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

export interface EvaluatedClipState {
  clip_id: string;
  local_frame: number;
  source_frame: number;
  effective_speed?: number;
  blend_mode?: BlendMode;
  transform: Transform2D;
  crop: CropRect;
  color: ColorGrading;
  audio_linear_gain: number;
  audio_pan: number;
  transition_progress: [string, number] | null;
  active_masks?: MaskShape[];
  chroma_key?: ChromaKeyConfig | null;
  nested_sequence_id?: string | null;
}

export interface AudioMeterReading {
  left_linear: number;
  right_linear: number;
  left_db: number;
  right_db: number;
  active_audio_clips: number;
  clipping: boolean;
}

export function computeMasterStereoMeter(
  sequence: Sequence,
  timelineFrame: number
): AudioMeterReading {
  const anySolo = sequence.tracks.some((t) => t.kind === 'Audio' && t.solo);
  let sumLeftSq = 0;
  let sumRightSq = 0;
  let activeCount = 0;

  for (const track of sequence.tracks) {
    if (track.muted || (anySolo && !track.solo) || track.kind === 'Text') continue;
    for (const clip of track.clips) {
      const state = evaluateClipAtTimelineFrame(clip, timelineFrame);
      if (state && state.audio_linear_gain > 0) {
        activeCount++;
        const eqBoostDb =
          ((clip.audio.eq_low_db ?? 0) +
            (clip.audio.eq_mid_db ?? 0) +
            (clip.audio.eq_high_db ?? 0)) /
          3;
        const eqMult = Math.pow(10, eqBoostDb / 20);
        const effGain = state.audio_linear_gain * eqMult;
        const clampedPan = Math.min(1, Math.max(-1, state.audio_pan / 100));
        const angle = (clampedPan + 1) * 0.25 * Math.PI;
        const l = effGain * Math.cos(angle);
        const r = effGain * Math.sin(angle);
        sumLeftSq += l * l;
        sumRightSq += r * r;
      }
    }
  }

  const leftLin = Math.sqrt(sumLeftSq);
  const rightLin = Math.sqrt(sumRightSq);
  const toDb = (lin: number) =>
    lin <= 0.0001 ? -60 : Math.min(12, Math.max(-60, 20 * Math.log10(lin)));

  return {
    left_linear: leftLin,
    right_linear: rightLin,
    left_db: Number(toDb(leftLin).toFixed(1)),
    right_db: Number(toDb(rightLin).toFixed(1)),
    active_audio_clips: activeCount,
    clipping: leftLin > 1 || rightLin > 1,
  };
}

export interface Clip {
  id: string;
  asset_id: string | null;
  nested_sequence_id?: string | null;
  name: string;
  start_frame: number;
  duration_frames: number;
  source_in_frame: number;
  source_out_frame: number;
  speed: number;
  speed_ramp?: SpeedRampPoint[];
  reverse: boolean;
  freeze_frame?: number | null;
  blend_mode?: BlendMode;
  transform: Transform2D;
  crop: CropRect;
  color: ColorGrading;
  audio: AudioProperties;
  text_style: TextOverlayStyle | null;
  masks?: MaskShape[];
  chroma_key?: ChromaKeyConfig | null;
  motion_shape?: MotionGraphicShape | null;
  motion_trackers?: MotionTrackPath[];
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

export interface HardwareEncodingCapabilities {
  ffmpeg_available: boolean;
  h264_nvenc: boolean;
  hevc_nvenc: boolean;
  h264_qsv: boolean;
  hevc_qsv: boolean;
  h264_amf: boolean;
  hevc_amf: boolean;
  preferred_h264_encoder: string;
  preferred_h265_encoder: string;
}

export interface CompiledRenderPlan {
  project_id: string;
  sequence_id: string;
  width: number;
  height: number;
  frame_rate: FrameRate;
  total_frames: number;
  total_duration_secs: number;
  video_instructions: Array<{
    clip_id: string;
    clip_name: string;
    track_index: number;
    start_frame: number;
    duration_frames: number;
    text_overlay: string | null;
  }>;
  audio_instructions: Array<{
    clip_id: string;
    clip_name: string;
    start_frame: number;
    duration_frames: number;
    linear_gain: number;
  }>;
  selected_encoder: string;
  ffmpeg_args: string[];
}

export interface SilenceInterval {
  start_frame: number;
  end_frame: number;
  duration_frames: number;
  average_amplitude: number;
}

export interface SceneCutBoundary {
  frame: number;
  confidence: number;
  reason: string;
  thumbnail_timecode?: string;
}

export interface HighlightSuggestion {
  id: string;
  clip_id: string;
  clip_name: string;
  start_frame: number;
  duration_frames: number;
  score: number;
  summary: string;
}

export interface SubtitleSegment {
  id: string;
  start_frame: number;
  duration_frames: number;
  text: string;
  original_text?: string | null;
  language: string;
  confidence: number;
}

export type AudioClassificationKind =
  | 'Dialogue'
  | 'Music'
  | 'Silence'
  | 'AmbientNoise'
  | 'MixedBroadcast';

export interface AudioClassificationReport {
  clip_id: string;
  clip_name: string;
  classification: AudioClassificationKind;
  confidence: number;
  average_rms: number;
  recommended_action: string;
}

export interface AiEditingRecommendation {
  id: string;
  category: 'Highlight' | 'ShortFormCut' | 'SubtitleImprovement' | 'SceneOrganization';
  title: string;
  rationale: string;
  target_clip_id: string | null;
  suggested_start_frame: number;
  suggested_duration_frames: number;
  confidence: number;
}

export interface SignedUpdateManifest {
  version: string;
  release_date: string;
  platform: string;
  download_url: string;
  sha256_checksum: string;
  ed25519_signature_hex: string;
  release_notes: string;
  min_schema_version: number;
}

export interface PerformanceBenchmarkReport {
  evaluated_frames_count: number;
  total_clips_evaluated: number;
  elapsed_micros: number;
  avg_micros_per_frame: number;
  theoretical_fps_throughput: number;
  memory_budget_mb: number;
  meets_60fps_realtime_target: boolean;
}

export interface SecurityAuditCheck {
  id: string;
  category: string;
  description: string;
  passed: boolean;
}

export interface ProductionReadinessReport {
  app_version: string;
  schema_version: number;
  release_channel: string;
  security_checks: SecurityAuditCheck[];
  all_security_checks_passed: boolean;
  benchmark: PerformanceBenchmarkReport;
  installer_targets: string[];
  code_signing_configured: boolean;
  code_signing_status_detail?: string;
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

/**
 * Evaluates a single keyframed property on a clip at `localFrame` (0..duration_frames),
 * supporting Linear, Bezier, EaseIn, EaseOut, and Hold curves.
 */
export function evaluateClipPropertyAtFrame(
  clip: Clip,
  property: string,
  localFrame: number,
  baseValue: number
): number {
  const pts = clip.keyframes
    .filter((k) => k.property === property)
    .sort((a, b) => a.frame_offset - b.frame_offset);

  if (pts.length === 0) return baseValue;
  if (localFrame <= pts[0].frame_offset) return pts[0].value;
  const last = pts[pts.length - 1];
  if (localFrame >= last.frame_offset) return last.value;

  for (let i = 0; i < pts.length - 1; i++) {
    const k0 = pts[i];
    const k1 = pts[i + 1];
    if (localFrame >= k0.frame_offset && localFrame <= k1.frame_offset) {
      const span = Math.max(1, k1.frame_offset - k0.frame_offset);
      const t = Math.min(1, Math.max(0, (localFrame - k0.frame_offset) / span));
      let factor = t;
      if (k0.interpolation === 'Hold') factor = 0;
      else if (k0.interpolation === 'EaseIn') factor = t * t;
      else if (k0.interpolation === 'EaseOut') factor = 1 - (1 - t) * (1 - t);
      else if (k0.interpolation === 'Bezier') factor = t * t * (3 - 2 * t);
      return k0.value + (k1.value - k0.value) * factor;
    }
  }
  return baseValue;
}

/**
 * Evaluates variable speed ramp multiplier at `localFrame` along `clip.speed_ramp`.
 */
export function evaluateClipSpeedAtFrame(clip: Clip, localFrame: number): number {
  const ramp = clip.speed_ramp ?? [];
  if (ramp.length === 0) return Math.max(0.05, clip.speed);
  const pts = [...ramp].sort((a, b) => a.frame_offset - b.frame_offset);
  if (localFrame <= pts[0].frame_offset) return Math.max(0.05, pts[0].speed_multiplier);
  const last = pts[pts.length - 1];
  if (localFrame >= last.frame_offset) return Math.max(0.05, last.speed_multiplier);

  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    if (localFrame >= p0.frame_offset && localFrame <= p1.frame_offset) {
      const span = Math.max(1, p1.frame_offset - p0.frame_offset);
      const t = Math.min(1, Math.max(0, (localFrame - p0.frame_offset) / span));
      return Math.max(
        0.05,
        p0.speed_multiplier + (p1.speed_multiplier - p0.speed_multiplier) * t
      );
    }
  }
  return Math.max(0.05, clip.speed);
}

/**
 * Integrates variable speed ramp curve over `0..localFrame` using trapezoidal integration.
 */
export function integrateClipSpeedRampFrames(clip: Clip, localFrame: number): number {
  if (localFrame <= 0) return 0;
  if (!clip.speed_ramp || clip.speed_ramp.length === 0) {
    return Math.round(localFrame * clip.speed);
  }
  let accum = 0;
  for (let f = 0; f < localFrame; f++) {
    const s0 = evaluateClipSpeedAtFrame(clip, f);
    const s1 = evaluateClipSpeedAtFrame(clip, f + 1);
    accum += 0.5 * (s0 + s1);
  }
  return Math.round(accum);
}

/**
 * Evaluates a clip's non-destructive Transform, Color, Transition envelope, Speed Ramp, Masks, Chroma Key, and Audio gain
 * at timeline frame `timelineFrame`.
 */
export function evaluateClipAtTimelineFrame(
  clip: Clip,
  timelineFrame: number
): EvaluatedClipState | null {
  if (
    timelineFrame < clip.start_frame ||
    timelineFrame >= clip.start_frame + clip.duration_frames
  ) {
    return null;
  }

  const localFrame = timelineFrame - clip.start_frame;
  const effectiveSpeed = evaluateClipSpeedAtFrame(clip, localFrame);
  const integratedOffset = integrateClipSpeedRampFrames(clip, localFrame);

  let sourceFrame = clip.source_in_frame + integratedOffset;
  if (clip.freeze_frame !== undefined && clip.freeze_frame !== null) {
    sourceFrame = clip.freeze_frame;
  } else if (clip.reverse) {
    sourceFrame = Math.max(clip.source_in_frame, clip.source_out_frame - integratedOffset);
  }

  const transform: Transform2D = {
    position_x: evaluateClipPropertyAtFrame(
      clip,
      'transform.position_x',
      localFrame,
      clip.transform.position_x
    ),
    position_y: evaluateClipPropertyAtFrame(
      clip,
      'transform.position_y',
      localFrame,
      clip.transform.position_y
    ),
    scale_x: evaluateClipPropertyAtFrame(
      clip,
      'transform.scale_x',
      localFrame,
      clip.transform.scale_x
    ),
    scale_y: evaluateClipPropertyAtFrame(
      clip,
      'transform.scale_y',
      localFrame,
      clip.transform.scale_y
    ),
    rotation_deg: evaluateClipPropertyAtFrame(
      clip,
      'transform.rotation_deg',
      localFrame,
      clip.transform.rotation_deg
    ),
    anchor_x: clip.transform.anchor_x,
    anchor_y: clip.transform.anchor_y,
    opacity: evaluateClipPropertyAtFrame(
      clip,
      'transform.opacity',
      localFrame,
      clip.transform.opacity
    ),
  };

  let transitionProgress: [string, number] | null = null;
  if (clip.transition_in) {
    const dur = Math.max(1, clip.transition_in.duration_frames);
    if (localFrame < dur) {
      const p = Math.min(1, Math.max(0, localFrame / dur));
      transitionProgress = [clip.transition_in.transition_type, p];
      if (
        clip.transition_in.transition_type === 'FadeIn' ||
        clip.transition_in.transition_type === 'CrossDissolve' ||
        clip.transition_in.transition_type === 'BlurTransition'
      ) {
        transform.opacity *= p;
      } else if (clip.transition_in.transition_type === 'ZoomIn') {
        transform.opacity *= p;
        const z = 0.5 + 0.5 * p;
        transform.scale_x *= z;
        transform.scale_y *= z;
      } else if (clip.transition_in.transition_type === 'SlideLeft') {
        transform.position_x += (1 - p) * -400;
      } else if (clip.transition_in.transition_type === 'SpinIn') {
        transform.opacity *= p;
        transform.rotation_deg += (1 - p) * -90;
      } else if (
        clip.transition_in.transition_type === 'WipeLeft' ||
        clip.transition_in.transition_type === 'WipeRight'
      ) {
        transform.opacity *= p;
      }
    }
  }

  const framesFromEnd = clip.duration_frames - localFrame;
  if (clip.transition_out) {
    const dur = Math.max(1, clip.transition_out.duration_frames);
    if (framesFromEnd <= dur) {
      const p = Math.min(1, Math.max(0, framesFromEnd / dur));
      transitionProgress = [clip.transition_out.transition_type, p];
      if (
        clip.transition_out.transition_type === 'FadeOut' ||
        clip.transition_out.transition_type === 'CrossDissolve' ||
        clip.transition_out.transition_type === 'BlurTransition'
      ) {
        transform.opacity *= p;
      } else if (clip.transition_out.transition_type === 'ZoomOut') {
        transform.opacity *= p;
        const z = 0.5 + 0.5 * p;
        transform.scale_x *= z;
        transform.scale_y *= z;
      } else if (clip.transition_out.transition_type === 'SlideRight') {
        transform.position_x += (1 - p) * 400;
      } else if (clip.transition_out.transition_type === 'SpinOut') {
        transform.opacity *= p;
        transform.rotation_deg += (1 - p) * 90;
      } else if (
        clip.transition_out.transition_type === 'WipeLeft' ||
        clip.transition_out.transition_type === 'WipeRight'
      ) {
        transform.opacity *= p;
      }
    }
  }

  const color: ColorGrading = {
    exposure: evaluateClipPropertyAtFrame(clip, 'color.exposure', localFrame, clip.color.exposure),
    contrast: evaluateClipPropertyAtFrame(clip, 'color.contrast', localFrame, clip.color.contrast),
    highlights: evaluateClipPropertyAtFrame(
      clip,
      'color.highlights',
      localFrame,
      clip.color.highlights
    ),
    shadows: evaluateClipPropertyAtFrame(clip, 'color.shadows', localFrame, clip.color.shadows),
    whites: clip.color.whites,
    blacks: clip.color.blacks,
    temperature: evaluateClipPropertyAtFrame(
      clip,
      'color.temperature',
      localFrame,
      clip.color.temperature
    ),
    tint: evaluateClipPropertyAtFrame(clip, 'color.tint', localFrame, clip.color.tint),
    saturation: evaluateClipPropertyAtFrame(
      clip,
      'color.saturation',
      localFrame,
      clip.color.saturation
    ),
    hue: evaluateClipPropertyAtFrame(clip, 'color.hue', localFrame, clip.color.hue),
    vignette: evaluateClipPropertyAtFrame(clip, 'color.vignette', localFrame, clip.color.vignette),
    lut_path: clip.color.lut_path,
    lift: clip.color.lift,
    gamma: clip.color.gamma,
    gain: clip.color.gain,
    rgb_curve_luma: clip.color.rgb_curve_luma,
  };

  let audioLinearGain = 0;
  if (!clip.audio.muted) {
    const db = evaluateClipPropertyAtFrame(
      clip,
      'audio.volume_db',
      localFrame,
      clip.audio.volume_db + clip.audio.gain_db
    );
    audioLinearGain = Math.pow(10, db / 20);
    if (clip.audio.fade_in_frames > 0 && localFrame < clip.audio.fade_in_frames) {
      audioLinearGain *= Math.min(1, Math.max(0, localFrame / clip.audio.fade_in_frames));
    }
    if (clip.audio.fade_out_frames > 0 && framesFromEnd <= clip.audio.fade_out_frames) {
      audioLinearGain *= Math.min(1, Math.max(0, framesFromEnd / clip.audio.fade_out_frames));
    }
    audioLinearGain = Math.min(4, Math.max(0, audioLinearGain));
  }

  const audioPan = evaluateClipPropertyAtFrame(clip, 'audio.pan', localFrame, clip.audio.pan);

  return {
    clip_id: clip.id,
    local_frame: localFrame,
    source_frame: sourceFrame,
    effective_speed: effectiveSpeed,
    transform,
    crop: clip.crop,
    color,
    audio_linear_gain: audioLinearGain,
    audio_pan: audioPan,
    transition_progress: transitionProgress,
    active_masks: (clip.masks ?? []).filter((m) => m.enabled),
    chroma_key: clip.chroma_key?.enabled ? clip.chroma_key : null,
    nested_sequence_id: clip.nested_sequence_id ?? null,
  };
}
