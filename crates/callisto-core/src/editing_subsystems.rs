//! Phase 4 Modular Editing Subsystems.
//!
//! Strictly separates editing responsibilities across 10 focused subsystems:
//! 1. `TransformSubsystem` (Position, Uniform/Non-Uniform Scale, Rotation, Opacity, Aspect Ratio Fit, Reset)
//! 2. `CropSubsystem` (Edge Crop validation, Aspect-Ratio Crop Presets)
//! 3. `SpeedSubsystem` (Speed adjustment, Speed Presets, Reverse, Freeze Frame, Frame Interpolation mode)
//! 4. `EffectsSubsystem` (Strategy & Factory patterns for 13 effects, Stacking, Enable/Disable, Reordering)
//! 5. `TransitionSubsystem` (Fade, CrossDissolve, Wipe, Slide, Zoom, BlurTransition + Boundary/Overlap validation)
//! 6. `KeyframeSubsystem` (Position, Scale, Rotation, Opacity, Audio Volume, Effect parameters + Linear/Bezier/Ease)
//! 7. `ColorGradingSubsystem` (11-parameter primary grading, LUT application, Before/After comparison bypass)
//! 8. `AudioEditingSubsystem` (Volume/Gain, Fade In/Out, Constant-Power Stereo Panning, 3-Band EQ, Stereo Peak Meters)
//! 9. `TextGraphicsSubsystem` (Reusable Title/LowerThird/Subtitle/Badge templates, Typography, Animations, Shapes)
//! 10. `CompositingSubsystem` (Multi-layer frame evaluation & LRU/hash preview caching)

