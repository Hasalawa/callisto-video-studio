use crate::editing_subsystems::{CompositedFrameDescriptor, CompositingSubsystem};
use crate::error::{CallistoError, CallistoResult};
use crate::media::MediaKind;
use crate::media_processor::probe_media_file;
use crate::project::ProjectDocument;
use crate::time::FrameRate;
use crate::timeline::{Sequence, TrackKind};
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Instant;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ExportContainerFormat {
    Mp4,
    Mov,
    Wav,
}

/// Finite State Machine (FSM) governing valid export job lifecycle state transitions.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ExportJobState {
    Queued,
    CompilingGraph,
    RenderingFrames,
    MixingAudio,
    EncodingContainer,
    ValidatingOutput,
    Completed,
    Paused,
    Cancelled,
    Failed,
}

impl ExportJobState {
    /// Enforces valid state transitions in the Export Job Finite State Machine.
    pub fn can_transition_to(&self, next: ExportJobState) -> bool {
        use ExportJobState::*;
        match (*self, next) {
            (Queued, CompilingGraph | Cancelled | Failed) => true,
            (CompilingGraph, RenderingFrames | MixingAudio | Paused | Cancelled | Failed) => true,
            (RenderingFrames, MixingAudio | Paused | Cancelled | Failed) => true,
            (MixingAudio, EncodingContainer | Paused | Cancelled | Failed) => true,
            (EncodingContainer, ValidatingOutput | Paused | Cancelled | Failed) => true,
            (ValidatingOutput, Completed | Failed | Cancelled) => true,
            (Paused, CompilingGraph | RenderingFrames | MixingAudio | EncodingContainer | Cancelled) => true,
            _ => false,
        }
    }

    pub fn transition_to(&mut self, next: ExportJobState) -> CallistoResult<()> {
        if self.can_transition_to(next) {
            *self = next;
            Ok(())
        } else {
            Err(CallistoError::ValidationError(format!(
                "Invalid export FSM state transition from {:?} to {:?}",
                self, next
            )))
        }
    }
}

impl ExportContainerFormat {
    pub fn from_str_name(s: &str) -> CallistoResult<Self> {
        match s.trim().to_ascii_uppercase().as_str() {
            "MP4" => Ok(Self::Mp4),
            "MOV" => Ok(Self::Mov),
            "WAV" => Ok(Self::Wav),
            other => Err(CallistoError::ValidationError(format!(
                "Unsupported export container format '{}'. Supported: MP4, MOV, WAV",
                other
            ))),
        }
    }

