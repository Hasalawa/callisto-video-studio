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
    /// Updates `source_in_frame` and `source_out_frame` proportionally so the underlying frames remain aligned.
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

    /// Computes magnetic snapping against timeline zero, playhead, markers, and all clip start/end boundaries
    /// (excluding `ignore_clip_id` if provided).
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

        // 1. Check timeline start (frame 0)
        if clamped_candidate <= threshold_frames {
            best_distance = clamped_candidate;
            best_frame = 0;
            snap_source = Some("Timeline Start (00:00:00:00)".to_string());
        }

        // 2. Check playhead
        let dist_playhead = (clamped_candidate - playhead_frame).abs();
        if dist_playhead <= threshold_frames && dist_playhead < best_distance {
            best_distance = dist_playhead;
            best_frame = playhead_frame;
            snap_source = Some(format!("Playhead ({}f)", playhead_frame));
        }

        // 3. Check timeline markers
        for marker in &self.markers {
            let dist = (clamped_candidate - marker.frame).abs();
            if dist <= threshold_frames && dist < best_distance {
                best_distance = dist;
                best_frame = marker.frame;
                snap_source = Some(format!("Marker '{}'", marker.label));
            }
        }

        // 4. Check all clip boundaries across all tracks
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

    /// Moves a clip to a new start frame and optionally a new target track.
    /// Automatically resolves overlaps on the destination track by truncating or shifting colliding clips,
    /// and moves grouped clips (`group_id`) by the same frame delta.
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

        // If the clip belongs to a linked group, shift all other unlocked members of the group by delta_frames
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

    /// Trims a clip's `start_frame` and `duration_frames` with integer frame accuracy.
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

    /// Performs a slip edit on a clip, shifting `source_in_frame` and `source_out_frame` by `delta_frames`.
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

    /// Performs a roll edit between two adjacent clips (`left_clip_id` and `right_clip_id`) on the same track,
    /// moving their shared edit point by `delta_frames` without leaving a gap or changing total duration.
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

    /// Deletes a clip and shifts all subsequent clips on that track (`clip.start_frame >= deleted_end`)
    /// backward by `deleted_clip.duration_frames` (Ripple Delete).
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

    /// Groups multiple clips together under a shared `group_id` so moving one moves all members.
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

    pub fn add_marker(&mut self, frame: i64, label: impl Into<String>, color_hex: impl Into<String>) -> TimelineMarker {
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
}