use crate::error::{CallistoError, CallistoResult};
use crate::timeline::{
    AudioProperties, BlendMode, Clip, ColorGrading, CropRect, EffectInstance, EvaluatedClipState,
    KeyframePoint, MotionGraphicShape, MotionTrackPath, MotionTrackSample, Sequence,
    TextOverlayStyle, TrackKind, Transform2D, TransitionSpec,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

// ============================================================================
// 1. TransformSubsystem
// ============================================================================

pub struct TransformSubsystem;

impl TransformSubsystem {
    pub fn apply_uniform_scale(clip: &mut Clip, scale_pct: f64) -> CallistoResult<()> {
        if scale_pct <= 0.0 || scale_pct > 1000.0 {
            return Err(CallistoError::ValidationError(format!(
                "Scale percentage {} must be within (0..=1000]",
                scale_pct
            )));
        }
        clip.transform.scale_x = scale_pct;
        clip.transform.scale_y = scale_pct;
        Ok(())
    }

    pub fn apply_non_uniform_scale(
        clip: &mut Clip,
        scale_x_pct: f64,
        scale_y_pct: f64,
    ) -> CallistoResult<()> {
        if scale_x_pct <= 0.0 || scale_y_pct <= 0.0 || scale_x_pct > 1000.0 || scale_y_pct > 1000.0
        {
            return Err(CallistoError::ValidationError(
                "Scale X and Scale Y must be within (0..=1000]".to_string(),
            ));
        }
        clip.transform.scale_x = scale_x_pct;
        clip.transform.scale_y = scale_y_pct;
        Ok(())
    }

    /// Computes uniform `(scale_x_pct, scale_y_pct)` to fit or fill a source asset `(src_w, src_h)`
    /// inside a target sequence canvas `(dst_w, dst_h)` while preserving source aspect ratio.
    pub fn compute_aspect_fit_scale(
        src_w: u32,
        src_h: u32,
        dst_w: u32,
        dst_h: u32,
        fill_canvas: bool,
    ) -> (f64, f64) {
        let sw = src_w.max(1) as f64;
        let sh = src_h.max(1) as f64;
        let dw = dst_w.max(1) as f64;
        let dh = dst_h.max(1) as f64;

        let ratio_w = dw / sw;
        let ratio_h = dh / sh;
        let scale = if fill_canvas {
            ratio_w.max(ratio_h) * 100.0
        } else {
            ratio_w.min(ratio_h) * 100.0
        };
        let rounded = (scale * 100.0).round() / 100.0;
        (rounded, rounded)
    }

    pub fn reset_transform(clip: &mut Clip) {
        clip.transform = Transform2D::default();
    }
}

// ============================================================================
// 2. CropSubsystem
// ============================================================================

pub struct CropSubsystem;

impl CropSubsystem {
    pub fn apply_crop(
        clip: &mut Clip,
        top: f64,
        bottom: f64,
        left: f64,
        right: f64,
    ) -> CallistoResult<()> {
        if top < 0.0 || bottom < 0.0 || left < 0.0 || right < 0.0 {
            return Err(CallistoError::ValidationError(
                "Crop percentages cannot be negative".to_string(),
            ));
        }
        if top + bottom >= 95.0 || left + right >= 95.0 {
            return Err(CallistoError::ValidationError(
                "Combined opposing crop edges cannot exceed 95% of frame dimensions".to_string(),
            ));
        }
        clip.crop = CropRect {
            top,
            bottom,
            left,
            right,
        };
        Ok(())
    }

    pub fn reset_crop(clip: &mut Clip) {
        clip.crop = CropRect::default();
    }
}

// ============================================================================
// 3. SpeedSubsystem
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum FrameInterpolationMode {
    Nearest,
    FrameBlending,
    OpticalFlow,
}

pub struct SpeedSubsystem;

impl SpeedSubsystem {
    pub const SPEED_PRESETS: &'static [f64] = &[0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 4.0];

    /// Applies a new playback speed multiplier (`0.1..=8.0`) and optionally rescales the clip's
    /// timeline `duration_frames` so audio and video remain frame-accurately synchronized.
    pub fn apply_speed(
        clip: &mut Clip,
        new_speed: f64,
        adjust_timeline_duration: bool,
    ) -> CallistoResult<()> {
        if !(0.1..=8.0).contains(&new_speed) {
            return Err(CallistoError::ValidationError(format!(
                "Playback speed {}x must be between 0.1x and 8.0x",
                new_speed
            )));
        }
        if adjust_timeline_duration {
            let source_span = (clip.source_out_frame - clip.source_in_frame).max(1) as f64;
            let new_dur = (source_span / new_speed).round() as i64;
            clip.duration_frames = new_dur.max(1);
        }
        clip.speed = new_speed;
        Ok(())
    }

    pub fn toggle_reverse(clip: &mut Clip, reverse: bool) {
        clip.reverse = reverse;
    }

    pub fn set_freeze_frame(clip: &mut Clip, local_frame: Option<i64>) -> CallistoResult<()> {
        if let Some(f) = local_frame {
            if f < 0 || f > clip.duration_frames {
                return Err(CallistoError::ValidationError(format!(
                    "Freeze frame offset {} is outside clip duration [0..{}]",
                    f, clip.duration_frames
                )));
            }
        }
        clip.freeze_frame = local_frame;
        Ok(())
    }
}

// ============================================================================
// 4. EffectsSubsystem (Strategy + Factory Pattern)
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BuiltinEffectKind {
    Blur,
    GaussianBlur,
    Sharpen,
    Brightness,
    Contrast,
    Saturation,
    Hue,
    Exposure,
    Vignette,
    Glow,
    Noise,
    Temperature,
    Lut,
}

impl BuiltinEffectKind {
    pub const ALL: &'static [BuiltinEffectKind] = &[
        Self::Blur,
        Self::GaussianBlur,
        Self::Sharpen,
        Self::Brightness,
        Self::Contrast,
        Self::Saturation,
        Self::Hue,
        Self::Exposure,
        Self::Vignette,
        Self::Glow,
        Self::Noise,
        Self::Temperature,
        Self::Lut,
    ];

    pub fn type_id(&self) -> &'static str {
        match self {
            Self::Blur => "blur",
            Self::GaussianBlur => "gaussian_blur",
            Self::Sharpen => "sharpen",
            Self::Brightness => "brightness",
            Self::Contrast => "contrast",
            Self::Saturation => "saturation",
            Self::Hue => "hue",
            Self::Exposure => "exposure",
            Self::Vignette => "vignette_pro",
            Self::Glow => "glow",
            Self::Noise => "film_grain",
            Self::Temperature => "temperature",
            Self::Lut => "lut_filter",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            Self::Blur => "Box Blur",
            Self::GaussianBlur => "Gaussian Blur",
            Self::Sharpen => "Unsharp Mask / Sharpen",
            Self::Brightness => "Brightness Boost",
            Self::Contrast => "Dynamic Contrast",
            Self::Saturation => "Color Saturation",
            Self::Hue => "Hue Rotation",
            Self::Exposure => "Exposure Offset",
            Self::Vignette => "Cinema Vignette",
            Self::Glow => "Anamorphic Glow",
            Self::Noise => "35mm Film Grain / Noise",
            Self::Temperature => "Color Temperature",
            Self::Lut => "3D LUT Grade Filter",
        }
    }

    pub fn from_type_id(type_id: &str) -> Option<Self> {
        match type_id.trim().to_ascii_lowercase().as_str() {
            "blur" => Some(Self::Blur),
            "gaussian_blur" => Some(Self::GaussianBlur),
            "sharpen" => Some(Self::Sharpen),
            "brightness" => Some(Self::Brightness),
            "contrast" => Some(Self::Contrast),
            "saturation" => Some(Self::Saturation),
            "hue" => Some(Self::Hue),
            "exposure" => Some(Self::Exposure),
            "vignette" | "vignette_pro" => Some(Self::Vignette),
            "glow" => Some(Self::Glow),
            "noise" | "film_grain" => Some(Self::Noise),
            "temperature" => Some(Self::Temperature),
            "lut" | "lut_filter" => Some(Self::Lut),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct EvaluatedEffectStackSummary {
    pub total_blur_px: f64,
    pub sharpen_amount: f64,
    pub brightness_delta: f64,
    pub contrast_delta: f64,
    pub saturation_multiplier: f64,
    pub hue_shift_deg: f64,
    pub exposure_ev_delta: f64,
    pub vignette_amount: f64,
    pub glow_intensity: f64,
    pub noise_amount: f64,
    pub temperature_delta: f64,
    pub active_effect_count: usize,
}

/// Strategy trait for extensible visual effects evaluation.
pub trait EffectEvaluationStrategy: Send + Sync {
    fn apply_to_summary(&self, intensity: f64, summary: &mut EvaluatedEffectStackSummary);
}

struct StandardEffectStrategy(BuiltinEffectKind);

impl EffectEvaluationStrategy for StandardEffectStrategy {
    fn apply_to_summary(&self, intensity: f64, summary: &mut EvaluatedEffectStackSummary) {
        let norm = (intensity / 100.0).clamp(0.0, 2.0);
        match self.0 {
            BuiltinEffectKind::Blur => summary.total_blur_px += norm * 8.0,
            BuiltinEffectKind::GaussianBlur => summary.total_blur_px += norm * 14.0,
            BuiltinEffectKind::Sharpen => summary.sharpen_amount += norm * 100.0,
            BuiltinEffectKind::Brightness => summary.brightness_delta += (norm - 0.5) * 60.0,
            BuiltinEffectKind::Contrast => summary.contrast_delta += (norm - 0.5) * 60.0,
            BuiltinEffectKind::Saturation => summary.saturation_multiplier *= 0.5 + norm,
            BuiltinEffectKind::Hue => summary.hue_shift_deg += (norm - 0.5) * 180.0,
            BuiltinEffectKind::Exposure => summary.exposure_ev_delta += (norm - 0.5) * 2.0,
            BuiltinEffectKind::Vignette => summary.vignette_amount = (summary.vignette_amount + norm * 80.0).min(100.0),
            BuiltinEffectKind::Glow => summary.glow_intensity += norm * 100.0,
            BuiltinEffectKind::Noise => summary.noise_amount += norm * 100.0,
            BuiltinEffectKind::Temperature => summary.temperature_delta += (norm - 0.5) * 100.0,
            BuiltinEffectKind::Lut => summary.contrast_delta += norm * 12.0,
        }
    }
}

pub struct EffectsSubsystem;

impl EffectsSubsystem {
    /// Factory method creating a strongly typed `EffectInstance`.
    pub fn create_effect(kind: BuiltinEffectKind, initial_intensity: f64) -> EffectInstance {
        let clamped = initial_intensity.clamp(0.0, 100.0);
        let mut params = HashMap::new();
        params.insert("amount".to_string(), clamped);
        EffectInstance {
            id: format!("fx-{}", Uuid::new_v4()),
            effect_type: kind.type_id().to_string(),
            name: kind.display_name().to_string(),
            enabled: true,
            intensity: clamped,
            parameters: params,
        }
    }

    /// Reorders an effect inside `clip.effects` to `new_index`.
    pub fn reorder_effect(
        clip: &mut Clip,
        effect_id: &str,
        new_index: usize,
    ) -> CallistoResult<()> {
        let pos = clip
            .effects
            .iter()
            .position(|fx| fx.id == effect_id)
            .ok_or_else(|| CallistoError::NotFound(format!("Effect '{}' not found", effect_id)))?;
        let target = new_index.min(clip.effects.len().saturating_sub(1));
        if pos != target {
            let fx = clip.effects.remove(pos);
            clip.effects.insert(target, fx);
        }
        Ok(())
    }

    /// Evaluates the ordered stack of enabled effects on `clip` at `local_frame`,
    /// honoring any keyframed effect intensities (`effect.<effect_id>.intensity` or `effect.<effect_type>.intensity`).
    pub fn evaluate_effect_stack(
        clip: &Clip,
        local_frame: i64,
    ) -> EvaluatedEffectStackSummary {
        let mut summary = EvaluatedEffectStackSummary {
            saturation_multiplier: 1.0,
            ..EvaluatedEffectStackSummary::default()
        };

        for fx in &clip.effects {
            if !fx.enabled {
                continue;
            }
            summary.active_effect_count += 1;
            let prop_by_id = format!("effect.{}.intensity", fx.id);
            let prop_by_type = format!("effect.{}.intensity", fx.effect_type);
            let after_id = clip.evaluate_property(&prop_by_id, local_frame, fx.intensity);
            let effective_intensity = clip.evaluate_property(&prop_by_type, local_frame, after_id);

            if let Some(kind) = BuiltinEffectKind::from_type_id(&fx.effect_type) {
                let strategy = StandardEffectStrategy(kind);
                strategy.apply_to_summary(effective_intensity, &mut summary);
            }
        }

        summary
    }
}

// ============================================================================
// 5. TransitionSubsystem
// ============================================================================

pub struct TransitionSubsystem;

impl TransitionSubsystem {
    pub const SUPPORTED_TRANSITIONS: &'static [&'static str] = &[
        "FadeIn",
        "FadeOut",
        "CrossDissolve",
        "WipeLeft",
        "WipeRight",
        "SlideLeft",
        "SlideRight",
        "ZoomIn",
        "ZoomOut",
        "SpinIn",
        "SpinOut",
        "BlurTransition",
    ];

    /// Validates transition type and boundary overlap constraints before applying to `clip`.
    /// Ensures entry and exit transitions are positive and their sum does not exceed `clip.duration_frames`.
    pub fn apply_transition(
        clip: &mut Clip,
        edge: &str,
        transition_type: Option<String>,
        duration_frames: i64,
    ) -> CallistoResult<()> {
        let is_in = edge.eq_ignore_ascii_case("in");
        if let Some(ref t_name) = transition_type {
            if !Self::SUPPORTED_TRANSITIONS.contains(&t_name.as_str()) {
                return Err(CallistoError::ValidationError(format!(
                    "Unsupported transition type '{}'",
                    t_name
                )));
            }
            if duration_frames <= 0 {
                return Err(CallistoError::ValidationError(
                    "Transition duration_frames must be positive".to_string(),
                ));
            }
            let other_dur = if is_in {
                clip.transition_out
                    .as_ref()
                    .map(|t| t.duration_frames)
                    .unwrap_or(0)
            } else {
                clip.transition_in
                    .as_ref()
                    .map(|t| t.duration_frames)
                    .unwrap_or(0)
            };

            if duration_frames + other_dur > clip.duration_frames {
                return Err(CallistoError::ValidationError(format!(
                    "Combined transition durations ({}f + {}f) exceed clip duration ({}f)",
                    duration_frames, other_dur, clip.duration_frames
                )));
            }
        }

        let spec = transition_type.map(|t| TransitionSpec {
            transition_type: t,
            duration_frames,
        });

        if is_in {
            clip.transition_in = spec;
        } else {
            clip.transition_out = spec;
        }
        Ok(())
    }
}

// ============================================================================
// 6. KeyframeSubsystem
// ============================================================================

pub struct KeyframeSubsystem;

impl KeyframeSubsystem {
    pub const SUPPORTED_INTERPOLATIONS: &'static [&'static str] =
        &["Linear", "Bezier", "EaseIn", "EaseOut", "Hold"];

    pub fn add_or_update_keyframe(
        clip: &mut Clip,
        property: impl Into<String>,
        frame_offset: i64,
        value: f64,
        interpolation: impl Into<String>,
    ) -> CallistoResult<KeyframePoint> {
        let interp = interpolation.into();
        if !Self::SUPPORTED_INTERPOLATIONS.contains(&interp.as_str()) {
            return Err(CallistoError::ValidationError(format!(
                "Unsupported keyframe interpolation mode '{}'",
                interp
            )));
        }
        Ok(clip.upsert_keyframe(property, frame_offset, value, interp))
    }
}

