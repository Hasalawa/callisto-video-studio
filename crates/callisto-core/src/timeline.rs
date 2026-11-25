use crate::error::{CallistoError, CallistoResult};
use crate::time::FrameRate;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TrackKind {
    Video,
    Audio,
    Text,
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
        }
    }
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
pub struct Clip {
    pub id: String,
    pub asset_id: Option<String>,
    pub name: String,
    pub start_frame: i64,
    pub duration_frames: i64,
    pub source_in_frame: i64,
    pub source_out_frame: i64,
    pub speed: f64,
    pub reverse: bool,
    pub transform: Transform2D,
    pub crop: CropRect,
    pub color: ColorGrading,
    pub audio: AudioProperties,
    pub text_style: Option<TextOverlayStyle>,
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
            name: name.into(),
            start_frame,
            duration_frames,
            source_in_frame: 0,
            source_out_frame: duration_frames,
            speed: 1.0,
            reverse: false,
            transform: Transform2D::default(),
            crop: CropRect::default(),
            color: ColorGrading::default(),
            audio: AudioProperties::default(),
            text_style,
            effects: Vec::new(),
            keyframes: Vec::new(),
            transition_in: None,
            transition_out: None,
            group_id: None,
            color_tag: "#3b82f6".to_string(),
        })
    }

    pub fn end_frame(&self) -> i64 {
        self.start_frame + self.duration_frames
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
        self.start_frame = new_start_frame;
        self.duration_frames = new_duration_frames;
        self.source_in_frame = (self.source_in_frame + delta_start).max(0);
        self.source_out_frame = self.source_in_frame + new_duration_frames;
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
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Sequence {
    pub id: String,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub frame_rate: FrameRate,
    pub tracks: Vec<Track>,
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
        // Default minimum timeline horizon of 30 seconds
        let min_horizon = self.frame_rate.timecode_base() * 30;
        max_clip_end.max(min_horizon)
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
}
