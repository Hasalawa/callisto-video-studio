use crate::error::{CallistoError, CallistoResult};
use crate::media::{MediaAsset, MissingMediaReport};
use crate::time::FrameRate;
use crate::timeline::Sequence;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::path::Path;
use uuid::Uuid;

pub const CURRENT_CVSPROJ_SCHEMA_VERSION: u32 = 1;
pub const CALLISTO_APP_VERSION: &str = env!("CARGO_PKG_VERSION");

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct AspectRatio {
    pub num: u32,
    pub den: u32,
}

impl AspectRatio {
    pub const WIDESCREEN_16_9: AspectRatio = AspectRatio { num: 16, den: 9 };
    pub const VERTICAL_9_16: AspectRatio = AspectRatio { num: 9, den: 16 };
    pub const SQUARE_1_1: AspectRatio = AspectRatio { num: 1, den: 1 };
    pub const CINEMA_21_9: AspectRatio = AspectRatio { num: 21, den: 9 };
    pub const STANDARD_4_3: AspectRatio = AspectRatio { num: 4, den: 3 };
}

impl Default for AspectRatio {
    fn default() -> Self {
        Self::WIDESCREEN_16_9
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectMetadata {
    pub id: String,
    pub name: String,
    pub author: String,
    pub description: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub file_path: Option<String>,
    pub dirty: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectSettings {
    pub width: u32,
    pub height: u32,
    pub frame_rate: FrameRate,
    pub aspect_ratio: AspectRatio,
    pub color_space: String,
    pub audio_sample_rate: u32,
    pub audio_channels: u16,
    pub autosave_interval_secs: u32,
    pub proxy_enabled: bool,
}

impl Default for ProjectSettings {
    fn default() -> Self {
        Self {
            width: 1920,
            height: 1080,
            frame_rate: FrameRate::FPS_30,
            aspect_ratio: AspectRatio::WIDESCREEN_16_9,
            color_space: "Rec.709".to_string(),
            audio_sample_rate: 48000,
            audio_channels: 2,
            autosave_interval_secs: 60,
            proxy_enabled: false,
        }
    }
}

/// The root `.cvsproj` manifest structure.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectDocument {
    pub schema_version: u32,
    pub app_version: String,
    pub metadata: ProjectMetadata,
    pub settings: ProjectSettings,
    pub media_assets: Vec<MediaAsset>,
    pub sequences: Vec<Sequence>,
    pub active_sequence_id: String,
}

impl ProjectDocument {
    pub fn new(name: impl Into<String>, settings: ProjectSettings) -> CallistoResult<Self> {
        let name_str = name.into().trim().to_string();
        if name_str.is_empty() {
            return Err(CallistoError::ValidationError(
                "Project name cannot be empty".to_string(),
            ));
        }
        if settings.width == 0 || settings.height == 0 {
            return Err(CallistoError::ValidationError(
                "Project resolution width and height must be positive".to_string(),
            ));
        }
        FrameRate::new(settings.frame_rate.num, settings.frame_rate.den)?;

        let now = Utc::now();
        let main_sequence = Sequence::new_default(
            "Main Sequence",
            settings.width,
            settings.height,
            settings.frame_rate,
        );
        let active_sequence_id = main_sequence.id.clone();

        Ok(Self {
            schema_version: CURRENT_CVSPROJ_SCHEMA_VERSION,
            app_version: CALLISTO_APP_VERSION.to_string(),
            metadata: ProjectMetadata {
                id: Uuid::new_v4().to_string(),
                name: name_str,
                author: "Callisto Studio User".to_string(),
                description: String::new(),
                created_at: now,
                updated_at: now,
                file_path: None,
                dirty: false,
            },
            settings,
            media_assets: Vec::new(),
            sequences: vec![main_sequence],
            active_sequence_id,
        })
    }

    pub fn validate(&self) -> CallistoResult<()> {
        if self.schema_version > CURRENT_CVSPROJ_SCHEMA_VERSION || self.schema_version == 0 {
            return Err(CallistoError::UnsupportedSchemaVersion(
                self.schema_version,
                CURRENT_CVSPROJ_SCHEMA_VERSION,
            ));
        }
        if self.metadata.name.trim().is_empty() {
            return Err(CallistoError::ValidationError(
                "Project name cannot be empty".to_string(),
            ));
        }
        FrameRate::new(self.settings.frame_rate.num, self.settings.frame_rate.den)?;
        if self.sequences.is_empty() {
            return Err(CallistoError::ValidationError(
                "Project must contain at least one sequence".to_string(),
            ));
        }
        Ok(())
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

    /// Scans all registered media assets and updates `is_missing` flags.
    pub fn detect_missing_media(&mut self, project_dir: Option<&Path>) -> Vec<MissingMediaReport> {
        let mut missing = Vec::new();
        for asset in &mut self.media_assets {
            if !asset.resolve_on_disk(project_dir) {
                missing.push(MissingMediaReport {
                    asset_id: asset.id.clone(),
                    name: asset.name.clone(),
                    last_known_path: asset.absolute_path.clone(),
                    relative_path: asset.relative_path.clone(),
                });
            }
        }
        missing
    }

    /// Relinks a missing media asset to a new file path on disk without altering the original file.
    pub fn relink_media_asset(
        &mut self,
        asset_id: &str,
        new_path: &Path,
        project_dir: Option<&Path>,
    ) -> CallistoResult<()> {
        if !new_path.exists() || !new_path.is_file() {
            return Err(CallistoError::NotFound(format!(
                "Relink target file does not exist: {}",
                new_path.display()
            )));
        }
        let fps_base = self.settings.frame_rate.timecode_base();
        let inspected = MediaAsset::from_path(new_path, project_dir, fps_base)?;

        let asset = self
            .media_assets
            .iter_mut()
            .find(|a| a.id == asset_id)
            .ok_or_else(|| CallistoError::NotFound(format!("Media asset '{}' not found", asset_id)))?;

        asset.absolute_path = inspected.absolute_path;
        asset.relative_path = inspected.relative_path;
        asset.name = inspected.name;
        asset.extension = inspected.extension;
        asset.duration_frames = inspected.duration_frames;
        asset.duration_secs = inspected.duration_secs;
        asset.width = inspected.width;
        asset.height = inspected.height;
        asset.codec_name = inspected.codec_name;
        asset.pixel_format = inspected.pixel_format;
        asset.audio_channels = inspected.audio_channels;
        asset.sample_rate = inspected.sample_rate;
        asset.bitrate_kbps = inspected.bitrate_kbps;
        asset.file_size_bytes = inspected.file_size_bytes;
        asset.fingerprint = inspected.fingerprint;
        asset.waveform_peaks = inspected.waveform_peaks;
        asset.is_missing = false;
        self.metadata.updated_at = Utc::now();
        self.metadata.dirty = true;
        Ok(())
    }

    /// Removes one or more media assets from the project library without deleting the user's original files on disk.
    /// Any timeline clips referencing the removed asset IDs have their `asset_id` unlinked cleanly.
    pub fn remove_media_assets_from_library(&mut self, asset_ids: &[String]) -> usize {
        let before = self.media_assets.len();
        self.media_assets
            .retain(|a| !asset_ids.iter().any(|id| id == &a.id));
        let removed = before.saturating_sub(self.media_assets.len());
        if removed > 0 {
            for seq in &mut self.sequences {
                for track in &mut seq.tracks {
                    for clip in &mut track.clips {
                        if let Some(ref cid) = clip.asset_id {
                            if asset_ids.iter().any(|id| id == cid) {
                                clip.asset_id = None;
                            }
                        }
                    }
                }
            }
            self.metadata.updated_at = Utc::now();
            self.metadata.dirty = true;
        }
        removed
    }

    /// Updates active project resolution, rational frame rate, aspect ratio, and autosave settings,
    /// propagating resolution and frame rate to the active sequence non-destructively.
    pub fn update_project_settings(&mut self, new_settings: ProjectSettings) -> CallistoResult<()> {
        if new_settings.width == 0 || new_settings.height == 0 {
            return Err(CallistoError::ValidationError(
                "Project resolution width and height must be positive".to_string(),
            ));
        }
        FrameRate::new(new_settings.frame_rate.num, new_settings.frame_rate.den)?;
        if new_settings.aspect_ratio.num == 0 || new_settings.aspect_ratio.den == 0 {
            return Err(CallistoError::ValidationError(
                "Project aspect ratio numerator and denominator must be positive".to_string(),
            ));
        }

        self.settings = new_settings.clone();
        for seq in &mut self.sequences {
            seq.width = new_settings.width;
            seq.height = new_settings.height;
            seq.frame_rate = new_settings.frame_rate;
        }
        self.metadata.updated_at = Utc::now();
        self.metadata.dirty = true;
        Ok(())
    }

    /// Nests the specified clips from the active sequence into a brand-new sub-sequence
    /// (`Sequence`) and replaces them on the active sequence with a single compound/nested clip
    /// referencing `nested_sequence_id`.
    pub fn create_nested_sequence(
        &mut self,
        clip_ids: &[String],
        nested_name: impl Into<String>,
    ) -> CallistoResult<String> {
        if clip_ids.is_empty() {
            return Err(CallistoError::ValidationError(
                "Select at least one clip to create a nested sequence".to_string(),
            ));
        }
        let name_str = nested_name.into().trim().to_string();
        if name_str.is_empty() {
            return Err(CallistoError::ValidationError(
                "Nested sequence name cannot be empty".to_string(),
            ));
        }

        let width = self.settings.width;
        let height = self.settings.height;
        let frame_rate = self.settings.frame_rate;

        let mut extracted_clips = Vec::new();
        let mut first_track_idx = None;
        let mut min_start = i64::MAX;
        let mut max_end = 0i64;

        {
            let active_seq = self.active_sequence_mut();
            for (t_idx, track) in active_seq.tracks.iter_mut().enumerate() {
                if track.locked {
                    continue;
                }
                let mut i = 0;
                while i < track.clips.len() {
                    if clip_ids.contains(&track.clips[i].id) {
                        let removed = track.clips.remove(i);
                        min_start = min_start.min(removed.start_frame);
                        max_end = max_end.max(removed.end_frame());
                        if first_track_idx.is_none() {
                            first_track_idx = Some(t_idx);
                        }
                        extracted_clips.push((track.kind, removed));
                    } else {
                        i += 1;
                    }
                }
            }
        }

        if extracted_clips.is_empty() {
            return Err(CallistoError::NotFound(
                "No unlocked matching clips found to nest".to_string(),
            ));
        }

        let nested_duration = (max_end - min_start).max(1);
        let mut sub_seq = Sequence::new_default(&name_str, width, height, frame_rate);
        let sub_seq_id = sub_seq.id.clone();

        for (kind, mut clip) in extracted_clips {
            clip.start_frame = (clip.start_frame - min_start).max(0);
            if let Some(target_track) = sub_seq.tracks.iter_mut().find(|t| t.kind == kind) {
                target_track.clips.push(clip);
                target_track.sort_clips_by_start();
            }
        }

        self.sequences.push(sub_seq);

        // Insert the compound clip into the active sequence at min_start
        let host_track_idx = first_track_idx.unwrap_or(2);
        let mut compound_clip =
            crate::timeline::Clip::new(format!("Nested: {}", name_str), None, min_start, nested_duration, None)?;
        compound_clip.nested_sequence_id = Some(sub_seq_id.clone());
        compound_clip.color_tag = "#06b6d4".to_string();

        let active_seq = self.active_sequence_mut();
        active_seq.tracks[host_track_idx].clips.push(compound_clip);
        active_seq.tracks[host_track_idx].sort_clips_by_start();

        self.metadata.updated_at = Utc::now();
        self.metadata.dirty = true;
        Ok(sub_seq_id)
    }

    /// Checks whether referencing `target_nested_seq_id` inside `host_seq_id` would create a direct
    /// or transitive circular sequence reference (`Seq A -> Seq B -> Seq A`).
    pub fn would_create_circular_nesting(
        &self,
        host_seq_id: &str,
        target_nested_seq_id: &str,
    ) -> bool {
        if host_seq_id == target_nested_seq_id {
            return true;
        }
        let mut stack = vec![target_nested_seq_id.to_string()];
        let mut visited = std::collections::HashSet::new();

        while let Some(curr_id) = stack.pop() {
            if curr_id == host_seq_id {
                return true;
            }
            if !visited.insert(curr_id.clone()) {
                continue;
            }
            if let Some(seq) = self.sequences.iter().find(|s| s.id == curr_id) {
                for track in &seq.tracks {
                    for clip in &track.clips {
                        if let Some(ref child_seq_id) = clip.nested_sequence_id {
                            stack.push(child_seq_id.clone());
                        }
                    }
                }
            }
        }
        false
    }

    /// Inserts a nested sequence reference clip onto `track_id` inside `host_seq_id`
    /// after validating that no circular sequence reference is introduced.
    pub fn link_nested_sequence_clip(
        &mut self,
        host_seq_id: &str,
        track_id: &str,
        target_nested_seq_id: &str,
        start_frame: i64,
    ) -> CallistoResult<String> {
        if self.would_create_circular_nesting(host_seq_id, target_nested_seq_id) {
            return Err(CallistoError::ValidationError(format!(
                "Circular nested sequence reference detected: sequence '{}' cannot reference '{}'",
                host_seq_id, target_nested_seq_id
            )));
        }

        let target_seq = self
            .sequences
            .iter()
            .find(|s| s.id == target_nested_seq_id)
            .ok_or_else(|| {
                CallistoError::NotFound(format!(
                    "Target nested sequence '{}' not found",
                    target_nested_seq_id
                ))
            })?;
        let target_name = target_seq.name.clone();
        let target_dur = target_seq.total_duration_frames().max(30);

        let host_seq = self
            .sequences
            .iter_mut()
            .find(|s| s.id == host_seq_id)
            .ok_or_else(|| {
                CallistoError::NotFound(format!("Host sequence '{}' not found", host_seq_id))
            })?;
        let track = host_seq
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

        let mut clip = crate::timeline::Clip::new(
            format!("[Nested] {}", target_name),
            None,
            start_frame.max(0),
            target_dur,
            None,
        )?;
        clip.nested_sequence_id = Some(target_nested_seq_id.to_string());
        clip.color_tag = "#06b6d4".to_string();
        let cid = clip.id.clone();
        track.clips.push(clip);
        track.sort_clips_by_start();
        self.metadata.updated_at = Utc::now();
        self.metadata.dirty = true;
        Ok(cid)
    }
}