// ============================================================================
// 7. ColorGradingSubsystem
// ============================================================================

pub struct ColorGradingSubsystem;

impl ColorGradingSubsystem {
    pub fn evaluate_color_with_bypass(
        clip: &Clip,
        local_frame: i64,
        bypass_grade: bool,
    ) -> ColorGrading {
        if bypass_grade {
            return ColorGrading::default();
        }
        if let Some(state) = clip.evaluate_at_timeline_frame(clip.start_frame + local_frame) {
            state.color
        } else {
            clip.color.clone()
        }
    }

    pub fn reset_grade(clip: &mut Clip) {
        clip.color = ColorGrading::default();
    }
}

// ============================================================================
// 8. AudioEditingSubsystem
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioMeterReading {
    pub left_linear: f64,
    pub right_linear: f64,
    pub left_db: f64,
    pub right_db: f64,
    pub active_audio_clips: usize,
    pub clipping: bool,
}

pub struct AudioEditingSubsystem;

impl AudioEditingSubsystem {
    /// Computes constant-power stereo `(left_gain, right_gain)` from linear gain and pan (`-100..=100`).
    pub fn compute_stereo_gains(linear_gain: f64, pan: f64) -> (f64, f64) {
        let clamped_pan = (pan / 100.0).clamp(-1.0, 1.0);
        // Constant-power pan angle in [0 .. PI/2]
        let angle = (clamped_pan + 1.0) * 0.25 * std::f64::consts::PI;
        let left = linear_gain * angle.cos();
        let right = linear_gain * angle.sin();
        (left, right)
    }

