use crate::error::{CallistoError, CallistoResult};
use crate::time::{FrameRate, TimeRange, TimelinePosition};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use uuid::Uuid;

pub type Keyframe = KeyframePoint;
pub type Transition = TransitionSpec;

/// Strongly typed descriptor of a clip's underlying media or generator source.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum ClipSource {
    MediaAsset {
        asset_id: String,
        source_range: TimeRange,
    },
    NestedSequence {
        sequence_id: String,
        source_range: TimeRange,
    },
    GeneratedTitle {
        duration_frames: i64,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TrackKind {
    Video,
    Audio,
    Text,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BlendMode {
    Normal,
    Multiply,
    Screen,
    Overlay,
    Add,
    Darken,
    Lighten,
}

impl Default for BlendMode {
    fn default() -> Self {
        Self::Normal
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MotionTrackSample {
    pub frame_offset: i64,
    pub x: f64,
    pub y: f64,
    pub confidence: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MotionTrackPath {
    pub id: String,
    pub name: String,
    pub target_kind: String,
    pub samples: Vec<MotionTrackSample>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Transform2D {
    pub position_x: f64,
    pub position_y: f64,
    pub scale_x: f64,
    pub scale_y: f64,
    pub rotation_deg: f64,
    pub anchor_x: f64,
    pub anchor_y: f64,
    pub opacity: f64,
}

impl Default for Transform2D {
    fn default() -> Self {
        Self {
            position_x: 0.0,
            position_y: 0.0,
            scale_x: 100.0,
            scale_y: 100.0,
            rotation_deg: 0.0,
            anchor_x: 0.5,
            anchor_y: 0.5,
            opacity: 100.0,
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct CropRect {
    pub top: f64,
    pub bottom: f64,
    pub left: f64,
    pub right: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ColorWheelOffset {
    pub r: f64,
    pub g: f64,
    pub b: f64,
    pub luma: f64,
}

impl Default for ColorWheelOffset {
    fn default() -> Self {
        Self {
            r: 0.0,
            g: 0.0,
            b: 0.0,
            luma: 0.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RgbCurvePoint {
    pub input: f64,
    pub output: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ColorGrading {
    pub exposure: f64,
    pub contrast: f64,
    pub highlights: f64,
    pub shadows: f64,
    pub whites: f64,
    pub blacks: f64,
    pub temperature: f64,
    pub tint: f64,
    pub saturation: f64,
    pub hue: f64,
    pub vignette: f64,
    pub lut_path: Option<String>,
    #[serde(default)]
    pub lift: ColorWheelOffset,
    #[serde(default)]
    pub gamma: ColorWheelOffset,
    #[serde(default)]
    pub gain: ColorWheelOffset,
    #[serde(default)]
    pub rgb_curve_luma: Vec<RgbCurvePoint>,
}

impl Default for ColorGrading {
    fn default() -> Self {
        Self {
            exposure: 0.0,
            contrast: 0.0,
            highlights: 0.0,
            shadows: 0.0,
            whites: 0.0,
            blacks: 0.0,
            temperature: 0.0,
            tint: 0.0,
            saturation: 100.0,
            hue: 0.0,
            vignette: 0.0,
            lut_path: None,
            lift: ColorWheelOffset::default(),
            gamma: ColorWheelOffset::default(),
            gain: ColorWheelOffset::default(),
            rgb_curve_luma: vec![
                RgbCurvePoint {
                    input: 0.0,
                    output: 0.0,
                },
                RgbCurvePoint {
                    input: 0.5,
                    output: 0.5,
                },
                RgbCurvePoint {
                    input: 1.0,
                    output: 1.0,
                },
            ],
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum MaskShapeKind {
    Rectangle,
    Ellipse,
    Polygon,
}

impl Default for MaskShapeKind {
    fn default() -> Self {
        Self::Rectangle
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MaskShape {
    pub id: String,
    pub name: String,
    pub kind: MaskShapeKind,
    pub enabled: bool,
    pub inverted: bool,
    pub center_x: f64,
    pub center_y: f64,
    pub width_pct: f64,
    pub height_pct: f64,
    pub feather_px: f64,
    pub opacity_pct: f64,
    pub expansion_px: f64,
}

impl Default for MaskShape {
    fn default() -> Self {
        Self {
            id: format!("msk-{}", Uuid::new_v4()),
            name: "Mask 1".to_string(),
            kind: MaskShapeKind::Rectangle,
            enabled: true,
            inverted: false,
            center_x: 0.5,
            center_y: 0.5,
            width_pct: 65.0,
            height_pct: 65.0,
            feather_px: 12.0,
            opacity_pct: 100.0,
            expansion_px: 0.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChromaKeyConfig {
    pub enabled: bool,
    pub key_color_hex: String,
    pub similarity: f64,
    pub smoothness: f64,
    pub spill_suppression: f64,
    pub edge_feather_px: f64,
}

impl Default for ChromaKeyConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            key_color_hex: "#00FF00".to_string(),
            similarity: 35.0,
            smoothness: 15.0,
            spill_suppression: 40.0,
            edge_feather_px: 2.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpeedRampPoint {
    pub id: String,
    pub frame_offset: i64,
    pub speed_multiplier: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MotionGraphicShape {
    pub id: String,
    pub shape_kind: String,
    pub fill_color_hex: String,
    pub stroke_color_hex: String,
    pub stroke_width: f64,
    pub width_pct: f64,
    pub height_pct: f64,
    pub corner_radius: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioProperties {
    pub volume_db: f64,
    pub gain_db: f64,
    pub pan: f64,
    pub fade_in_frames: i64,
    pub fade_out_frames: i64,
    pub muted: bool,
    pub noise_reduction: bool,
    #[serde(default)]
    pub eq_low_db: f64,
    #[serde(default)]
    pub eq_mid_db: f64,
    #[serde(default)]
    pub eq_high_db: f64,
}

impl Default for AudioProperties {
    fn default() -> Self {
        Self {
            volume_db: 0.0,
            gain_db: 0.0,
            pan: 0.0,
            fade_in_frames: 0,
            fade_out_frames: 0,
            muted: false,
            noise_reduction: false,
            eq_low_db: 0.0,
            eq_mid_db: 0.0,
            eq_high_db: 0.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TextOverlayStyle {
    pub content: String,
    pub font_family: String,
    pub font_size: f64,
    pub font_weight: u16,
    pub color_hex: String,
    pub outline_color_hex: String,
    pub outline_width: f64,
    pub background_color_hex: Option<String>,
    pub alignment: String,
    #[serde(default = "default_shadow_color")]
    pub shadow_color_hex: String,
    #[serde(default = "default_shadow_blur")]
    pub shadow_blur: f64,
    #[serde(default)]
    pub letter_spacing: f64,
    #[serde(default = "default_text_animation")]
    pub animation_preset: String,
    #[serde(default = "default_template_kind")]
    pub template_kind: String,
}

fn default_shadow_color() -> String {
    "#000000".to_string()
}
fn default_shadow_blur() -> f64 {
    6.0
}
fn default_text_animation() -> String {
    "None".to_string()
}
fn default_template_kind() -> String {
    "Title".to_string()
}

impl Default for TextOverlayStyle {
    fn default() -> Self {
        Self {
            content: "Callisto Title".to_string(),
            font_family: "Inter".to_string(),
            font_size: 56.0,
            font_weight: 700,
            color_hex: "#FFFFFF".to_string(),
            outline_color_hex: "#000000".to_string(),
            outline_width: 2.0,
            background_color_hex: None,
            alignment: "center".to_string(),
            shadow_color_hex: "#000000".to_string(),
            shadow_blur: 6.0,
            letter_spacing: 0.0,
            animation_preset: "None".to_string(),
            template_kind: "Title".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EffectInstance {
    pub id: String,
    pub effect_type: String,
    pub name: String,
    pub enabled: bool,
    pub intensity: f64,
    #[serde(default)]
    pub parameters: HashMap<String, f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KeyframePoint {
    pub id: String,
    pub property: String,
    pub frame_offset: i64,
    pub value: f64,
    pub interpolation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransitionSpec {
    pub transition_type: String,
    pub duration_frames: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimelineMarker {
    pub id: String,
    pub frame: i64,
    pub label: String,
    pub color_hex: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapResult {
    pub snapped_frame: i64,
    pub did_snap: bool,
    pub snap_source: Option<String>,
}

/// The evaluated, keyframe-interpolated state of a clip at a specific timeline frame `F`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EvaluatedClipState {
    pub clip_id: String,
    pub local_frame: i64,
    pub source_frame: i64,
    pub effective_speed: f64,
    #[serde(default)]
    pub blend_mode: BlendMode,
    pub transform: Transform2D,
    pub crop: CropRect,
    pub color: ColorGrading,
    pub audio_linear_gain: f64,
    pub audio_pan: f64,
    pub transition_progress: Option<(String, f64)>,
    pub active_masks: Vec<MaskShape>,
    pub chroma_key: Option<ChromaKeyConfig>,
    pub nested_sequence_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Clip {
    pub id: String,
    pub asset_id: Option<String>,
    #[serde(default)]
    pub nested_sequence_id: Option<String>,
    pub name: String,
    pub start_frame: i64,
    pub duration_frames: i64,
    pub source_in_frame: i64,
    pub source_out_frame: i64,
    pub speed: f64,
    #[serde(default)]
    pub speed_ramp: Vec<SpeedRampPoint>,
    pub reverse: bool,
    #[serde(default)]
    pub freeze_frame: Option<i64>,
    #[serde(default)]
    pub blend_mode: BlendMode,
    pub transform: Transform2D,
    pub crop: CropRect,
    pub color: ColorGrading,
    pub audio: AudioProperties,
    pub text_style: Option<TextOverlayStyle>,
    #[serde(default)]
    pub masks: Vec<MaskShape>,
    #[serde(default)]
    pub chroma_key: Option<ChromaKeyConfig>,
    #[serde(default)]
    pub motion_shape: Option<MotionGraphicShape>,
    #[serde(default)]
    pub motion_trackers: Vec<MotionTrackPath>,
    pub effects: Vec<EffectInstance>,
    pub keyframes: Vec<KeyframePoint>,
    pub transition_in: Option<TransitionSpec>,
    pub transition_out: Option<TransitionSpec>,
    pub group_id: Option<String>,
    pub color_tag: String,
}

impl Clip {
    pub fn new(
        name: impl Into<String>,
        asset_id: Option<String>,
        start_frame: i64,
        duration_frames: i64,
        text_style: Option<TextOverlayStyle>,
    ) -> CallistoResult<Self> {
        if start_frame < 0 {
            return Err(CallistoError::ValidationError(
                "Clip start_frame cannot be negative".to_string(),
            ));
        }
        if duration_frames <= 0 {
            return Err(CallistoError::ValidationError(
                "Clip duration_frames must be positive".to_string(),
            ));
        }
        Ok(Self {
            id: Uuid::new_v4().to_string(),
            asset_id,
            nested_sequence_id: None,
            name: name.into(),
            start_frame,
            duration_frames,
            source_in_frame: 0,
            source_out_frame: duration_frames,
            speed: 1.0,
            speed_ramp: Vec::new(),
            reverse: false,
            freeze_frame: None,
            blend_mode: BlendMode::Normal,
            transform: Transform2D::default(),
            crop: CropRect::default(),
            color: ColorGrading::default(),
            audio: AudioProperties::default(),
            text_style,
            masks: Vec::new(),
            chroma_key: None,
            motion_shape: None,
            motion_trackers: Vec::new(),
            effects: Vec::new(),
            keyframes: Vec::new(),
            transition_in: None,
            transition_out: None,
            group_id: None,
            color_tag: "#3b82f6".to_string(),
        })
    }

    /// Evaluates the instantaneous speed multiplier at `local_frame` along a variable `speed_ramp` curve,
    /// falling back to `self.speed` when no ramp points exist.
    pub fn evaluate_speed_at_local_frame(&self, local_frame: i64) -> f64 {
        if self.speed_ramp.is_empty() {
            return self.speed.max(0.05);
        }
        let mut pts = self.speed_ramp.clone();
        pts.sort_by_key(|p| p.frame_offset);

        if local_frame <= pts[0].frame_offset {
            return pts[0].speed_multiplier.max(0.05);
        }
        let last = &pts[pts.len() - 1];
        if local_frame >= last.frame_offset {
            return last.speed_multiplier.max(0.05);
        }

        for pair in pts.windows(2) {
            let p0 = &pair[0];
            let p1 = &pair[1];
            if local_frame >= p0.frame_offset && local_frame <= p1.frame_offset {
                let span = (p1.frame_offset - p0.frame_offset).max(1) as f64;
                let t = ((local_frame - p0.frame_offset) as f64 / span).clamp(0.0, 1.0);
                let interp =
                    p0.speed_multiplier + (p1.speed_multiplier - p0.speed_multiplier) * t;
                return interp.max(0.05);
            }
        }
        self.speed.max(0.05)
    }

    /// Integrates the area under the variable `speed_ramp` curve from `0..local_frame`
    /// using trapezoidal integration to compute the exact source media frame offset.
    pub fn integrate_speed_ramp_frames(&self, local_frame: i64) -> i64 {
        if local_frame <= 0 {
            return 0;
        }
        if self.speed_ramp.is_empty() {
            return (local_frame as f64 * self.speed).round() as i64;
        }
        let mut accum = 0.0_f64;
        for f in 0..local_frame {
            let s0 = self.evaluate_speed_at_local_frame(f);
            let s1 = self.evaluate_speed_at_local_frame(f + 1);
            accum += 0.5 * (s0 + s1);
        }
        accum.round() as i64
    }

    pub fn end_frame(&self) -> i64 {
        self.start_frame + self.duration_frames
    }

    pub fn timeline_position(&self) -> TimelinePosition {
        TimelinePosition::clamped(self.start_frame)
    }

    pub fn timeline_range(&self) -> TimeRange {
        TimeRange {
            start: TimelinePosition::clamped(self.start_frame),
            duration_frames: self.duration_frames.max(1),
        }
    }

    pub fn source_range(&self) -> TimeRange {
        TimeRange {
            start: TimelinePosition::clamped(self.source_in_frame),
            duration_frames: (self.source_out_frame - self.source_in_frame).max(1),
        }
    }

    pub fn clip_source(&self) -> ClipSource {
        if let Some(ref seq_id) = self.nested_sequence_id {
            ClipSource::NestedSequence {
                sequence_id: seq_id.clone(),
                source_range: self.source_range(),
            }
        } else if let Some(ref aid) = self.asset_id {
            ClipSource::MediaAsset {
                asset_id: aid.clone(),
                source_range: self.source_range(),
            }
        } else {
            ClipSource::GeneratedTitle {
                duration_frames: self.duration_frames.max(1),
            }
        }
    }

    /// Evaluates a single keyframed property at `local_frame` (0..duration_frames),
    /// supporting `Linear`, `Bezier`, `EaseIn`, `EaseOut`, and `Hold` interpolation.
    pub fn evaluate_property(&self, property: &str, local_frame: i64, base_value: f64) -> f64 {
        let mut pts: Vec<&KeyframePoint> = self
            .keyframes
            .iter()
            .filter(|k| k.property == property)
            .collect();
        if pts.is_empty() {
            return base_value;
        }
        pts.sort_by_key(|k| k.frame_offset);

        if local_frame <= pts[0].frame_offset {
            return pts[0].value;
        }
        let last = pts[pts.len() - 1];
        if local_frame >= last.frame_offset {
            return last.value;
        }

        for pair in pts.windows(2) {
            let k0 = pair[0];
            let k1 = pair[1];
            if local_frame >= k0.frame_offset && local_frame <= k1.frame_offset {
                let span = (k1.frame_offset - k0.frame_offset).max(1) as f64;
                let t = ((local_frame - k0.frame_offset) as f64 / span).clamp(0.0, 1.0);
                let factor = match k0.interpolation.as_str() {
                    "Hold" => 0.0,
                    "EaseIn" => t * t,
                    "EaseOut" => 1.0 - (1.0 - t) * (1.0 - t),
                    "Bezier" => t * t * (3.0 - 2.0 * t), // Smoothstep cubic Hermite curve
                    _ => t,                              // Linear
                };
                return k0.value + (k1.value - k0.value) * factor;
            }
        }
        base_value
    }

    /// Evaluates the full non-destructive state of this clip at timeline frame `timeline_frame`,
    /// combining keyframe interpolation, speed/reverse/freeze-frame mapping, transitions, and audio fade envelopes.
    pub fn evaluate_at_timeline_frame(&self, timeline_frame: i64) -> Option<EvaluatedClipState> {
        if timeline_frame < self.start_frame || timeline_frame >= self.end_frame() {
            return None;
        }
        let local_frame = timeline_frame - self.start_frame;
        let effective_speed = self.evaluate_speed_at_local_frame(local_frame);
        let integrated_offset = self.integrate_speed_ramp_frames(local_frame);

        // 1. Compute source media frame considering speed/speed_ramp, reverse, and freeze_frame
        let source_frame = if let Some(frozen) = self.freeze_frame {
            frozen
        } else if self.reverse {
            (self.source_out_frame - integrated_offset).max(self.source_in_frame)
        } else {
            (self.source_in_frame + integrated_offset).min(self.source_out_frame)
        };

        // 2. Evaluate Transform2D with keyframe overrides
        let mut transform = Transform2D {
            position_x: self.evaluate_property(
                "transform.position_x",
                local_frame,
                self.transform.position_x,
            ),
            position_y: self.evaluate_property(
                "transform.position_y",
                local_frame,
                self.transform.position_y,
            ),
            scale_x: self.evaluate_property(
                "transform.scale_x",
                local_frame,
                self.transform.scale_x,
            ),
            scale_y: self.evaluate_property(
                "transform.scale_y",
                local_frame,
                self.transform.scale_y,
            ),
            rotation_deg: self.evaluate_property(
                "transform.rotation_deg",
                local_frame,
                self.transform.rotation_deg,
            ),
            anchor_x: self.transform.anchor_x,
            anchor_y: self.transform.anchor_y,
            opacity: self.evaluate_property(
                "transform.opacity",
                local_frame,
                self.transform.opacity,
            ),
        };

        // 3. Apply Transition In / Transition Out envelope to transform & opacity
        let mut transition_progress = None;
        if let Some(trans_in) = &self.transition_in {
            let dur = trans_in.duration_frames.max(1);
            if local_frame < dur {
                let p = (local_frame as f64 / dur as f64).clamp(0.0, 1.0);
                transition_progress = Some((trans_in.transition_type.clone(), p));
                match trans_in.transition_type.as_str() {
                    "FadeIn" | "CrossDissolve" | "BlurTransition" => {
                        transform.opacity *= p;
                    }
                    "ZoomIn" => {
                        transform.opacity *= p;
                        let zoom = 0.5 + 0.5 * p;
                        transform.scale_x *= zoom;
                        transform.scale_y *= zoom;
                    }
                    "SlideLeft" => {
                        transform.position_x += (1.0 - p) * -400.0;
                    }
                    "WipeLeft" | "WipeRight" => {
                        transform.opacity *= p;
                    }
                    "SpinIn" => {
                        transform.opacity *= p;
                        transform.rotation_deg += (1.0 - p) * -90.0;
                    }
                    _ => {}
                }
            }
        }
        let frames_from_end = self.duration_frames - local_frame;
        if let Some(trans_out) = &self.transition_out {
            let dur = trans_out.duration_frames.max(1);
            if frames_from_end <= dur {
                let p = (frames_from_end as f64 / dur as f64).clamp(0.0, 1.0);
                transition_progress = Some((trans_out.transition_type.clone(), p));
                match trans_out.transition_type.as_str() {
                    "FadeOut" | "CrossDissolve" | "BlurTransition" => {
                        transform.opacity *= p;
                    }
                    "ZoomOut" => {
                        transform.opacity *= p;
                        let zoom = 0.5 + 0.5 * p;
                        transform.scale_x *= zoom;
                        transform.scale_y *= zoom;
                    }
                    "SlideRight" => {
                        transform.position_x += (1.0 - p) * 400.0;
                    }
                    "WipeLeft" | "WipeRight" => {
                        transform.opacity *= p;
                    }
                    "SpinOut" => {
                        transform.opacity *= p;
                        transform.rotation_deg += (1.0 - p) * 90.0;
                    }
                    _ => {}
                }
            }
        }

        // 4. Evaluate ColorGrading with keyframe overrides
        let color = ColorGrading {
            exposure: self.evaluate_property("color.exposure", local_frame, self.color.exposure),
            contrast: self.evaluate_property("color.contrast", local_frame, self.color.contrast),
            highlights: self.evaluate_property(
                "color.highlights",
                local_frame,
                self.color.highlights,
            ),
            shadows: self.evaluate_property("color.shadows", local_frame, self.color.shadows),
            whites: self.color.whites,
            blacks: self.color.blacks,
            temperature: self.evaluate_property(
                "color.temperature",
                local_frame,
                self.color.temperature,
            ),
            tint: self.evaluate_property("color.tint", local_frame, self.color.tint),
            saturation: self.evaluate_property(
                "color.saturation",
                local_frame,
                self.color.saturation,
            ),
            hue: self.evaluate_property("color.hue", local_frame, self.color.hue),
            vignette: self.evaluate_property("color.vignette", local_frame, self.color.vignette),
            lut_path: self.color.lut_path.clone(),
            lift: self.color.lift.clone(),
            gamma: self.color.gamma.clone(),
            gain: self.color.gain.clone(),
            rgb_curve_luma: self.color.rgb_curve_luma.clone(),
        };

        // 5. Evaluate Audio linear gain (dB + fade-in + fade-out envelope)
        let audio_linear_gain = if self.audio.muted {
            0.0
        } else {
            let db = self.evaluate_property(
                "audio.volume_db",
                local_frame,
                self.audio.volume_db + self.audio.gain_db,
            );
            let mut linear = 10.0_f64.powf(db / 20.0);
            if self.audio.fade_in_frames > 0 && local_frame < self.audio.fade_in_frames {
                linear *= (local_frame as f64 / self.audio.fade_in_frames as f64).clamp(0.0, 1.0);
            }
            if self.audio.fade_out_frames > 0 && frames_from_end <= self.audio.fade_out_frames {
                linear *=
                    (frames_from_end as f64 / self.audio.fade_out_frames as f64).clamp(0.0, 1.0);
            }
            linear.clamp(0.0, 4.0)
        };

        let audio_pan = self
            .evaluate_property("audio.pan", local_frame, self.audio.pan)
            .clamp(-100.0, 100.0);

        // 6. Evaluate keyframed mask animations (center_x, center_y, width_pct, height_pct, feather_px)
        let active_masks: Vec<MaskShape> = self
            .masks
            .iter()
            .filter(|m| m.enabled)
            .map(|m| {
                let mut animated = m.clone();
                animated.center_x = self.evaluate_property(
                    &format!("mask.{}.center_x", m.id),
                    local_frame,
                    m.center_x,
                );
                animated.center_y = self.evaluate_property(
                    &format!("mask.{}.center_y", m.id),
                    local_frame,
                    m.center_y,
                );
                animated.width_pct = self.evaluate_property(
                    &format!("mask.{}.width_pct", m.id),
                    local_frame,
                    m.width_pct,
                );
                animated.height_pct = self.evaluate_property(
                    &format!("mask.{}.height_pct", m.id),
                    local_frame,
                    m.height_pct,
                );
                animated.feather_px = self.evaluate_property(
                    &format!("mask.{}.feather_px", m.id),
                    local_frame,
                    m.feather_px,
                );
                animated
            })
            .collect();

        Some(EvaluatedClipState {
            clip_id: self.id.clone(),
            local_frame,
            source_frame,
            effective_speed,
            blend_mode: self.blend_mode,
            transform,
            crop: self.crop.clone(),
            color,
            audio_linear_gain,
            audio_pan,
            transition_progress,
            active_masks,
            chroma_key: self.chroma_key.as_ref().filter(|ck| ck.enabled).cloned(),
            nested_sequence_id: self.nested_sequence_id.clone(),
        })
    }

    /// Inserts or updates a keyframe at `frame_offset` (relative to clip start).
    pub fn upsert_keyframe(
        &mut self,
        property: impl Into<String>,
        frame_offset: i64,
        value: f64,
        interpolation: impl Into<String>,
    ) -> KeyframePoint {
        let prop = property.into();
        let interp = interpolation.into();
        let clamped_offset = frame_offset.clamp(0, self.duration_frames);

        if let Some(existing) = self
            .keyframes
            .iter_mut()
            .find(|k| k.property == prop && k.frame_offset == clamped_offset)
        {
            existing.value = value;
            existing.interpolation = interp;
            return existing.clone();
        }

        let kf = KeyframePoint {
            id: format!("kf-{}", Uuid::new_v4()),
            property: prop,
            frame_offset: clamped_offset,
            value,
            interpolation: interp,
        };
        self.keyframes.push(kf.clone());
        self.keyframes.sort_by_key(|k| k.frame_offset);
        kf
    }

    pub fn remove_keyframe(&mut self, keyframe_id: &str) {
        self.keyframes.retain(|k| k.id != keyframe_id);
    }

    /// Non-destructively splits this clip at `split_frame` (in timeline coordinates),
    /// returning `(left_clip, right_clip)`.
    pub fn split_at(&self, split_frame: i64) -> CallistoResult<(Clip, Clip)> {
        if split_frame <= self.start_frame || split_frame >= self.end_frame() {
            return Err(CallistoError::ValidationError(format!(
                "Split frame {} must be strictly inside clip bounds [{}..{}]",
                split_frame,
                self.start_frame,
                self.end_frame()
            )));
        }

        let left_duration = split_frame - self.start_frame;
        let right_duration = self.duration_frames - left_duration;

        let mut left = self.clone();
        left.duration_frames = left_duration;
        left.source_out_frame = left.source_in_frame + left_duration;

        let mut right = self.clone();
        right.id = Uuid::new_v4().to_string();
        right.name = format!("{} (Part 2)", self.name);
        right.start_frame = split_frame;
        right.duration_frames = right_duration;
        right.source_in_frame = self.source_in_frame + left_duration;
        right.source_out_frame = right.source_in_frame + right_duration;

        Ok((left, right))
    }

    /// Non-destructively trims the clip to `[new_start_frame, new_start_frame + new_duration_frames]`.
    pub fn trim(&mut self, new_start_frame: i64, new_duration_frames: i64) -> CallistoResult<()> {
        if new_start_frame < 0 || new_duration_frames <= 0 {
            return Err(CallistoError::ValidationError(
                "Invalid trim bounds: start must be >= 0 and duration > 0".to_string(),
            ));
        }
        let delta_start = new_start_frame - self.start_frame;
        if self.source_in_frame + delta_start < 0 {
            return Err(CallistoError::ValidationError(
                "Cannot trim before source in-point frame 0".to_string(),
            ));
        }
        self.start_frame = new_start_frame;
        self.duration_frames = new_duration_frames;
        self.source_in_frame += delta_start;
        self.source_out_frame = self.source_in_frame + new_duration_frames;
        Ok(())
    }

    /// Non-destructively performs a slip edit: shifts `source_in_frame` and `source_out_frame`
    /// by `delta_frames` without changing the clip's timeline `start_frame` or `duration_frames`.
    pub fn slip(&mut self, delta_frames: i64, max_source_frames: Option<i64>) -> CallistoResult<()> {
        let next_in = self.source_in_frame + delta_frames;
        let next_out = self.source_out_frame + delta_frames;
        if next_in < 0 {
            return Err(CallistoError::ValidationError(
                "Slip edit cannot move source_in_frame below 0".to_string(),
            ));
        }
        if let Some(max_f) = max_source_frames {
            if next_out > max_f {
                return Err(CallistoError::ValidationError(format!(
                    "Slip edit exceeds media asset duration ({} frames)",
                    max_f
                )));
            }
        }
        self.source_in_frame = next_in;
        self.source_out_frame = next_out;
        Ok(())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Track {
    pub id: String,
    pub name: String,
    pub kind: TrackKind,
    pub index: usize,
    pub locked: bool,
    pub muted: bool,
    pub solo: bool,
    pub visible: bool,
    pub height_px: u32,
    pub clips: Vec<Clip>,
}

impl Track {
    pub fn new(name: impl Into<String>, kind: TrackKind, index: usize) -> Self {
        Self {
            id: Uuid::new_v4().to_string(),
            name: name.into(),
            kind,
            index,
            locked: false,
            muted: false,
            solo: false,
            visible: true,
            height_px: 64,
            clips: Vec::new(),
        }
    }

    pub fn sort_clips_by_start(&mut self) {
        self.clips.sort_by_key(|c| c.start_frame);
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Sequence {
    pub id: String,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub frame_rate: FrameRate,
    pub tracks: Vec<Track>,
    #[serde(default)]
    pub markers: Vec<TimelineMarker>,
}

impl Sequence {
    pub fn new_default(
        name: impl Into<String>,
        width: u32,
        height: u32,
        frame_rate: FrameRate,
    ) -> Self {
        let mut t1 = Track::new("Text 1", TrackKind::Text, 0);
        t1.height_px = 48;
        let v2 = Track::new("Video 2 (Overlay / PiP)", TrackKind::Video, 1);
        let v1 = Track::new("Video 1 (Primary)", TrackKind::Video, 2);
        let a1 = Track::new("Audio 1 (Dialogue)", TrackKind::Audio, 3);
        let a2 = Track::new("Audio 2 (Music / SFX)", TrackKind::Audio, 4);

        Self {
            id: Uuid::new_v4().to_string(),
            name: name.into(),
            width,
            height,
            frame_rate,
            tracks: vec![t1, v2, v1, a1, a2],
            markers: Vec::new(),
        }
    }

    pub fn total_duration_frames(&self) -> i64 {
        let max_clip_end = self
            .tracks
            .iter()
            .flat_map(|t| t.clips.iter())
            .map(|c| c.end_frame())
            .max()
            .unwrap_or(0);
        let min_horizon = self.frame_rate.timecode_base() * 30;
        max_clip_end.max(min_horizon)
    }

    /// Evaluates all active visible/audible clips across the sequence at `timeline_frame`.
    pub fn evaluate_frame(&self, timeline_frame: i64) -> Vec<EvaluatedClipState> {
        let any_solo = self.tracks.iter().any(|t| t.solo);
        let mut results = Vec::new();
        for track in &self.tracks {
            if track.kind == TrackKind::Audio {
                if track.muted || (any_solo && !track.solo) {
                    continue;
                }
            } else if !track.visible {
                continue;
            }
            for clip in &track.clips {
                if let Some(state) = clip.evaluate_at_timeline_frame(timeline_frame) {
                    results.push(state);
                }
            }
        }
        results
    }

    pub fn find_clip_mut(&mut self, clip_id: &str) -> CallistoResult<&mut Clip> {
        for track in &mut self.tracks {
            if let Some(pos) = track.clips.iter().position(|c| c.id == clip_id) {
                if track.locked {
                    return Err(CallistoError::ValidationError(format!(
                        "Track '{}' is locked",
                        track.name
                    )));
                }
                return Ok(&mut track.clips[pos]);
            }
        }
        Err(CallistoError::NotFound(format!("Clip '{}' not found", clip_id)))
    }

    pub fn compute_magnetic_snap(
        &self,
        candidate_frame: i64,
        playhead_frame: i64,
        threshold_frames: i64,
        ignore_clip_id: Option<&str>,
    ) -> SnapResult {
        let clamped_candidate = candidate_frame.max(0);
        let mut best_distance = threshold_frames + 1;
        let mut best_frame = clamped_candidate;
        let mut snap_source = None;

        if clamped_candidate <= threshold_frames {
            best_distance = clamped_candidate;
            best_frame = 0;
            snap_source = Some("Timeline Start (00:00:00:00)".to_string());
        }

        let dist_playhead = (clamped_candidate - playhead_frame).abs();
        if dist_playhead <= threshold_frames && dist_playhead < best_distance {
            best_distance = dist_playhead;
            best_frame = playhead_frame;
            snap_source = Some(format!("Playhead ({}f)", playhead_frame));
        }

        for marker in &self.markers {
            let dist = (clamped_candidate - marker.frame).abs();
            if dist <= threshold_frames && dist < best_distance {
                best_distance = dist;
                best_frame = marker.frame;
                snap_source = Some(format!("Marker '{}'", marker.label));
            }
        }

        for track in &self.tracks {
            for clip in &track.clips {
                if ignore_clip_id == Some(clip.id.as_str()) {
                    continue;
                }
                let dist_start = (clamped_candidate - clip.start_frame).abs();
                if dist_start <= threshold_frames && dist_start < best_distance {
                    best_distance = dist_start;
                    best_frame = clip.start_frame;
                    snap_source = Some(format!("Clip Start '{}'", clip.name));
                }
                let dist_end = (clamped_candidate - clip.end_frame()).abs();
                if dist_end <= threshold_frames && dist_end < best_distance {
                    best_distance = dist_end;
                    best_frame = clip.end_frame();
                    snap_source = Some(format!("Clip End '{}'", clip.name));
                }
            }
        }

        SnapResult {
            snapped_frame: best_frame,
            did_snap: snap_source.is_some(),
            snap_source,
        }
    }

    pub fn split_clip(&mut self, clip_id: &str, split_frame: i64) -> CallistoResult<()> {
        for track in &mut self.tracks {
            if let Some(pos) = track.clips.iter().position(|c| c.id == clip_id) {
                if track.locked {
                    return Err(CallistoError::ValidationError(format!(
                        "Track '{}' is locked",
                        track.name
                    )));
                }
                let clip = &track.clips[pos];
                let (left, right) = clip.split_at(split_frame)?;
                track.clips[pos] = left;
                track.clips.insert(pos + 1, right);
                return Ok(());
            }
        }
        Err(CallistoError::NotFound(format!("Clip '{}' not found", clip_id)))
    }

    pub fn move_clip(
        &mut self,
        clip_id: &str,
        target_track_id: Option<&str>,
        new_start_frame: i64,
    ) -> CallistoResult<()> {
        if new_start_frame < 0 {
            return Err(CallistoError::ValidationError(
                "Clip start_frame cannot be negative".to_string(),
            ));
        }

        let mut source_track_idx = None;
        let mut clip_idx = None;
        for (t_idx, track) in self.tracks.iter().enumerate() {
            if let Some(c_idx) = track.clips.iter().position(|c| c.id == clip_id) {
                if track.locked {
                    return Err(CallistoError::ValidationError(format!(
                        "Source track '{}' is locked",
                        track.name
                    )));
                }
                source_track_idx = Some(t_idx);
                clip_idx = Some(c_idx);
                break;
            }
        }

        let s_idx = source_track_idx
            .ok_or_else(|| CallistoError::NotFound(format!("Clip '{}' not found", clip_id)))?;
        let c_idx = clip_idx.unwrap();

        let old_start = self.tracks[s_idx].clips[c_idx].start_frame;
        let delta_frames = new_start_frame - old_start;
        let group_id = self.tracks[s_idx].clips[c_idx].group_id.clone();

        let dest_idx = if let Some(target_id) = target_track_id {
            let idx = self
                .tracks
                .iter()
                .position(|t| t.id == target_id)
                .ok_or_else(|| {
                    CallistoError::NotFound(format!("Target track '{}' not found", target_id))
                })?;
            if self.tracks[idx].locked {
                return Err(CallistoError::ValidationError(format!(
                    "Target track '{}' is locked",
                    self.tracks[idx].name
                )));
            }
            idx
        } else {
            s_idx
        };

        if s_idx == dest_idx {
            self.tracks[s_idx].clips[c_idx].start_frame = new_start_frame;
            self.tracks[s_idx].sort_clips_by_start();
        } else {
            let mut moved_clip = self.tracks[s_idx].clips.remove(c_idx);
            moved_clip.start_frame = new_start_frame;
            self.tracks[dest_idx].clips.push(moved_clip);
            self.tracks[dest_idx].sort_clips_by_start();
        }

        if let Some(gid) = group_id {
            if delta_frames != 0 {
                for track in &mut self.tracks {
                    if track.locked {
                        continue;
                    }
                    for clip in &mut track.clips {
                        if clip.id != clip_id && clip.group_id.as_deref() == Some(gid.as_str()) {
                            clip.start_frame = (clip.start_frame + delta_frames).max(0);
                        }
                    }
                    track.sort_clips_by_start();
                }
            }
        }

        Ok(())
    }

    pub fn trim_clip(
        &mut self,
        clip_id: &str,
        new_start_frame: i64,
        new_duration_frames: i64,
    ) -> CallistoResult<()> {
        for track in &mut self.tracks {
            if let Some(clip) = track.clips.iter_mut().find(|c| c.id == clip_id) {
                if track.locked {
                    return Err(CallistoError::ValidationError(format!(
                        "Track '{}' is locked",
                        track.name
                    )));
                }
                clip.trim(new_start_frame, new_duration_frames)?;
                track.sort_clips_by_start();
                return Ok(());
            }
        }
        Err(CallistoError::NotFound(format!("Clip '{}' not found", clip_id)))
    }

    pub fn slip_clip(
        &mut self,
        clip_id: &str,
        delta_frames: i64,
        max_source_frames: Option<i64>,
    ) -> CallistoResult<()> {
        for track in &mut self.tracks {
            if let Some(clip) = track.clips.iter_mut().find(|c| c.id == clip_id) {
                if track.locked {
                    return Err(CallistoError::ValidationError(format!(
                        "Track '{}' is locked",
                        track.name
                    )));
                }
                clip.slip(delta_frames, max_source_frames)?;
                return Ok(());
            }
        }
        Err(CallistoError::NotFound(format!("Clip '{}' not found", clip_id)))
    }

    pub fn roll_edit_clips(
        &mut self,
        left_clip_id: &str,
        right_clip_id: &str,
        delta_frames: i64,
    ) -> CallistoResult<()> {
        if delta_frames == 0 {
            return Ok(());
        }
        for track in &mut self.tracks {
            let left_pos = track.clips.iter().position(|c| c.id == left_clip_id);
            let right_pos = track.clips.iter().position(|c| c.id == right_clip_id);
            if let (Some(li), Some(ri)) = (left_pos, right_pos) {
                if track.locked {
                    return Err(CallistoError::ValidationError(format!(
                        "Track '{}' is locked",
                        track.name
                    )));
                }
                let new_left_dur = track.clips[li].duration_frames + delta_frames;
                let new_right_start = track.clips[ri].start_frame + delta_frames;
                let new_right_dur = track.clips[ri].duration_frames - delta_frames;

                if new_left_dur <= 0 || new_right_dur <= 0 || new_right_start < 0 {
                    return Err(CallistoError::ValidationError(
                        "Roll edit delta exceeds adjacent clip duration bounds".to_string(),
                    ));
                }
                if track.clips[ri].source_in_frame + delta_frames < 0 {
                    return Err(CallistoError::ValidationError(
                        "Roll edit cannot move right clip source_in_frame below 0".to_string(),
                    ));
                }

                track.clips[li].duration_frames = new_left_dur;
                track.clips[li].source_out_frame += delta_frames;

                track.clips[ri].start_frame = new_right_start;
                track.clips[ri].duration_frames = new_right_dur;
                track.clips[ri].source_in_frame += delta_frames;
                return Ok(());
            }
        }
        Err(CallistoError::NotFound(
            "Adjacent clips for roll edit not found on the same track".to_string(),
        ))
    }

    pub fn ripple_delete_clip(&mut self, clip_id: &str) -> CallistoResult<()> {
        for track in &mut self.tracks {
            if let Some(pos) = track.clips.iter().position(|c| c.id == clip_id) {
                if track.locked {
                    return Err(CallistoError::ValidationError(format!(
                        "Track '{}' is locked",
                        track.name
                    )));
                }
                let removed = track.clips.remove(pos);
                let removed_start = removed.start_frame;
                let shift = removed.duration_frames;

                for clip in &mut track.clips {
                    if clip.start_frame >= removed_start {
                        clip.start_frame = (clip.start_frame - shift).max(removed_start);
                    }
                }
                track.sort_clips_by_start();
                return Ok(());
            }
        }
        Err(CallistoError::NotFound(format!("Clip '{}' not found", clip_id)))
    }

    pub fn group_clips(&mut self, clip_ids: &[String]) -> CallistoResult<String> {
        if clip_ids.len() < 2 {
            return Err(CallistoError::ValidationError(
                "At least 2 clips are required to create a clip group".to_string(),
            ));
        }
        let group_id = format!("grp-{}", Uuid::new_v4());
        let mut matched = 0usize;

        for track in &mut self.tracks {
            for clip in &mut track.clips {
                if clip_ids.contains(&clip.id) {
                    clip.group_id = Some(group_id.clone());
                    matched += 1;
                }
            }
        }

        if matched == 0 {
            return Err(CallistoError::NotFound(
                "No matching clips found to group".to_string(),
            ));
        }
        Ok(group_id)
    }

    pub fn ungroup_clips(&mut self, group_id: &str) {
        for track in &mut self.tracks {
            for clip in &mut track.clips {
                if clip.group_id.as_deref() == Some(group_id) {
                    clip.group_id = None;
                }
            }
        }
    }

    pub fn add_marker(
        &mut self,
        frame: i64,
        label: impl Into<String>,
        color_hex: impl Into<String>,
    ) -> TimelineMarker {
        let marker = TimelineMarker {
            id: format!("mkr-{}", Uuid::new_v4()),
            frame: frame.max(0),
            label: label.into(),
            color_hex: color_hex.into(),
        };
        self.markers.push(marker.clone());
        self.markers.sort_by_key(|m| m.frame);
        marker
    }

    // ========================================================================
    // Phase 3 Complete Track Management & Clip Operations
    // ========================================================================

    pub fn add_track(&mut self, kind: TrackKind, name: Option<String>) -> Track {
        let index = self.tracks.len();
        let track_name = name
            .map(|n| n.trim().to_string())
            .filter(|n| !n.is_empty())
            .unwrap_or_else(|| format!("{:?} {}", kind, index + 1));
        let track = Track::new(track_name, kind, index);
        self.tracks.push(track.clone());
        track
    }

    pub fn delete_track(&mut self, track_id: &str) -> CallistoResult<()> {
        if self.tracks.len() <= 1 {
            return Err(CallistoError::ValidationError(
                "Cannot delete the last remaining track in a sequence".to_string(),
            ));
        }
        let pos = self
            .tracks
            .iter()
            .position(|t| t.id == track_id)
            .ok_or_else(|| CallistoError::NotFound(format!("Track '{}' not found", track_id)))?;
        if self.tracks[pos].locked {
            return Err(CallistoError::ValidationError(format!(
                "Track '{}' is locked and cannot be deleted",
                self.tracks[pos].name
            )));
        }
        self.tracks.remove(pos);
        for (idx, trk) in self.tracks.iter_mut().enumerate() {
            trk.index = idx;
        }
        Ok(())
    }

    pub fn rename_track(&mut self, track_id: &str, new_name: impl Into<String>) -> CallistoResult<()> {
        let trimmed = new_name.into().trim().to_string();
        if trimmed.is_empty() {
            return Err(CallistoError::ValidationError(
                "Track name cannot be empty".to_string(),
            ));
        }
        let track = self
            .tracks
            .iter_mut()
            .find(|t| t.id == track_id)
            .ok_or_else(|| CallistoError::NotFound(format!("Track '{}' not found", track_id)))?;
        track.name = trimmed;
        Ok(())
    }

    pub fn reorder_track(&mut self, track_id: &str, new_index: usize) -> CallistoResult<()> {
        let pos = self
            .tracks
            .iter()
            .position(|t| t.id == track_id)
            .ok_or_else(|| CallistoError::NotFound(format!("Track '{}' not found", track_id)))?;
        let target_idx = new_index.min(self.tracks.len().saturating_sub(1));
        if pos != target_idx {
            let track = self.tracks.remove(pos);
            self.tracks.insert(target_idx, track);
            for (idx, trk) in self.tracks.iter_mut().enumerate() {
                trk.index = idx;
            }
        }
        Ok(())
    }

    pub fn set_track_flags(
        &mut self,
        track_id: &str,
        locked: Option<bool>,
        muted: Option<bool>,
        solo: Option<bool>,
        visible: Option<bool>,
    ) -> CallistoResult<()> {
        let track = self
            .tracks
            .iter_mut()
            .find(|t| t.id == track_id)
            .ok_or_else(|| CallistoError::NotFound(format!("Track '{}' not found", track_id)))?;
        if let Some(l) = locked {
            track.locked = l;
        }
        if let Some(m) = muted {
            track.muted = m;
        }
        if let Some(s) = solo {
            track.solo = s;
        }
        if let Some(v) = visible {
            track.visible = v;
        }
        Ok(())
    }

    /// Standard non-ripple lift delete of a clip.
    pub fn delete_clip(&mut self, clip_id: &str) -> CallistoResult<()> {
        for track in &mut self.tracks {
            if let Some(pos) = track.clips.iter().position(|c| c.id == clip_id) {
                if track.locked {
                    return Err(CallistoError::ValidationError(format!(
                        "Track '{}' is locked",
                        track.name
                    )));
                }
                track.clips.remove(pos);
                return Ok(());
            }
        }
        Err(CallistoError::NotFound(format!("Clip '{}' not found", clip_id)))
    }

    /// Duplicates a clip immediately after its end frame on the same track.
    pub fn duplicate_clip(&mut self, clip_id: &str) -> CallistoResult<Clip> {
        for track in &mut self.tracks {
            if let Some(pos) = track.clips.iter().position(|c| c.id == clip_id) {
                if track.locked {
                    return Err(CallistoError::ValidationError(format!(
                        "Track '{}' is locked",
                        track.name
                    )));
                }
                let mut cloned = track.clips[pos].clone();
                cloned.id = Uuid::new_v4().to_string();
                cloned.name = format!("{} (Copy)", cloned.name);
                cloned.start_frame = track.clips[pos].end_frame();
                let returned = cloned.clone();
                track.clips.insert(pos + 1, cloned);
                track.sort_clips_by_start();
                return Ok(returned);
            }
        }
        Err(CallistoError::NotFound(format!("Clip '{}' not found", clip_id)))
    }

    /// Insert Editing (Ripple Insert):
    /// Places `new_clip` at `insert_frame` on `track_id`. If an existing clip spans `insert_frame`,
    /// splits that clip at `insert_frame` first, then ripples all clips at or after `insert_frame`
    /// right by `new_clip.duration_frames`.
    pub fn insert_clip_ripple(
        &mut self,
        track_id: &str,
        mut new_clip: Clip,
        insert_frame: i64,
    ) -> CallistoResult<Clip> {
        let clamped_insert = insert_frame.max(0);
        let track = self
            .tracks
            .iter_mut()
            .find(|t| t.id == track_id)
            .ok_or_else(|| CallistoError::NotFound(format!("Track '{}' not found", track_id)))?;
        if track.locked {
            return Err(CallistoError::ValidationError(format!(
                "Track '{}' is locked",
                track.name
            )));
        }

        // If an existing clip strictly straddles `clamped_insert`, split it first
        if let Some(straddling_pos) = track
            .clips
            .iter()
            .position(|c| c.start_frame < clamped_insert && c.end_frame() > clamped_insert)
        {
            let (left, right) = track.clips[straddling_pos].split_at(clamped_insert)?;
            track.clips[straddling_pos] = left;
            track.clips.insert(straddling_pos + 1, right);
        }

        let shift = new_clip.duration_frames;
        for clip in &mut track.clips {
            if clip.start_frame >= clamped_insert {
                clip.start_frame += shift;
            }
        }

        new_clip.start_frame = clamped_insert;
        let returned = new_clip.clone();
        track.clips.push(new_clip);
        track.sort_clips_by_start();
        Ok(returned)
    }
}

/// Top-level `Timeline` domain aggregate managing multi-sequence timelines and active sequence routing.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Timeline {
    pub sequences: Vec<Sequence>,
    pub active_sequence_id: String,
}

impl Timeline {
    pub fn new(primary_sequence: Sequence) -> Self {
        let active_sequence_id = primary_sequence.id.clone();
        Self {
            sequences: vec![primary_sequence],
            active_sequence_id,
        }
    }

    pub fn active_sequence(&self) -> &Sequence {
        self.sequences
            .iter()
            .find(|s| s.id == self.active_sequence_id)
            .unwrap_or(&self.sequences[0])
    }

    pub fn active_sequence_mut(&mut self) -> &mut Sequence {
        let id = self.active_sequence_id.clone();
        if self.sequences.iter().any(|s| s.id == id) {
            self.sequences.iter_mut().find(|s| s.id == id).unwrap()
        } else {
            &mut self.sequences[0]
        }
    }
}