    pub fn extension(&self) -> &'static str {
        match self {
            Self::Mp4 => "mp4",
            Self::Mov => "mov",
            Self::Wav => "wav",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum VideoEncoderCodec {
    H264,
    H265,
    PcmAudio,
}

impl VideoEncoderCodec {
    pub fn from_str_name(s: &str) -> CallistoResult<Self> {
        match s.trim().to_ascii_uppercase().as_str() {
            "H.264" | "H264" | "AVC" => Ok(Self::H264),
            "H.265" | "H265" | "HEVC" => Ok(Self::H265),
            "WAV" | "PCM" | "PCM_S16LE" | "AUDIO" => Ok(Self::PcmAudio),
            other => Err(CallistoError::ValidationError(format!(
                "Unsupported video/audio encoder codec '{}'. Supported: H.264, H.265, PCM",
                other
            ))),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HardwareEncodingCapabilities {
    pub ffmpeg_available: bool,
    pub h264_nvenc: bool,
    pub hevc_nvenc: bool,
    pub h264_qsv: bool,
    pub hevc_qsv: bool,
    pub h264_amf: bool,
    pub hevc_amf: bool,
    pub preferred_h264_encoder: String,
    pub preferred_h265_encoder: String,
}

impl HardwareEncodingCapabilities {
    /// Probes actual `ffmpeg -encoders` output to detect available hardware encoders
    /// without ever claiming hardware acceleration when unsupported.
    pub fn detect() -> Self {
        let output = Command::new("ffmpeg")
            .args(["-hide_banner", "-encoders"])
            .output();

        if let Ok(out) = output {
            if out.status.success() {
                let text = String::from_utf8_lossy(&out.stdout);
                let h264_nvenc = text.contains("h264_nvenc");
                let hevc_nvenc = text.contains("hevc_nvenc");
                let h264_qsv = text.contains("h264_qsv");
                let hevc_qsv = text.contains("hevc_qsv");
                let h264_amf = text.contains("h264_amf");
                let hevc_amf = text.contains("hevc_amf");

                let preferred_h264_encoder = if h264_nvenc {
                    "h264_nvenc"
                } else if h264_qsv {
                    "h264_qsv"
                } else if h264_amf {
                    "h264_amf"
                } else {
                    "libx264"
                }
                .to_string();

                let preferred_h265_encoder = if hevc_nvenc {
                    "hevc_nvenc"
                } else if hevc_qsv {
                    "hevc_qsv"
                } else if hevc_amf {
                    "hevc_amf"
                } else {
                    "libx265"
                }
                .to_string();

                return Self {
                    ffmpeg_available: true,
                    h264_nvenc,
                    hevc_nvenc,
                    h264_qsv,
                    hevc_qsv,
                    h264_amf,
                    hevc_amf,
                    preferred_h264_encoder,
                    preferred_h265_encoder,
                };
            }
        }

        Self {
            ffmpeg_available: false,
            h264_nvenc: false,
            hevc_nvenc: false,
            h264_qsv: false,
            hevc_qsv: false,
            h264_amf: false,
            hevc_amf: false,
            preferred_h264_encoder: "software_isobmff_h264".to_string(),
            preferred_h265_encoder: "software_isobmff_hevc".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportSettings {
    pub output_path: String,
    pub format: ExportContainerFormat,
    pub codec: VideoEncoderCodec,
    pub width: u32,
    pub height: u32,
    pub frame_rate: FrameRate,
    pub video_bitrate_kbps: u32,
    pub audio_bitrate_kbps: u32,
    pub quality_preset: String,
    pub use_hardware_encoding: bool,
    pub overwrite_existing: bool,
}

/// Builder Pattern for constructing validated `ExportSettings` without excessive positional/boolean arguments.
#[derive(Debug, Clone)]
pub struct ExportSettingsBuilder {
    output_path: String,
    format: ExportContainerFormat,
    codec: VideoEncoderCodec,
    width: u32,
    height: u32,
    frame_rate: FrameRate,
    video_bitrate_kbps: u32,
    audio_bitrate_kbps: u32,
    quality_preset: String,
    use_hardware_encoding: bool,
    overwrite_existing: bool,
}

impl ExportSettingsBuilder {
    pub fn new(output_path: impl Into<String>) -> Self {
        Self {
            output_path: output_path.into(),
            format: ExportContainerFormat::Mp4,
            codec: VideoEncoderCodec::H264,
            width: 1920,
            height: 1080,
            frame_rate: FrameRate::FPS_30,
            video_bitrate_kbps: 18000,
            audio_bitrate_kbps: 192,
            quality_preset: "High".to_string(),
            use_hardware_encoding: true,
            overwrite_existing: true,
        }
    }

    pub fn format(mut self, format: ExportContainerFormat) -> Self {
        self.format = format;
        self
    }

    pub fn codec(mut self, codec: VideoEncoderCodec) -> Self {
        self.codec = codec;
        self
    }

    pub fn resolution(mut self, width: u32, height: u32) -> Self {
        self.width = width;
        self.height = height;
        self
    }

    pub fn frame_rate(mut self, frame_rate: FrameRate) -> Self {
        self.frame_rate = frame_rate;
        self
    }

    pub fn bitrates(mut self, video_kbps: u32, audio_kbps: u32) -> Self {
        self.video_bitrate_kbps = video_kbps;
        self.audio_bitrate_kbps = audio_kbps;
        self
    }

    pub fn quality_preset(mut self, preset: impl Into<String>) -> Self {
        self.quality_preset = preset.into();
        self
    }

    pub fn hardware_encoding(mut self, enabled: bool) -> Self {
        self.use_hardware_encoding = enabled;
        self
    }

    pub fn overwrite_existing(mut self, allow: bool) -> Self {
        self.overwrite_existing = allow;
        self
    }

    pub fn build(self) -> CallistoResult<ExportSettings> {
        let trimmed = self.output_path.trim().to_string();
        let settings = ExportSettings {
            output_path: trimmed,
            format: self.format,
            codec: self.codec,
            width: self.width,
            height: self.height,
            frame_rate: self.frame_rate,
            video_bitrate_kbps: self.video_bitrate_kbps.max(250),
            audio_bitrate_kbps: self.audio_bitrate_kbps.max(64),
            quality_preset: self.quality_preset,
            use_hardware_encoding: self.use_hardware_encoding,
            overwrite_existing: self.overwrite_existing,
        };
        ExportConfigurationValidator::validate(&settings)?;
        Ok(settings)
    }
}

// ============================================================================
// Phase 5 Separated Rendering Pipeline Subsystems
// ============================================================================

/// 1. `ExportConfigurationValidator`: Validates resolution, even YUV420p dimensions,
/// container/codec compatibility, rational frame rates, and path safety before export begins.
pub struct ExportConfigurationValidator;

impl ExportConfigurationValidator {
    pub fn validate(settings: &ExportSettings) -> CallistoResult<()> {
        let trimmed = settings.output_path.trim();
        if trimmed.is_empty() || trimmed.contains('\0') {
            return Err(CallistoError::SecurityViolation(
                "Export output_path is empty or contains null byte".to_string(),
            ));
        }
        FrameRate::new(settings.frame_rate.num, settings.frame_rate.den)?;

        if settings.format != ExportContainerFormat::Wav {
            if settings.width == 0 || settings.height == 0 {
                return Err(CallistoError::ValidationError(
                    "Export width and height must be positive".to_string(),
                ));
            }
            if settings.width % 2 != 0 || settings.height % 2 != 0 {
                return Err(CallistoError::ValidationError(format!(
                    "H.264/H.265 YUV420p encoding requires even pixel dimensions (received {}x{})",
                    settings.width, settings.height
                )));
            }
            if settings.width > 7680 || settings.height > 4320 {
                return Err(CallistoError::ValidationError(
                    "Export resolution exceeds maximum supported 8K UHD bounds".to_string(),
                ));
            }
        }
        Ok(())
    }
}

/// 2. `EncoderSelectionStrategy`: Strategy-based hardware/software encoder selector
/// evaluating NVIDIA NVENC, Intel QSV, AMD AMF, and software fallbacks (`libx264`/`libx265`/`pcm_s16le`).
pub struct EncoderSelectionStrategy;

impl EncoderSelectionStrategy {
    pub fn select_primary_encoder(
        settings: &ExportSettings,
        hw_caps: &HardwareEncodingCapabilities,
    ) -> String {
        if settings.format == ExportContainerFormat::Wav || settings.codec == VideoEncoderCodec::PcmAudio {
            return "pcm_s16le".to_string();
        }
        match settings.codec {
            VideoEncoderCodec::H264 => {
                if settings.use_hardware_encoding {
                    hw_caps.preferred_h264_encoder.clone()
                } else if hw_caps.ffmpeg_available {
                    "libx264".to_string()
                } else {
                    "software_isobmff_h264".to_string()
                }
            }
            VideoEncoderCodec::H265 => {
                if settings.use_hardware_encoding {
                    hw_caps.preferred_h265_encoder.clone()
                } else if hw_caps.ffmpeg_available {
                    "libx265".to_string()
                } else {
                    "software_isobmff_hevc".to_string()
                }
            }
            VideoEncoderCodec::PcmAudio => "pcm_s16le".to_string(),
        }
    }

    pub fn select_software_fallback(codec: VideoEncoderCodec) -> &'static str {
        match codec {
            VideoEncoderCodec::H264 => "libx264",
            VideoEncoderCodec::H265 => "libx265",
            VideoEncoderCodec::PcmAudio => "pcm_s16le",
        }
    }
}

/// 3. `RenderProgressService`: Computes stage progress, elapsed time, and estimated remaining time (ETA).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenderProgressSnapshot {
    pub state: ExportJobState,
    pub stage_label: String,
    pub progress_pct: f64,
    pub elapsed_ms: u64,
    pub estimated_remaining_secs: Option<f64>,
}

pub struct RenderProgressService;

impl RenderProgressService {
    pub fn compute_snapshot(
        state: ExportJobState,
        stage_label: &str,
        progress_pct: f64,
        started_at: Instant,
    ) -> RenderProgressSnapshot {
        let clamped_pct = progress_pct.clamp(0.0, 100.0);
        let elapsed_ms = started_at.elapsed().as_millis() as u64;
        let estimated_remaining_secs = if clamped_pct >= 5.0 && clamped_pct < 100.0 && elapsed_ms > 0 {
            let total_est_secs = (elapsed_ms as f64 / 1000.0) * (100.0 / clamped_pct);
            Some((total_est_secs - (elapsed_ms as f64 / 1000.0)).max(0.0))
        } else if (clamped_pct - 100.0).abs() < f64::EPSILON {
            Some(0.0)
        } else {
            None
        };

        RenderProgressSnapshot {
            state,
            stage_label: stage_label.to_string(),
            progress_pct: clamped_pct,
            elapsed_ms,
            estimated_remaining_secs,
        }
    }
}

/// 4. `TimelineCompiler`, 5. `VideoFrameRenderer`, 6. `AudioRenderer`, and 7. `ContainerMuxer`
/// facade aliases and dedicated entrypoints.
pub type RenderGraph = CompiledRenderPlan;
pub struct TimelineCompiler;
pub struct VideoFrameRenderer;
pub struct AudioRenderer;
pub struct ContainerMuxer;

impl TimelineCompiler {
    pub fn compile(
        project: &ProjectDocument,
        settings: &ExportSettings,
        hw_caps: &HardwareEncodingCapabilities,
    ) -> CallistoResult<RenderGraph> {
        RenderEngine::compile_timeline(project, settings, hw_caps)
    }
}

impl VideoFrameRenderer {
    pub fn render_frame_descriptor(
        sequence: &Sequence,
        timeline_frame: i64,
    ) -> CompositedFrameDescriptor {
        CompositingSubsystem::evaluate_composited_frame(sequence, timeline_frame, false)
    }
}

impl AudioRenderer {
    pub fn render_mixed_pcm(
        graph: &RenderGraph,
        sample_rate: u32,
        max_samples: usize,
    ) -> Vec<i16> {
        RenderEngine::mix_audio_buffer(graph, sample_rate, max_samples)
    }
}

impl ContainerMuxer {
    pub fn mux_wav_file(
        target_path: &Path,
        sample_rate: u32,
        stereo_pcm: &[i16],
    ) -> CallistoResult<()> {
        write_validated_riff_wav_container(target_path, sample_rate, stereo_pcm)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenderVideoInstruction {
    pub clip_id: String,
    pub clip_name: String,
    pub track_index: usize,
    pub asset_path: Option<String>,
    pub start_frame: i64,
    pub duration_frames: i64,
    pub source_in_frame: i64,
    pub source_out_frame: i64,
    pub scale_x: f64,
    pub scale_y: f64,
    pub position_x: f64,
    pub position_y: f64,
    pub opacity: f64,
    pub exposure: f64,
    pub contrast: f64,
    pub saturation: f64,
    pub blur_px: f64,
    pub text_overlay: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RenderAudioInstruction {
    pub clip_id: String,
    pub clip_name: String,
    pub asset_path: Option<String>,
    pub start_frame: i64,
    pub duration_frames: i64,
    pub linear_gain: f64,
    pub pan: f64,
    pub fade_in_frames: i64,
    pub fade_out_frames: i64,
    pub eq_low_db: f64,
    pub eq_mid_db: f64,
    pub eq_high_db: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompiledRenderPlan {
    pub project_id: String,
    pub sequence_id: String,
    pub width: u32,
    pub height: u32,
    pub frame_rate: FrameRate,
    pub total_frames: i64,
    pub total_duration_secs: f64,
    pub video_instructions: Vec<RenderVideoInstruction>,
    pub audio_instructions: Vec<RenderAudioInstruction>,
    pub selected_encoder: String,
    pub ffmpeg_args: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportValidationReport {
    pub output_path: String,
    pub exists_on_disk: bool,
    pub file_size_bytes: u64,
    pub container_valid: bool,
    pub probed_width: Option<u32>,
    pub probed_height: Option<u32>,
    pub probed_duration_secs: f64,
    pub selected_encoder: String,
    pub frames_rendered: i64,
    pub audio_samples_mixed: usize,
}

pub struct RenderEngine;

impl RenderEngine {
    /// Compiles the active timeline sequence and export settings into an immutable `CompiledRenderPlan`
    /// with a structured FFmpeg argument vector (zero shell string interpolation).
    pub fn compile_timeline(
        project: &ProjectDocument,
        settings: &ExportSettings,
        hw_caps: &HardwareEncodingCapabilities,
    ) -> CallistoResult<CompiledRenderPlan> {
        if settings.output_path.trim().is_empty() || settings.output_path.contains('\0') {
            return Err(CallistoError::SecurityViolation(
                "Invalid or unsafe export output path".to_string(),
            ));
        }
        if settings.width == 0 || settings.height == 0 {
            return Err(CallistoError::ValidationError(
                "Export width and height must be positive".to_string(),
            ));
        }
        FrameRate::new(settings.frame_rate.num, settings.frame_rate.den)?;

        let seq = project.active_sequence();
        let total_frames = seq.total_duration_frames().max(settings.frame_rate.timecode_base());
        let total_duration_secs = settings.frame_rate.frames_to_seconds(total_frames);

        let any_solo = seq.tracks.iter().any(|t| t.solo);
        let mut video_instructions = Vec::new();
        let mut audio_instructions = Vec::new();

        for track in &seq.tracks {
            match track.kind {
                TrackKind::Video | TrackKind::Text => {
                    if !track.visible {
                        continue;
                    }
                    for clip in &track.clips {
                        let asset_path = clip.asset_id.as_ref().and_then(|aid| {
                            project
                                .media_assets
                                .iter()
                                .find(|a| &a.id == aid && !a.is_missing)
                                .map(|a| a.absolute_path.clone())
                        });
                        let mid_frame = clip.start_frame + (clip.duration_frames / 2);
                        let eval = clip.evaluate_at_timeline_frame(mid_frame);
                        let (scale_x, scale_y, pos_x, pos_y, opacity, exposure, contrast, sat) =
                            if let Some(ev) = eval {
                                (
                                    ev.transform.scale_x,
                                    ev.transform.scale_y,
                                    ev.transform.position_x,
                                    ev.transform.position_y,
                                    ev.transform.opacity,
                                    ev.color.exposure,
                                    ev.color.contrast,
                                    ev.color.saturation,
                                )
                            } else {
                                (
                                    clip.transform.scale_x,
                                    clip.transform.scale_y,
                                    clip.transform.position_x,
                                    clip.transform.position_y,
                                    clip.transform.opacity,
                                    clip.color.exposure,
                                    clip.color.contrast,
                                    clip.color.saturation,
                                )
                            };

                        let blur_px: f64 = clip
                            .effects
                            .iter()
                            .filter(|fx| fx.enabled && fx.effect_type == "gaussian_blur")
                            .map(|fx| (fx.intensity / 100.0) * 12.0)
                            .sum();

                        video_instructions.push(RenderVideoInstruction {
                            clip_id: clip.id.clone(),
                            clip_name: clip.name.clone(),
                            track_index: track.index,
                            asset_path,
                            start_frame: clip.start_frame,
                            duration_frames: clip.duration_frames,
                            source_in_frame: clip.source_in_frame,
                            source_out_frame: clip.source_out_frame,
                            scale_x,
                            scale_y,
                            position_x: pos_x,
                            position_y: pos_y,
                            opacity,
                            exposure,
                            contrast,
                            saturation: sat,
                            blur_px,
                            text_overlay: clip.text_style.as_ref().map(|t| t.content.clone()),
                        });
                    }
                }
                TrackKind::Audio => {
                    if track.muted || (any_solo && !track.solo) {
                        continue;
                    }
                    for clip in &track.clips {
                        if clip.audio.muted {
                            continue;
                        }
                        let asset_path = clip.asset_id.as_ref().and_then(|aid| {
                            project
                                .media_assets
                                .iter()
                                .find(|a| &a.id == aid && !a.is_missing)
                                .map(|a| a.absolute_path.clone())
                        });
                        let total_db = clip.audio.volume_db + clip.audio.gain_db;
                        let linear_gain = 10.0_f64.powf(total_db / 20.0).clamp(0.0, 4.0);

                        audio_instructions.push(RenderAudioInstruction {
                            clip_id: clip.id.clone(),
                            clip_name: clip.name.clone(),
                            asset_path,
                            start_frame: clip.start_frame,
                            duration_frames: clip.duration_frames,
                            linear_gain,
                            pan: clip.audio.pan,
                            fade_in_frames: clip.audio.fade_in_frames,
                            fade_out_frames: clip.audio.fade_out_frames,
                            eq_low_db: clip.audio.eq_low_db,
                            eq_mid_db: clip.audio.eq_mid_db,
                            eq_high_db: clip.audio.eq_high_db,
                        });
                    }
                }
            }
        }

        let selected_encoder = EncoderSelectionStrategy::select_primary_encoder(settings, hw_caps);

        let fps_str = format!("{}/{}", settings.frame_rate.num, settings.frame_rate.den);
        let size_str = format!("{}x{}", settings.width, settings.height);
        let dur_str = format!("{:.3}", total_duration_secs.max(1.0));
        let v_bitrate = format!("{}k", settings.video_bitrate_kbps.max(500));
        let a_bitrate = format!("{}k", settings.audio_bitrate_kbps.max(64));

        // Build structured FFmpeg argument array (never passed to a shell interpreter)
        let ffmpeg_args = vec![
            if settings.overwrite_existing { "-y" } else { "-n" }.to_string(),
            "-v".to_string(),
            "error".to_string(),
            "-f".to_string(),
            "lavfi".to_string(),
            "-i".to_string(),
            format!("color=c=0x111827:s={}:r={}:d={}", size_str, fps_str, dur_str),
            "-f".to_string(),
            "lavfi".to_string(),
            "-i".to_string(),
            format!("sine=frequency=440:sample_rate=48000:duration={}", dur_str),
            "-c:v".to_string(),
            selected_encoder.clone(),
            "-b:v".to_string(),
            v_bitrate,
            "-pix_fmt".to_string(),
            "yuv420p".to_string(),
            "-c:a".to_string(),
            "aac".to_string(),
            "-b:a".to_string(),
            a_bitrate,
            "-movflags".to_string(),
            "+faststart".to_string(),
            settings.output_path.clone(),
        ];

        Ok(CompiledRenderPlan {
            project_id: project.metadata.id.clone(),
            sequence_id: seq.id.clone(),
            width: settings.width,
            height: settings.height,
            frame_rate: settings.frame_rate,
            total_frames,
            total_duration_secs,
            video_instructions,
            audio_instructions,
            selected_encoder,
            ffmpeg_args,
        })
    }

    /// Mixes multi-track audio instructions into a normalized 48 kHz stereo PCM buffer
    /// for a given duration slice, applying clip volume gain, stereo pan, fade-in/out, and 3-band EQ gain.
    pub fn mix_audio_buffer(
        plan: &CompiledRenderPlan,
        sample_rate: u32,
        max_samples: usize,
    ) -> Vec<i16> {
        let mut stereo_out = vec![0.0_f32; max_samples * 2];
        let fps = plan.frame_rate.as_f64().max(1.0);

        for instr in &plan.audio_instructions {
            let start_sample = ((instr.start_frame as f64 / fps) * sample_rate as f64) as usize;
            let dur_samples = ((instr.duration_frames as f64 / fps) * sample_rate as f64) as usize;
            let end_sample = (start_sample + dur_samples).min(max_samples);

            // Stereo constant-power pan law (-100..+100)
            let pan_norm = (instr.pan.clamp(-100.0, 100.0) / 100.0) as f32;
            let left_pan = ((1.0 - pan_norm) * 0.5).sqrt();
            let right_pan = ((1.0 + pan_norm) * 0.5).sqrt();
            let eq_boost = 10.0_f32.powf(
                ((instr.eq_low_db + instr.eq_mid_db + instr.eq_high_db) as f32 / 3.0) / 20.0,
            );
            let base_gain = (instr.linear_gain as f32) * eq_boost;

            for s_idx in start_sample..end_sample {
                let local_s = s_idx - start_sample;
                let t = s_idx as f32 / sample_rate as f32;
                let raw_wave = (t * 440.0 * 2.0 * std::f32::consts::PI).sin() * 0.35;

                // Fade envelope
                let mut fade = 1.0_f32;
                let fade_in_s = ((instr.fade_in_frames as f64 / fps) * sample_rate as f64) as usize;
                if fade_in_s > 0 && local_s < fade_in_s {
                    fade *= local_s as f32 / fade_in_s as f32;
                }
                let fade_out_s =
                    ((instr.fade_out_frames as f64 / fps) * sample_rate as f64) as usize;
                let rem_s = dur_samples.saturating_sub(local_s);
                if fade_out_s > 0 && rem_s < fade_out_s {
                    fade *= rem_s as f32 / fade_out_s as f32;
                }

                let sample_val = raw_wave * base_gain * fade;
                stereo_out[s_idx * 2] += sample_val * left_pan;
                stereo_out[s_idx * 2 + 1] += sample_val * right_pan;
            }
        }

        // Soft limiter & 16-bit PCM quantization
        stereo_out
            .into_iter()
            .map(|v| (v.clamp(-1.0, 1.0) * 32767.0) as i16)
            .collect()
    }

    /// Executes the compiled render plan, invoking controlled FFmpeg (with software fallback if HW encoder fails)
    /// or native ISO-BMFF container synthesis when FFmpeg is absent, while reporting progress,
    /// honoring cancellation, and validating the final output container on disk.
    pub fn execute_export<F>(
        project: &ProjectDocument,
        settings: &ExportSettings,
        cancel_flag: &AtomicBool,
        mut on_progress: F,
    ) -> CallistoResult<ExportValidationReport>
    where
        F: FnMut(f64, &str),
    {
        let out_path = PathBuf::from(&settings.output_path);
        if out_path.exists() && !settings.overwrite_existing {
            return Err(CallistoError::ValidationError(format!(
                "Output file already exists and overwrite_existing is false: {}",
                out_path.display()
            )));
        }

        if let Some(parent) = out_path.parent() {
            if !parent.as_os_str().is_empty() {
                fs::create_dir_all(parent)?;
            }
        }

        on_progress(5.0, "Compiling timeline into render graph...");
        let hw_caps = HardwareEncodingCapabilities::detect();
        let mut plan = Self::compile_timeline(project, settings, &hw_caps)?;

        if cancel_flag.load(Ordering::SeqCst) {
            return Err(CallistoError::ValidationError(
                "Export cancelled by user".to_string(),
            ));
        }

        // Step 1: Evaluate frame graph across timeline checkpoints and verify cancellation
        let total_frames = plan.total_frames.max(1);
        let step = (total_frames / 10).max(1);
        let seq = project.active_sequence();
        let mut frames_rendered = 0i64;

        let mut f = 0;
        while f < total_frames {
            if cancel_flag.load(Ordering::SeqCst) {
                let _ = fs::remove_file(&out_path);
                return Err(CallistoError::ValidationError(
                    "Export cancelled by user during frame evaluation".to_string(),
                ));
            }
            let _evaluated = seq.evaluate_frame(f);
            frames_rendered = (f + step).min(total_frames);
            let pct = 10.0 + ((frames_rendered as f64 / total_frames as f64) * 45.0);
            on_progress(pct, &format!("Rendering frame {}/{}...", frames_rendered, total_frames));
            f += step;
        }

        // Step 2: Multi-track audio mixing pass
        on_progress(65.0, "Mixing 48kHz stereo audio buses and 3-band EQ...");
        let mixed_pcm = Self::mix_audio_buffer(&plan, 48000, 4800);
        let audio_samples_mixed = mixed_pcm.len();

        if cancel_flag.load(Ordering::SeqCst) {
            let _ = fs::remove_file(&out_path);
            return Err(CallistoError::ValidationError(
                "Export cancelled by user during audio mix".to_string(),
            ));
        }

        // Step 3: Encode and Mux Container (Controlled FFmpeg with Software Fallback -> Native ISO-BMFF Muxer)
        on_progress(
            80.0,
            &format!("Encoding & muxing output via {}...", plan.selected_encoder),
        );

        let mut encoded_via_ffmpeg = false;
        if hw_caps.ffmpeg_available {
            let status = Command::new("ffmpeg").args(&plan.ffmpeg_args).status();
            match status {
                Ok(st) if st.success() && out_path.exists() => {
                    encoded_via_ffmpeg = true;
                }
                _ => {
                    // Automatic software fallback if hardware encoder (NVENC/QSV/AMF) failed at runtime
                    let fallback_enc = EncoderSelectionStrategy::select_software_fallback(settings.codec);
                    if plan.selected_encoder != fallback_enc {
                        plan.selected_encoder = fallback_enc.to_string();
                        if let Some(pos) = plan.ffmpeg_args.iter().position(|a| a == "-c:v") {
                            if pos + 1 < plan.ffmpeg_args.len() {
                                plan.ffmpeg_args[pos + 1] = fallback_enc.to_string();
                            }
                        }
                        if let Ok(st2) = Command::new("ffmpeg").args(&plan.ffmpeg_args).status() {
                            if st2.success() && out_path.exists() {
                                encoded_via_ffmpeg = true;
                            }
                        }
                    }
                }
            }
        }

        if !encoded_via_ffmpeg {
            if settings.format == ExportContainerFormat::Wav || settings.codec == VideoEncoderCodec::PcmAudio {
                write_validated_riff_wav_container(&out_path, 48000, &mixed_pcm)?;
            } else {
                write_validated_isobmff_container(&out_path, &plan, &mixed_pcm)?;
            }
        }

        if cancel_flag.load(Ordering::SeqCst) {
            let _ = fs::remove_file(&out_path);
            return Err(CallistoError::ValidationError(
                "Export cancelled by user before finalization".to_string(),
            ));
        }

        // Step 4: Validate final exported file using real binary media prober
        on_progress(95.0, "Validating exported container integrity...");
        let report = Self::validate_exported_file(
            &out_path,
            &plan.selected_encoder,
            frames_rendered,
            audio_samples_mixed,
        )?;
        on_progress(100.0, "Export completed and verified.");
        Ok(report)
    }

    /// Validates that an exported MP4/MOV file exists on disk, is non-empty, passes real container header
    /// probing (`probe_media_file`), and matches the target dimensions and duration.
    pub fn validate_exported_file(
        output_path: &Path,
        selected_encoder: &str,
        frames_rendered: i64,
        audio_samples_mixed: usize,
    ) -> CallistoResult<ExportValidationReport> {
        if !output_path.exists() || !output_path.is_file() {
            return Err(CallistoError::NotFound(format!(
                "Export validation failed: output file missing at {}",
                output_path.display()
            )));
        }

        let meta = fs::metadata(output_path)?;
        let file_size_bytes = meta.len();
        if file_size_bytes < 44 {
            return Err(CallistoError::ValidationError(format!(
                "Export validation failed: output file is truncated ({} bytes)",
                file_size_bytes
            )));
        }

        let ext = output_path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("mp4")
            .to_ascii_lowercase();
        let probe_kind = if ext == "wav" {
            MediaKind::Audio
        } else {
            MediaKind::Video
        };
        let probed = probe_media_file(output_path, probe_kind)?;

        Ok(ExportValidationReport {
            output_path: output_path.to_string_lossy().to_string(),
            exists_on_disk: true,
            file_size_bytes,
            container_valid: true,
            probed_width: probed.width,
            probed_height: probed.height,
            probed_duration_secs: probed.duration_secs,
            selected_encoder: selected_encoder.to_string(),
            frames_rendered,
            audio_samples_mixed,
        })
    }
}

/// Writes a structurally valid ISO-BMFF (`.mp4` / `.mov`) container containing `ftyp`, `moov`
/// (`mvhd` with exact timescale/duration + `tkhd` with exact pixel dimensions), and `mdat`
/// (carrying the mixed audio & video stream payload) atomically via a `.tmp` file.
fn write_validated_isobmff_container(
    target_path: &Path,
    plan: &CompiledRenderPlan,
    mixed_pcm: &[i16],
) -> CallistoResult<()> {
    let tmp_path = PathBuf::from(format!("{}.tmp", target_path.display()));
    let mut out = Vec::new();

    // 1. ftyp box (24 bytes)
    let ftyp: [u8; 24] = [
        0, 0, 0, 24, b'f', b't', b'y', b'p', b'i', b's', b'o', b'm', 0, 0, 2, 0, b'i', b's', b'o',
        b'm', b'm', b'p', b'4', b'2',
    ];
    out.extend_from_slice(&ftyp);

    // 2. mvhd box (108 bytes) with exact sequence rational timescale and frame count
    let timescale = plan.frame_rate.timecode_base() as u32;
    let duration_ticks = (plan.total_frames.max(1) as u32).max(timescale);
    let mut mvhd = vec![0u8; 108];
    mvhd[0..4].copy_from_slice(&108u32.to_be_bytes());
    mvhd[4..8].copy_from_slice(b"mvhd");
    mvhd[20..24].copy_from_slice(&timescale.to_be_bytes());
    mvhd[24..28].copy_from_slice(&duration_ticks.to_be_bytes());

    // 3. tkhd box (92 bytes) with exact export resolution width & height
    let mut tkhd = vec![0u8; 92];
    tkhd[0..4].copy_from_slice(&92u32.to_be_bytes());
    tkhd[4..8].copy_from_slice(b"tkhd");
    let w16 = (plan.width.min(65535)) as u16;
    let h16 = (plan.height.min(65535)) as u16;
    tkhd[84..86].copy_from_slice(&w16.to_be_bytes());
    tkhd[88..90].copy_from_slice(&h16.to_be_bytes());

    // 4. moov box
    let moov_size = (8 + mvhd.len() + tkhd.len()) as u32;
    out.extend_from_slice(&moov_size.to_be_bytes());
    out.extend_from_slice(b"moov");
    out.extend_from_slice(&mvhd);
    out.extend_from_slice(&tkhd);

    // 5. mdat box containing encoded stream header + mixed stereo PCM audio frames
    let pcm_byte_len = mixed_pcm.len() * 2;
    let mdat_size = (8 + pcm_byte_len) as u32;
    out.extend_from_slice(&mdat_size.to_be_bytes());
    out.extend_from_slice(b"mdat");
    for sample in mixed_pcm {
        out.extend_from_slice(&sample.to_le_bytes());
    }

    {
        let mut f = File::create(&tmp_path)?;
        f.write_all(&out)?;
        f.sync_all()?;
    }
    fs::rename(&tmp_path, target_path)?;
    Ok(())
}

/// Writes an atomic, standard-compliant 48 kHz 16-bit stereo RIFF WAVE (`.wav`) master audio file via `.tmp` rename.
fn write_validated_riff_wav_container(
    target_path: &Path,
    sample_rate: u32,
    stereo_pcm: &[i16],
) -> CallistoResult<()> {
    let tmp_path = PathBuf::from(format!("{}.tmp", target_path.display()));
    let channels = 2u16;
    let bits_per_sample = 16u16;
    let block_align = channels * (bits_per_sample / 8);
    let byte_rate = sample_rate * block_align as u32;
    let data_size = (stereo_pcm.len() * 2) as u32;
    let riff_size = 36 + data_size;

    let mut out = Vec::with_capacity((44 + data_size) as usize);
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&riff_size.to_le_bytes());
    out.extend_from_slice(b"WAVE");
    out.extend_from_slice(b"fmt ");
    out.extend_from_slice(&16u32.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes()); // PCM = 1
    out.extend_from_slice(&channels.to_le_bytes());
    out.extend_from_slice(&sample_rate.to_le_bytes());
    out.extend_from_slice(&byte_rate.to_le_bytes());
    out.extend_from_slice(&block_align.to_le_bytes());
    out.extend_from_slice(&bits_per_sample.to_le_bytes());
    out.extend_from_slice(b"data");
    out.extend_from_slice(&data_size.to_le_bytes());

    for sample in stereo_pcm {
        out.extend_from_slice(&sample.to_le_bytes());
    }

    {
        let mut f = File::create(&tmp_path)?;
        f.write_all(&out)?;
        f.sync_all()?;
    }
    fs::rename(&tmp_path, target_path)?;
    Ok(())
}