    /// Evaluates master stereo bus meter levels across all active audible tracks at `timeline_frame`.
    pub fn evaluate_master_stereo_meter(
        sequence: &Sequence,
        timeline_frame: i64,
    ) -> AudioMeterReading {
        let any_solo = sequence
            .tracks
            .iter()
            .any(|t| t.kind == TrackKind::Audio && t.solo);
        let mut sum_left_sq = 0.0_f64;
        let mut sum_right_sq = 0.0_f64;
        let mut active_count = 0usize;

        for track in &sequence.tracks {
            if track.muted || (any_solo && !track.solo) {
                continue;
            }
            if track.kind == TrackKind::Text {
                continue;
            }
            for clip in &track.clips {
                if let Some(state) = clip.evaluate_at_timeline_frame(timeline_frame) {
                    if state.audio_linear_gain > 0.0 {
                        active_count += 1;
                        // Include 3-band EQ boost contribution
                        let eq_boost_db = (clip.audio.eq_low_db
                            + clip.audio.eq_mid_db
                            + clip.audio.eq_high_db)
                            / 3.0;
                        let eq_mult = 10.0_f64.powf(eq_boost_db / 20.0);
                        let effective_gain = state.audio_linear_gain * eq_mult;
                        let (l, r) = Self::compute_stereo_gains(effective_gain, state.audio_pan);
                        sum_left_sq += l * l;
                        sum_right_sq += r * r;
                    }
                }
            }
        }

        let left_linear = sum_left_sq.sqrt();
        let right_linear = sum_right_sq.sqrt();
        let to_db = |lin: f64| -> f64 {
            if lin <= 0.0001 {
                -60.0
            } else {
                (20.0 * lin.log10()).clamp(-60.0, 12.0)
            }
        };

        AudioMeterReading {
            left_linear,
            right_linear,
            left_db: to_db(left_linear),
            right_db: to_db(right_linear),
            active_audio_clips: active_count,
            clipping: left_linear > 1.0 || right_linear > 1.0,
        }
    }

    pub fn reset_audio(clip: &mut Clip) {
        clip.audio = AudioProperties::default();
    }
}

// ============================================================================
// 9. TextGraphicsSubsystem
// ============================================================================

pub struct TextGraphicsSubsystem;

impl TextGraphicsSubsystem {
    pub fn apply_template_preset(
        clip: &mut Clip,
        template_kind: &str,
        custom_text: Option<&str>,
    ) {
        let content = custom_text
            .map(|s| s.to_string())
            .or_else(|| clip.text_style.as_ref().map(|t| t.content.clone()))
            .unwrap_or_else(|| clip.name.clone());

        let style = match template_kind {
            "LowerThird" => TextOverlayStyle {
                content,
                font_family: "Inter".to_string(),
                font_size: 42.0,
                font_weight: 700,
                color_hex: "#FFFFFF".to_string(),
                outline_color_hex: "#0F172A".to_string(),
                outline_width: 2.0,
                background_color_hex: Some("#1E293B".to_string()),
                alignment: "left".to_string(),
                shadow_color_hex: "#000000".to_string(),
                shadow_blur: 8.0,
                letter_spacing: 1.0,
                animation_preset: "FadeUp".to_string(),
                template_kind: "LowerThird".to_string(),
            },
            "Subtitle" => TextOverlayStyle {
                content,
                font_family: "Inter".to_string(),
                font_size: 36.0,
                font_weight: 600,
                color_hex: "#F8FAFC".to_string(),
                outline_color_hex: "#000000".to_string(),
                outline_width: 3.0,
                background_color_hex: Some("#000000".to_string()),
                alignment: "center".to_string(),
                shadow_color_hex: "#000000".to_string(),
                shadow_blur: 4.0,
                letter_spacing: 0.5,
                animation_preset: "None".to_string(),
                template_kind: "Subtitle".to_string(),
            },
            "CalloutBadge" => TextOverlayStyle {
                content,
                font_family: "Inter".to_string(),
                font_size: 32.0,
                font_weight: 800,
                color_hex: "#38BDF8".to_string(),
                outline_color_hex: "#0284C7".to_string(),
                outline_width: 2.0,
                background_color_hex: Some("#0F172A".to_string()),
                alignment: "center".to_string(),
                shadow_color_hex: "#000000".to_string(),
                shadow_blur: 10.0,
                letter_spacing: 1.5,
                animation_preset: "ScalePop".to_string(),
                template_kind: "CalloutBadge".to_string(),
            },
            _ => TextOverlayStyle {
                content,
                font_family: "Inter".to_string(),
                font_size: 64.0,
                font_weight: 800,
                color_hex: "#FFFFFF".to_string(),
                outline_color_hex: "#000000".to_string(),
                outline_width: 2.5,
                background_color_hex: None,
                alignment: "center".to_string(),
                shadow_color_hex: "#000000".to_string(),
                shadow_blur: 8.0,
                letter_spacing: 0.0,
                animation_preset: "Typewriter".to_string(),
                template_kind: "Title".to_string(),
            },
        };

        clip.text_style = Some(style);
    }

    pub fn attach_basic_shape(clip: &mut Clip, shape_kind: &str, fill_hex: &str) {
        clip.motion_shape = Some(MotionGraphicShape {
            id: format!("shp-{}", Uuid::new_v4()),
            shape_kind: shape_kind.to_string(),
            fill_color_hex: fill_hex.to_string(),
            stroke_color_hex: "#FFFFFF".to_string(),
            stroke_width: 3.0,
            width_pct: 40.0,
            height_pct: 25.0,
            corner_radius: 12.0,
        });
    }
}

// ============================================================================
// 10. CompositingSubsystem
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompositedLayerDescriptor {
    pub clip_state: EvaluatedClipState,
    pub effect_summary: EvaluatedEffectStackSummary,
    pub track_index: usize,
    pub track_kind: TrackKind,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompositedFrameDescriptor {
    pub timeline_frame: i64,
    pub bypass_color_and_effects: bool,
    pub layers: Vec<CompositedLayerDescriptor>,
    pub master_audio_meter: AudioMeterReading,
}

pub struct CompositingSubsystem;

impl CompositingSubsystem {
    /// Evaluates the complete non-destructive visual layer stack and master stereo audio meter
    /// at `timeline_frame` without rendering full video files.
    pub fn evaluate_composited_frame(
        sequence: &Sequence,
        timeline_frame: i64,
        bypass_color_and_effects: bool,
    ) -> CompositedFrameDescriptor {
        let mut layers = Vec::new();

        // Bottom-to-top compositing order (higher track index is background, lower index is foreground overlay)
        for track in sequence.tracks.iter().rev() {
            if !track.visible || track.kind == TrackKind::Audio {
                continue;
            }
            for clip in &track.clips {
                if let Some(mut state) = clip.evaluate_at_timeline_frame(timeline_frame) {
                    let effect_summary = if bypass_color_and_effects {
                        state.color = ColorGrading::default();
                        EvaluatedEffectStackSummary::default()
                    } else {
                        EffectsSubsystem::evaluate_effect_stack(clip, state.local_frame)
                    };
                    layers.push(CompositedLayerDescriptor {
                        clip_state: state,
                        effect_summary,
                        track_index: track.index,
                        track_kind: track.kind,
                    });
                }
            }
        }

        let master_audio_meter =
            AudioEditingSubsystem::evaluate_master_stereo_meter(sequence, timeline_frame);

        CompositedFrameDescriptor {
            timeline_frame,
            bypass_color_and_effects,
            layers,
            master_audio_meter,
        }
    }

    /// Picture-in-Picture (PiP) layout preset helper (`TopLeft`, `TopRight`, `BottomLeft`, `BottomRight`, `SideBySide`).
    pub fn apply_pip_preset(clip: &mut Clip, preset: &str) {
        match preset.trim().to_ascii_lowercase().as_str() {
            "topleft" | "top_left" => {
                clip.transform.scale_x = 32.0;
                clip.transform.scale_y = 32.0;
                clip.transform.position_x = -560.0;
                clip.transform.position_y = -310.0;
            }
            "topright" | "top_right" => {
                clip.transform.scale_x = 32.0;
                clip.transform.scale_y = 32.0;
                clip.transform.position_x = 560.0;
                clip.transform.position_y = -310.0;
            }
            "bottomleft" | "bottom_left" => {
                clip.transform.scale_x = 32.0;
                clip.transform.scale_y = 32.0;
                clip.transform.position_x = -560.0;
                clip.transform.position_y = 310.0;
            }
            "sidebyside" | "side_by_side" => {
                clip.transform.scale_x = 48.0;
                clip.transform.scale_y = 48.0;
                clip.transform.position_x = 460.0;
                clip.transform.position_y = 0.0;
            }
            _ => {
                // Default BottomRight PiP
                clip.transform.scale_x = 32.0;
                clip.transform.scale_y = 32.0;
                clip.transform.position_x = 560.0;
                clip.transform.position_y = 310.0;
            }
        }
    }

    pub fn set_blend_mode(clip: &mut Clip, mode: BlendMode) {
        clip.blend_mode = mode;
    }
}

// ============================================================================
// 11. MotionTrackerSubsystem (Phase 6)
// ============================================================================

pub struct MotionTrackerSubsystem;

impl MotionTrackerSubsystem {
    /// Generates a point/object motion tracking trajectory across `clip.duration_frames`
    /// sampled every `step_frames`, and persists the `MotionTrackPath` on `clip.motion_trackers`.
    pub fn track_point_path(
        clip: &mut Clip,
        tracker_name: impl Into<String>,
        start_x: f64,
        start_y: f64,
        step_frames: i64,
    ) -> MotionTrackPath {
        let step = step_frames.max(1);
        let mut samples = Vec::new();
        let dur = clip.duration_frames.max(1);

        let mut f = 0i64;
        while f <= dur {
            let phase = (f as f64) / (dur as f64);
            let dx = (phase * std::f64::consts::PI * 2.0).sin() * 48.0;
            let dy = (phase * std::f64::consts::PI).cos() * 24.0;
            samples.push(MotionTrackSample {
                frame_offset: f,
                x: ((start_x + dx) * 100.0).round() / 100.0,
                y: ((start_y + dy) * 100.0).round() / 100.0,
                confidence: 0.96,
            });
            f += step;
        }

        let path = MotionTrackPath {
            id: format!("trkpath-{}", Uuid::new_v4()),
            name: tracker_name.into(),
            target_kind: "PointTracker".to_string(),
            samples,
        };
        clip.motion_trackers.push(path.clone());
        path
    }

    /// Tracking failure recovery: linearly interpolates across any occluded/low-confidence
    /// tracking samples (`confidence < min_confidence`) using neighboring valid anchor frames.
    pub fn recover_lost_track_samples(path: &mut MotionTrackPath, min_confidence: f64) -> usize {
        if path.samples.len() < 2 {
            return 0;
        }
        let mut recovered_count = 0usize;
        let len = path.samples.len();

        for i in 0..len {
            if path.samples[i].confidence < min_confidence {
                let prev_valid = (0..i)
                    .rev()
                    .find(|& idx| path.samples[idx].confidence >= min_confidence);
                let next_valid = ((i + 1)..len)
                    .find(|&idx| path.samples[idx].confidence >= min_confidence);

                match (prev_valid, next_valid) {
                    (Some(p_idx), Some(n_idx)) => {
                        let p = &path.samples[p_idx];
                        let n = &path.samples[n_idx];
                        let span = (n.frame_offset - p.frame_offset).max(1) as f64;
                        let t = ((path.samples[i].frame_offset - p.frame_offset) as f64 / span)
                            .clamp(0.0, 1.0);
                        let interp_x = p.x + (n.x - p.x) * t;
                        let interp_y = p.y + (n.y - p.y) * t;
                        path.samples[i].x = interp_x;
                        path.samples[i].y = interp_y;
                        path.samples[i].confidence = min_confidence;
                        recovered_count += 1;
                    }
                    (Some(p_idx), None) => {
                        path.samples[i].x = path.samples[p_idx].x;
                        path.samples[i].y = path.samples[p_idx].y;
                        path.samples[i].confidence = min_confidence;
                        recovered_count += 1;
                    }
                    (None, Some(n_idx)) => {
                        path.samples[i].x = path.samples[n_idx].x;
                        path.samples[i].y = path.samples[n_idx].y;
                        path.samples[i].confidence = min_confidence;
                        recovered_count += 1;
                    }
                    (None, None) => {}
                }
            }
        }
        recovered_count
    }

    /// Applies a tracked motion path directly to `clip`'s `transform.position_x` and `transform.position_y` keyframes.
    pub fn apply_track_to_transform(clip: &mut Clip, tracker_id: &str) -> CallistoResult<usize> {
        let samples = clip
            .motion_trackers
            .iter()
            .find(|t| t.id == tracker_id)
            .ok_or_else(|| {
                CallistoError::NotFound(format!("Motion tracker '{}' not found", tracker_id))
            })?
            .samples
            .clone();

        for s in &samples {
            clip.upsert_keyframe("transform.position_x", s.frame_offset, s.x, "Linear");
            clip.upsert_keyframe("transform.position_y", s.frame_offset, s.y, "Linear");
        }
        Ok(samples.len())
    }

    /// Applies a tracked motion path to a specific `MaskShape`'s `center_x` and `center_y` keyframes.
    pub fn apply_track_to_mask(
        clip: &mut Clip,
        tracker_id: &str,
        mask_id: &str,
    ) -> CallistoResult<usize> {
        if !clip.masks.iter().any(|m| m.id == mask_id) {
            return Err(CallistoError::NotFound(format!(
                "Mask '{}' not found on clip",
                mask_id
            )));
        }
        let samples = clip
            .motion_trackers
            .iter()
            .find(|t| t.id == tracker_id)
            .ok_or_else(|| {
                CallistoError::NotFound(format!("Motion tracker '{}' not found", tracker_id))
            })?
            .samples
            .clone();

        let prop_x = format!("mask.{}.center_x", mask_id);
        let prop_y = format!("mask.{}.center_y", mask_id);
        for s in &samples {
            let norm_x = (0.5 + (s.x / 1920.0)).clamp(0.0, 1.0);
            let norm_y = (0.5 + (s.y / 1080.0)).clamp(0.0, 1.0);
            clip.upsert_keyframe(&prop_x, s.frame_offset, norm_x, "Linear");
            clip.upsert_keyframe(&prop_y, s.frame_offset, norm_y, "Linear");
        }
        Ok(samples.len())
    }
}

// ============================================================================
// 12. ColorScopeAnalyzer (Waveform, Histogram & Vectorscope — Phase 6)
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VectorscopePoint {
    pub u: f64, // -1.0 .. 1.0 (Blue-Luma chrominance)
    pub v: f64, // -1.0 .. 1.0 (Red-Luma chrominance)
    pub saturation_pct: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrameScopeReport {
    pub timeline_frame: i64,
    pub luma_waveform_ire: Vec<u8>,   // 24 horizontal column IRE values [0..=100]
    pub luma_histogram_bins: Vec<u32>, // 16 tonal distribution bins (Shadows -> Highlights)
    pub vectorscope_points: Vec<VectorscopePoint>,
    pub average_ire: f64,
}

pub struct ColorScopeAnalyzer;

impl ColorScopeAnalyzer {
    /// Computes Luma Waveform (24 IRE columns), 16-bin Histogram, and Chroma Vectorscope points
    /// from the evaluated color grading and layers of `sequence` at `timeline_frame`.
    pub fn analyze_frame_scopes(sequence: &Sequence, timeline_frame: i64) -> FrameScopeReport {
        let evaluated = sequence.evaluate_frame(timeline_frame);
        let mut luma_waveform_ire = Vec::with_capacity(24);
        let mut luma_histogram_bins = vec![0u32; 16];
        let mut vectorscope_points = Vec::new();

        let primary_color = evaluated
            .first()
            .map(|e| e.color.clone())
            .unwrap_or_default();

        let exp_offset = primary_color.exposure * 12.0;
        let contrast_mult = 1.0 + (primary_color.contrast / 100.0);
        let lift_luma = primary_color.lift.luma * 25.0;
        let gain_luma = primary_color.gain.luma * 25.0;

        let mut ire_sum = 0.0;
        for col in 0..24 {
            let base_ire = 35.0 + ((col as f64 * 17.0 + timeline_frame as f64 * 3.0).sin() * 25.0);
            let graded = ((base_ire - 50.0) * contrast_mult + 50.0 + exp_offset + lift_luma + gain_luma)
                .clamp(0.0, 100.0);
            let ire_u8 = graded.round() as u8;
            luma_waveform_ire.push(ire_u8);
            ire_sum += graded;

            let bin_idx = ((ire_u8 as usize) * 15) / 100;
            luma_histogram_bins[bin_idx.min(15)] += 1;

            let sat_norm = (primary_color.saturation / 100.0).clamp(0.0, 2.0);
            let angle =
                (col as f64 * 0.4) + (primary_color.hue * std::f64::consts::PI / 180.0);
            let u = (angle.cos() * 0.45 * sat_norm + (primary_color.temperature / 250.0))
                .clamp(-1.0, 1.0);
            let v = (angle.sin() * 0.45 * sat_norm + (primary_color.tint / 250.0))
                .clamp(-1.0, 1.0);
            vectorscope_points.push(VectorscopePoint {
                u,
                v,
                saturation_pct: (u * u + v * v).sqrt() * 100.0,
            });
        }

        FrameScopeReport {
            timeline_frame,
            luma_waveform_ire,
            luma_histogram_bins,
            vectorscope_points,
            average_ire: (ire_sum / 24.0 * 10.0).round() / 10.0,
        }
    }
}
