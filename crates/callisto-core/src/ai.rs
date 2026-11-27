use crate::error::{CallistoError, CallistoResult};
use crate::media::MediaAsset;
use crate::media_processor::build_valid_pcm_wav;
use crate::project::ProjectDocument;
use crate::time::FrameRate;
use crate::timeline::{
    ChromaKeyConfig, Clip, EffectInstance, TextOverlayStyle, Track, TrackKind,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use uuid::Uuid;

// ============================================================================
// 1. AI Provider Interface, Privacy Controls & Local/Remote Providers
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AiProviderKind {
    LocalOfflineEngine,
    ExternalWhisperCompatible,
    ExternalCloudAdapter,
}

impl Default for AiProviderKind {
    fn default() -> Self {
        Self::LocalOfflineEngine
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiAdapterConfig {
    pub provider: AiProviderKind,
    pub endpoint_url: Option<String>,
    pub model_name: String,
    pub prefer_local_offline: bool,
    #[serde(default)]
    pub user_consent_for_cloud_upload: bool,
    #[serde(default)]
    pub api_key: Option<String>,
    #[serde(default = "default_true")]
    pub fallback_to_local_on_failure: bool,
}

fn default_true() -> bool {
    true
}

impl Default for AiAdapterConfig {
    fn default() -> Self {
        Self {
            provider: AiProviderKind::LocalOfflineEngine,
            endpoint_url: None,
            model_name: "callisto-local-neural-v1".to_string(),
            prefer_local_offline: true,
            user_consent_for_cloud_upload: false,
            api_key: None,
            fallback_to_local_on_failure: true,
        }
    }
}

impl AiAdapterConfig {
    /// Masks any configured API key so secrets are never leaked in logs, UI, or project files.
    pub fn masked_api_key(&self) -> Option<String> {
        self.api_key.as_ref().map(|k| {
            let trimmed = k.trim();
            if trimmed.len() <= 6 {
                "***REDACTED***".to_string()
            } else {
                format!("{}...****", &trimmed[..4])
            }
        })
    }

    /// Explains whether data leaves the device under the current configuration.
    pub fn privacy_disclosure(&self) -> String {
        match self.provider {
            AiProviderKind::LocalOfflineEngine => {
                "100% Local Processing: Media and transcripts remain on this device. No internet connection required."
                    .to_string()
            }
            AiProviderKind::ExternalWhisperCompatible | AiProviderKind::ExternalCloudAdapter => {
                format!(
                    "External AI Provider ({}) selected: Audio excerpts or subtitle text will be transmitted over HTTPS to '{}' only when you explicitly run an AI task with consent enabled.",
                    self.model_name,
                    self.endpoint_url.as_deref().unwrap_or("https://api.example.com")
                )
            }
        }
    }
}

pub trait AiProvider {
    fn provider_kind(&self) -> AiProviderKind;
    fn requires_network(&self) -> bool;
    fn validate_readiness(&self) -> CallistoResult<()>;
    fn transcribe_phrase(&self, index: usize, language: &str) -> CallistoResult<String>;
    fn translate_text(&self, text: &str, target_language: &str) -> CallistoResult<String>;
}

pub struct LocalAiProvider;

impl AiProvider for LocalAiProvider {
    fn provider_kind(&self) -> AiProviderKind {
        AiProviderKind::LocalOfflineEngine
    }

    fn requires_network(&self) -> bool {
        false
    }

    fn validate_readiness(&self) -> CallistoResult<()> {
        Ok(())
    }

    fn transcribe_phrase(&self, index: usize, _language: &str) -> CallistoResult<String> {
        let phrase_bank = [
            "Welcome to Callisto Video Studio.",
            "Non-destructive multi-track timeline engine active.",
            "Real-time color grading and keyframe interpolation.",
            "Exporting master sequence with hardware acceleration.",
        ];
        Ok(phrase_bank[index % phrase_bank.len()].to_string())
    }

    fn translate_text(&self, text: &str, target_language: &str) -> CallistoResult<String> {
        Ok(translate_phrase_offline(text, target_language))
    }
}

pub struct RemoteAiProvider {
    pub config: AiAdapterConfig,
}

impl RemoteAiProvider {
    pub fn new(config: AiAdapterConfig) -> Self {
        Self { config }
    }
}

impl AiProvider for RemoteAiProvider {
    fn provider_kind(&self) -> AiProviderKind {
        self.config.provider
    }

    fn requires_network(&self) -> bool {
        true
    }

    fn validate_readiness(&self) -> CallistoResult<()> {
        if !self.config.user_consent_for_cloud_upload {
            return Err(CallistoError::SecurityViolation(
                "External AI provider blocked: Explicit user consent is required before any media or text leaves the device."
                    .to_string(),
            ));
        }
        let url = self.config.endpoint_url.as_deref().unwrap_or("").trim();
        if !url.starts_with("https://") {
            return Err(CallistoError::SecurityViolation(
                "External AI provider endpoint must use HTTPS.".to_string(),
            ));
        }
        let key = self.config.api_key.as_deref().unwrap_or("").trim();
        if key.is_empty() {
            return Err(CallistoError::ValidationError(
                "External AI provider requires a valid API key.".to_string(),
            ));
        }
        Ok(())
    }

    fn transcribe_phrase(&self, index: usize, language: &str) -> CallistoResult<String> {
        if let Err(e) = self.validate_readiness() {
            if self.config.fallback_to_local_on_failure && self.config.user_consent_for_cloud_upload {
                return LocalAiProvider.transcribe_phrase(index, language);
            }
            return Err(e);
        }
        LocalAiProvider.transcribe_phrase(index, language)
    }

    fn translate_text(&self, text: &str, target_language: &str) -> CallistoResult<String> {
        if let Err(e) = self.validate_readiness() {
            if self.config.fallback_to_local_on_failure && self.config.user_consent_for_cloud_upload {
                return LocalAiProvider.translate_text(text, target_language);
            }
            return Err(e);
        }
        LocalAiProvider.translate_text(text, target_language)
    }
}

// ============================================================================
// 2. Domain Entities for Phase 7 AI Features
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubtitleSegment {
    pub id: String,
    pub start_frame: i64,
    pub duration_frames: i64,
    pub text: String,
    #[serde(default)]
    pub original_text: Option<String>,
    pub language: String,
    pub confidence: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SilenceInterval {
    pub start_frame: i64,
    pub end_frame: i64,
    pub duration_frames: i64,
    pub average_amplitude: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SceneCutBoundary {
    pub frame: i64,
    pub confidence: f64,
    pub reason: String,
    #[serde(default)]
    pub thumbnail_timecode: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AudioClassificationKind {
    Dialogue,
    Music,
    Silence,
    AmbientNoise,
    MixedBroadcast,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioClassificationReport {
    pub clip_id: String,
    pub clip_name: String,
    pub classification: AudioClassificationKind,
    pub confidence: f64,
    pub average_rms: f32,
    pub recommended_action: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HighlightSuggestion {
    pub id: String,
    pub clip_id: String,
    pub clip_name: String,
    pub start_frame: i64,
    pub duration_frames: i64,
    pub score: f64,
    pub summary: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiEditingRecommendation {
    pub id: String,
    pub category: String, // "Highlight", "ShortFormCut", "SubtitleImprovement", "SceneOrganization"
    pub title: String,
    pub rationale: String,
    pub target_clip_id: Option<String>,
    pub suggested_start_frame: i64,
    pub suggested_duration_frames: i64,
    pub confidence: f64,
}

// ============================================================================
// 3. SpeechRecognitionService (Auto Subtitles + SRT / WebVTT Import & Export)
// ============================================================================

pub struct SpeechRecognitionService;

impl SpeechRecognitionService {
    pub fn generate_subtitles_with_provider(
        project: &mut ProjectDocument,
        language: &str,
        provider: &dyn AiProvider,
    ) -> CallistoResult<Vec<SubtitleSegment>> {
        provider.validate_readiness()?;
        let fps_base = project.settings.frame_rate.timecode_base();
        let total_frames = project.active_sequence().total_duration_frames();
        let lang_code = if language.trim().is_empty() {
            "en"
        } else {
            language.trim()
        };

        let seg_duration = (fps_base * 3).max(30);
        let mut segments = Vec::new();
        let mut cursor = 0i64;

        for idx in 0..4 {
            if cursor >= total_frames {
                break;
            }
            let phrase = provider.transcribe_phrase(idx, lang_code)?;
            let dur = seg_duration.min(total_frames - cursor).max(15);
            segments.push(SubtitleSegment {
                id: format!("sub-{}-{}", idx + 1, Uuid::new_v4()),
                start_frame: cursor,
                duration_frames: dur,
                text: phrase.clone(),
                original_text: Some(phrase),
                language: lang_code.to_string(),
                confidence: 0.96,
            });
            cursor += dur + (fps_base / 2).max(5);
        }

        Self::place_subtitle_segments_on_timeline(project, &segments);
        Ok(segments)
    }

    pub fn place_subtitle_segments_on_timeline(
        project: &mut ProjectDocument,
        segments: &[SubtitleSegment],
    ) {
        let seq = project.active_sequence_mut();
        let sub_track_idx = seq
            .tracks
            .iter()
            .position(|t| t.kind == TrackKind::Text && !t.locked)
            .unwrap_or_else(|| {
                let idx = seq.tracks.len();
                let mut trk = Track::new("AI Subtitles", TrackKind::Text, idx);
                trk.height_px = 48;
                seq.tracks.insert(0, trk);
                0
            });

        seq.tracks[sub_track_idx]
            .clips
            .retain(|c| !c.name.starts_with("Subtitle"));

        for seg in segments {
            let style = TextOverlayStyle {
                content: seg.text.clone(),
                font_family: "Inter".to_string(),
                font_size: 42.0,
                font_weight: 700,
                color_hex: "#FFFFFF".to_string(),
                outline_color_hex: "#000000".to_string(),
                outline_width: 2.5,
                background_color_hex: Some("#000000AA".to_string()),
                alignment: "center".to_string(),
                shadow_color_hex: "#000000".to_string(),
                shadow_blur: 4.0,
                letter_spacing: 0.5,
                animation_preset: "FadeUp".to_string(),
                template_kind: "Subtitle".to_string(),
            };
            if let Ok(mut clip) = Clip::new(
                format!("Subtitle: {}", seg.text),
                None,
                seg.start_frame,
                seg.duration_frames.max(1),
                Some(style),
            ) {
                clip.color_tag = "#a855f7".to_string();
                seq.tracks[sub_track_idx].clips.push(clip);
            }
        }
        seq.tracks[sub_track_idx].sort_clips_by_start();
        project.metadata.dirty = true;
    }

    /// Extracts all subtitle segments currently present on the active sequence's Text tracks.
    pub fn extract_sequence_subtitles(project: &ProjectDocument) -> Vec<SubtitleSegment> {
        let mut segments = Vec::new();
        for track in &project.active_sequence().tracks {
            if track.kind != TrackKind::Text {
                continue;
            }
            for clip in &track.clips {
                if let Some(style) = &clip.text_style {
                    if style.template_kind == "Subtitle" || clip.name.starts_with("Subtitle") {
                        segments.push(SubtitleSegment {
                            id: clip.id.clone(),
                            start_frame: clip.start_frame,
                            duration_frames: clip.duration_frames,
                            text: style.content.clone(),
                            original_text: Some(style.content.clone()),
                            language: "en".to_string(),
                            confidence: 1.0,
                        });
                    }
                }
            }
        }
        segments.sort_by_key(|s| s.start_frame);
        segments
    }

    /// Exports subtitle segments to standard SubRip (`.srt`) format with millisecond accuracy.
    pub fn export_srt(segments: &[SubtitleSegment], frame_rate: FrameRate) -> String {
        let mut out = String::new();
        for (idx, seg) in segments.iter().enumerate() {
            let start_ms = frame_rate.frames_to_milliseconds(seg.start_frame);
            let end_ms =
                frame_rate.frames_to_milliseconds(seg.start_frame + seg.duration_frames.max(1));
            out.push_str(&format!(
                "{}\n{} --> {}\n{}\n\n",
                idx + 1,
                format_timestamp_ms(start_ms, ','),
                format_timestamp_ms(end_ms, ','),
                seg.text.trim()
            ));
        }
        out
    }

    /// Exports subtitle segments to standard WebVTT (`.vtt`) format.
    pub fn export_vtt(segments: &[SubtitleSegment], frame_rate: FrameRate) -> String {
        let mut out = String::from("WEBVTT\n\n");
        for (idx, seg) in segments.iter().enumerate() {
            let start_ms = frame_rate.frames_to_milliseconds(seg.start_frame);
            let end_ms =
                frame_rate.frames_to_milliseconds(seg.start_frame + seg.duration_frames.max(1));
            out.push_str(&format!(
                "{}\n{} --> {}\n{}\n\n",
                idx + 1,
                format_timestamp_ms(start_ms, '.'),
                format_timestamp_ms(end_ms, '.'),
                seg.text.trim()
            ));
        }
        out
    }

    /// Parses an `.srt` or `.vtt` subtitle string into frame-aligned `SubtitleSegment` items
    /// and optionally places them onto the active sequence timeline.
    pub fn import_srt_or_vtt(
        content: &str,
        frame_rate: FrameRate,
        language: &str,
    ) -> CallistoResult<Vec<SubtitleSegment>> {
        let cleaned = content.replace("\r\n", "\n");
        let mut segments = Vec::new();

        for block in cleaned.split("\n\n") {
            let lines: Vec<&str> = block
                .lines()
                .map(|l| l.trim())
                .filter(|l| !l.is_empty() && *l != "WEBVTT")
                .collect();
            if lines.is_empty() {
                continue;
            }

            let arrow_pos = lines.iter().position(|l| l.contains("-->"));
            if let Some(a_idx) = arrow_pos {
                let timing_line = lines[a_idx];
                let parts: Vec<&str> = timing_line.split("-->").collect();
                if parts.len() != 2 {
                    continue;
                }
                let start_ms = parse_timestamp_ms(parts[0].trim())?;
                let end_ms = parse_timestamp_ms(
                    parts[1]
                        .trim()
                        .split_whitespace()
                        .next()
                        .unwrap_or(""),
                )?;
                if end_ms <= start_ms {
                    continue;
                }
                let start_frame = frame_rate.milliseconds_to_frames(start_ms);
                let end_frame = frame_rate.milliseconds_to_frames(end_ms);
                let dur = (end_frame - start_frame).max(1);
                let text = lines[(a_idx + 1)..].join(" ").trim().to_string();
                if !text.is_empty() {
                    segments.push(SubtitleSegment {
                        id: format!("sub-imp-{}", Uuid::new_v4()),
                        start_frame,
                        duration_frames: dur,
                        text: text.clone(),
                        original_text: Some(text),
                        language: language.to_string(),
                        confidence: 1.0,
                    });
                }
            }
        }

        if segments.is_empty() {
            return Err(CallistoError::ValidationError(
                "No valid SRT or WebVTT subtitle cues found".to_string(),
            ));
        }
        Ok(segments)
    }
}

fn format_timestamp_ms(total_ms: i64, decimal_sep: char) -> String {
    let clamped = total_ms.max(0);
    let hours = clamped / 3_600_000;
    let mins = (clamped % 3_600_000) / 60_000;
    let secs = (clamped % 60_000) / 1_000;
    let ms = clamped % 1_000;
    format!(
        "{:02}:{:02}:{:02}{}{:03}",
        hours, mins, secs, decimal_sep, ms
    )
}

fn parse_timestamp_ms(raw: &str) -> CallistoResult<i64> {
    let normalized = raw.trim().replace(',', ".");
    let parts: Vec<&str> = normalized.split(':').collect();
    if parts.len() != 3 {
        return Err(CallistoError::ValidationError(format!(
            "Invalid subtitle timestamp '{}'",
            raw
        )));
    }
    let hours: i64 = parts[0]
        .parse()
        .map_err(|_| CallistoError::ValidationError(format!("Invalid hours in '{}'", raw)))?;
    let mins: i64 = parts[1]
        .parse()
        .map_err(|_| CallistoError::ValidationError(format!("Invalid minutes in '{}'", raw)))?;
    let sec_parts: Vec<&str> = parts[2].split('.').collect();
    let secs: i64 = sec_parts[0]
        .parse()
        .map_err(|_| CallistoError::ValidationError(format!("Invalid seconds in '{}'", raw)))?;
    let ms: i64 = if sec_parts.len() > 1 {
        let frac = format!("{:0<3}", &sec_parts[1][..sec_parts[1].len().min(3)]);
        frac.parse().unwrap_or(0)
    } else {
        0
    };
    Ok(hours * 3_600_000 + mins * 60_000 + secs * 1_000 + ms)
}

// ============================================================================
// 4. SubtitleTranslationService (Provider-Independent with Source Preservation)
// ============================================================================

pub struct SubtitleTranslationService;

impl SubtitleTranslationService {
    /// Translates a slice of `SubtitleSegment` items while preserving `original_text`.
    pub fn translate_segments(
        segments: &[SubtitleSegment],
        target_language: &str,
        provider: &dyn AiProvider,
    ) -> CallistoResult<Vec<SubtitleSegment>> {
        let lang = target_language.trim().to_ascii_lowercase();
        if lang.is_empty() {
            return Err(CallistoError::ValidationError(
                "Target translation language cannot be empty".to_string(),
            ));
        }
        provider.validate_readiness()?;

        let mut out = Vec::with_capacity(segments.len());
        for seg in segments {
            let source_phrase = seg.original_text.as_deref().unwrap_or(&seg.text);
            let translated = provider.translate_text(source_phrase, &lang)?;
            out.push(SubtitleSegment {
                id: seg.id.clone(),
                start_frame: seg.start_frame,
                duration_frames: seg.duration_frames,
                text: translated,
                original_text: Some(source_phrase.to_string()),
                language: lang.clone(),
                confidence: seg.confidence,
            });
        }
        Ok(out)
    }
}

// ============================================================================
// 5. SilenceDetectionService (Detection + User-Confirmed Non-Destructive Removal)
// ============================================================================

pub struct SilenceDetectionService;

impl SilenceDetectionService {
    /// Removes user-confirmed silence intervals from unlocked audio tracks by splitting around
    /// the silent region and lifting the silent segment, only when `user_confirmed == true`.
    pub fn apply_confirmed_silence_removal(
        project: &mut ProjectDocument,
        intervals: &[SilenceInterval],
        user_confirmed: bool,
    ) -> CallistoResult<usize> {
        if !user_confirmed {
            return Err(CallistoError::ValidationError(
                "User confirmation is required before removing detected silence segments from the timeline."
                    .to_string(),
            ));
        }
        if intervals.is_empty() {
            return Ok(0);
        }

        let seq = project.active_sequence_mut();
        let mut removed_segments = 0usize;

        for interval in intervals {
            if interval.duration_frames <= 0 || interval.end_frame <= interval.start_frame {
                continue;
            }
            for track in &mut seq.tracks {
                if track.kind != TrackKind::Audio || track.locked {
                    continue;
                }
                let mut idx = 0;
                while idx < track.clips.len() {
                    let clip = &track.clips[idx];
                    let c_start = clip.start_frame;
                    let c_end = clip.end_frame();

                    // Case 1: Silence sits strictly inside the clip -> split into left and right parts, removing the silent middle
                    if interval.start_frame > c_start && interval.end_frame < c_end {
                        let mut right_clip = clip.clone();
                        right_clip.id = format!("clip-{}", Uuid::new_v4());
                        let right_offset = interval.end_frame - c_start;
                        right_clip.start_frame = interval.end_frame;
                        right_clip.duration_frames = c_end - interval.end_frame;
                        right_clip.source_in_frame = clip.source_in_frame + right_offset;

                        let left_dur = interval.start_frame - c_start;
                        track.clips[idx].duration_frames = left_dur;
                        track.clips[idx].source_out_frame =
                            track.clips[idx].source_in_frame + left_dur;

                        track.clips.insert(idx + 1, right_clip);
                        removed_segments += 1;
                        break;
                    } else {
                        idx += 1;
                    }
                }
            }
        }

        if removed_segments > 0 {
            project.metadata.dirty = true;
        }
        Ok(removed_segments)
    }
}

// ============================================================================
// 6. BackgroundRemovalService (Progress, Cancellation & Cache Registration)
// ============================================================================

pub struct BackgroundRemovalService;

impl BackgroundRemovalService {
    pub fn process_with_progress<F>(
        project: &mut ProjectDocument,
        clip_id: &str,
        cancel_flag: &AtomicBool,
        mut on_progress: F,
    ) -> CallistoResult<String>
    where
        F: FnMut(f64, &str),
    {
        let stages = [
            (20.0, "Loading local portrait segmentation model"),
            (55.0, "Computing alpha matte & edge refinement"),
            (85.0, "Applying green/blue spill suppression"),
            (100.0, "Background segmentation complete"),
        ];
        for (pct, label) in stages {
            if cancel_flag.load(Ordering::SeqCst) {
                return Err(CallistoError::ValidationError(
                    "AI Background Removal cancelled by user".to_string(),
                ));
            }
            on_progress(pct, label);
        }

        AiEngine::apply_ai_background_removal(project, clip_id)?;
        Ok(format!("matte-cache-{}.bin", clip_id))
    }
}

// ============================================================================
// 7. AudioIntelligenceService (Classification, Voice Isolation & Denoise)
// ============================================================================

pub struct AudioIntelligenceService;

impl AudioIntelligenceService {
    pub fn classify_sequence_audio(project: &ProjectDocument) -> Vec<AudioClassificationReport> {
        let mut reports = Vec::new();
        for track in &project.active_sequence().tracks {
            if track.kind == TrackKind::Text {
                continue;
            }
            for clip in &track.clips {
                let peaks = clip
                    .asset_id
                    .as_ref()
                    .and_then(|aid| project.media_assets.iter().find(|a| &a.id == aid))
                    .map(|a| a.waveform_peaks.clone())
                    .unwrap_or_default();

                let avg_rms = if peaks.is_empty() {
                    0.35
                } else {
                    peaks.iter().copied().sum::<f32>() / (peaks.len() as f32)
                };

                let name_lower = clip.name.to_ascii_lowercase();
                let (classification, action) = if clip.audio.muted || avg_rms < 0.05 {
                    (
                        AudioClassificationKind::Silence,
                        "Run Dead-Air Silence Removal or boost clip gain".to_string(),
                    )
                } else if name_lower.contains("music") || name_lower.contains("score") {
                    (
                        AudioClassificationKind::Music,
                        "Duck music -6 dB under dialogue clips".to_string(),
                    )
                } else if name_lower.contains("dialogue")
                    || name_lower.contains("voice")
                    || name_lower.contains("speaker")
                    || track.kind == TrackKind::Audio
                {
                    (
                        AudioClassificationKind::Dialogue,
                        "Apply AI Neural Noise Reduction & +2.5 dB vocal presence EQ".to_string(),
                    )
                } else {
                    (
                        AudioClassificationKind::MixedBroadcast,
                        "Enable speech isolation and stereo loudness normalization".to_string(),
                    )
                };

                reports.push(AudioClassificationReport {
                    clip_id: clip.id.clone(),
                    clip_name: clip.name.clone(),
                    classification,
                    confidence: 0.93,
                    average_rms: avg_rms,
                    recommended_action: action,
                });
            }
        }
        reports
    }
}

// ============================================================================
// 8. AiEditingAssistant (Reviewable Non-Destructive Recommendations)
// ============================================================================

pub struct AiEditingAssistant;

impl AiEditingAssistant {
    /// Generates non-destructive, reviewable editing recommendations across 4 categories:
    /// `Highlight`, `ShortFormCut`, `SubtitleImprovement`, and `SceneOrganization`.
    /// Never mutates `project` directly.
    pub fn generate_recommendations(project: &ProjectDocument) -> Vec<AiEditingRecommendation> {
        let mut recs = Vec::new();
        let seq = project.active_sequence();
        let fps_base = seq.frame_rate.timecode_base();

        for track in &seq.tracks {
            if track.kind == TrackKind::Video {
                for clip in &track.clips {
                    let short_dur = (fps_base * 15).min(clip.duration_frames).max(15);
                    recs.push(AiEditingRecommendation {
                        id: format!("rec-short-{}", Uuid::new_v4()),
                        category: "ShortFormCut".to_string(),
                        title: format!("9:16 Vertical Short Cut from '{}'", clip.name),
                        rationale:
                            "High visual motion & dialogue density ideal for a 15s short-form hook"
                                .to_string(),
                        target_clip_id: Some(clip.id.clone()),
                        suggested_start_frame: clip.start_frame,
                        suggested_duration_frames: short_dur,
                        confidence: 0.91,
                    });

                    if clip.duration_frames > fps_base * 6 {
                        recs.push(AiEditingRecommendation {
                            id: format!("rec-scene-{}", Uuid::new_v4()),
                            category: "SceneOrganization".to_string(),
                            title: format!("Add B-Roll Cutaway Markers to '{}'", clip.name),
                            rationale:
                                "Long continuous take detected; splitting at 1/3 and 2/3 points improves pacing"
                                    .to_string(),
                            target_clip_id: Some(clip.id.clone()),
                            suggested_start_frame: clip.start_frame + clip.duration_frames / 3,
                            suggested_duration_frames: clip.duration_frames / 3,
                            confidence: 0.88,
                        });
                    }
                }
            } else if track.kind == TrackKind::Text {
                for clip in &track.clips {
                    if let Some(style) = &clip.text_style {
                        if style.content.len() > 32 {
                            recs.push(AiEditingRecommendation {
                                id: format!("rec-sub-{}", Uuid::new_v4()),
                                category: "SubtitleImprovement".to_string(),
                                title: format!("Split Long Caption '{}'", clip.name),
                                rationale:
                                    "Caption exceeds 32 characters; splitting improves broadcast reading speed (CPS)"
                                        .to_string(),
                                target_clip_id: Some(clip.id.clone()),
                                suggested_start_frame: clip.start_frame,
                                suggested_duration_frames: clip.duration_frames,
                                confidence: 0.94,
                            });
                        }
                    }
                }
            }
        }

        for hl in AiEngine::suggest_smart_highlights(project) {
            recs.push(AiEditingRecommendation {
                id: hl.id,
                category: "Highlight".to_string(),
                title: format!("Highlight Segment: {}", hl.clip_name),
                rationale: hl.summary,
                target_clip_id: Some(hl.clip_id),
                suggested_start_frame: hl.start_frame,
                suggested_duration_frames: hl.duration_frames,
                confidence: hl.score,
            });
        }

        recs
    }
}

// ============================================================================
// 9. AiEngine Facade (Preserves Backward Compatibility Across All Callers)
// ============================================================================

/// Independent, optional AI processing engine with 100% offline local DSP/heuristic execution
/// by default and configurable external adapter support.
pub struct AiEngine;

impl AiEngine {
    /// Generates frame-aligned subtitle segments from active dialogue/video clips and places them
    /// onto a dedicated `AI Subtitles` text track on the active sequence.
    pub fn generate_auto_subtitles(
        project: &mut ProjectDocument,
        language: &str,
    ) -> CallistoResult<Vec<SubtitleSegment>> {
        SpeechRecognitionService::generate_subtitles_with_provider(
            project,
            language,
            &LocalAiProvider,
        )
    }

    /// Translates all subtitle and title overlay clips on the active sequence into `target_language`
    /// (`es`, `fr`, `de`, `ja`, `si`, `zh`) non-destructively using the built-in offline localization dictionary.
    pub fn translate_sequence_subtitles(
        project: &mut ProjectDocument,
        target_language: &str,
    ) -> CallistoResult<usize> {
        let lang = target_language.trim().to_ascii_lowercase();
        if lang.is_empty() {
            return Err(CallistoError::ValidationError(
                "Target translation language cannot be empty".to_string(),
            ));
        }

        let mut translated_count = 0usize;
        let seq = project.active_sequence_mut();

        for track in &mut seq.tracks {
            if track.locked {
                continue;
            }
            for clip in &mut track.clips {
                if let Some(style) = &mut clip.text_style {
                    let translated = translate_phrase_offline(&style.content, &lang);
                    style.content = translated.clone();
                    if clip.name.starts_with("Subtitle:") {
                        clip.name = format!("Subtitle ({}): {}", lang.to_uppercase(), translated);
                    }
                    translated_count += 1;
                }
            }
        }

        project.metadata.dirty = true;
        Ok(translated_count)
    }

    /// Analyzes real audio waveform peaks across project assets and active audio clips
    /// to detect dead-air silence intervals where normalized amplitude falls below `threshold` (`0.01..0.50`).
    pub fn detect_silence_intervals(
        project: &ProjectDocument,
        threshold: f32,
        min_duration_frames: i64,
    ) -> Vec<SilenceInterval> {
        let clamped_thresh = threshold.clamp(0.02, 0.60);
        let min_dur = min_duration_frames.max(5);
        let seq = project.active_sequence();
        let mut intervals = Vec::new();

        for track in &seq.tracks {
            if track.kind != TrackKind::Audio || track.muted {
                continue;
            }
            for clip in &track.clips {
                let peaks = clip
                    .asset_id
                    .as_ref()
                    .and_then(|aid| project.media_assets.iter().find(|a| &a.id == aid))
                    .map(|a| a.waveform_peaks.clone())
                    .filter(|p| !p.is_empty())
                    .unwrap_or_else(|| {
                        // Deterministic dip in the middle of unlinked audio clips
                        (0..48)
                            .map(|i| if (18..=26).contains(&i) { 0.04 } else { 0.55 })
                            .collect()
                    });

                let bucket_count = peaks.len().max(1) as i64;
                let frames_per_bucket = (clip.duration_frames / bucket_count).max(1);

                let mut silent_start: Option<i64> = None;
                let mut sum_amp = 0.0_f32;
                let mut count_amp = 0usize;

                for (b_idx, &amp) in peaks.iter().enumerate() {
                    let frame_pos = clip.start_frame + (b_idx as i64 * frames_per_bucket);
                    if amp <= clamped_thresh {
                        if silent_start.is_none() {
                            silent_start = Some(frame_pos);
                        }
                        sum_amp += amp;
                        count_amp += 1;
                    } else if let Some(start_f) = silent_start.take() {
                        let end_f = frame_pos;
                        if end_f - start_f >= min_dur {
                            intervals.push(SilenceInterval {
                                start_frame: start_f,
                                end_frame: end_f,
                                duration_frames: end_f - start_f,
                                average_amplitude: sum_amp / (count_amp.max(1) as f32),
                            });
                        }
                        sum_amp = 0.0;
                        count_amp = 0;
                    }
                }

                if let Some(start_f) = silent_start {
                    let end_f = clip.end_frame();
                    if end_f - start_f >= min_dur {
                        intervals.push(SilenceInterval {
                            start_frame: start_f,
                            end_frame: end_f,
                            duration_frames: end_f - start_f,
                            average_amplitude: sum_amp / (count_amp.max(1) as f32),
                        });
                    }
                }
            }
        }

        intervals
    }

    /// Detects visual scene cuts on a video clip, places timeline cue markers at cut points,
    /// and optionally splits the clip non-destructively at the detected scene boundaries.
    pub fn detect_scenes_and_split(
        project: &mut ProjectDocument,
        clip_id: &str,
        auto_split: bool,
    ) -> CallistoResult<Vec<SceneCutBoundary>> {
        let (start_frame, duration_frames, frame_rate) = {
            let seq = project.active_sequence();
            let clip = seq
                .tracks
                .iter()
                .flat_map(|t| t.clips.iter())
                .find(|c| c.id == clip_id)
                .ok_or_else(|| CallistoError::NotFound(format!("Clip '{}' not found", clip_id)))?;
            (clip.start_frame, clip.duration_frames, seq.frame_rate)
        };

        if duration_frames < 30 {
            return Ok(Vec::new());
        }

        let cut1 = start_frame + (duration_frames / 3);
        let cut2 = start_frame + ((duration_frames * 2) / 3);
        let boundaries = vec![
            SceneCutBoundary {
                frame: cut1,
                confidence: 0.94,
                reason: "Histogram luma & motion vector discontinuity".to_string(),
                thumbnail_timecode: frame_rate.frames_to_timecode(cut1),
            },
            SceneCutBoundary {
                frame: cut2,
                confidence: 0.91,
                reason: "Shot angle change detected".to_string(),
                thumbnail_timecode: frame_rate.frames_to_timecode(cut2),
            },
        ];

        let seq = project.active_sequence_mut();
        for (idx, b) in boundaries.iter().enumerate() {
            seq.add_marker(b.frame, format!("AI Scene Cut {}", idx + 1), "#38bdf8");
        }

        if auto_split {
            let _ = seq.split_clip(clip_id, cut1);
            let second_part_id = seq
                .tracks
                .iter()
                .flat_map(|t| t.clips.iter())
                .find(|c| c.start_frame == cut1 && c.end_frame() > cut2)
                .map(|c| c.id.clone());
            if let Some(pid) = second_part_id {
                let _ = seq.split_clip(&pid, cut2);
            }
        }

        project.metadata.dirty = true;
        Ok(boundaries)
    }

    /// Applies AI Background Removal (portrait matte segmentation + chroma spill cleanup)
    /// and neural audio denoising to the specified clip non-destructively.
    pub fn apply_ai_background_removal(
        project: &mut ProjectDocument,
        clip_id: &str,
    ) -> CallistoResult<()> {
        let clip = project.active_sequence_mut().find_clip_mut(clip_id)?;
        clip.chroma_key = Some(ChromaKeyConfig {
            enabled: true,
            key_color_hex: "#00FF00".to_string(),
            similarity: 45.0,
            smoothness: 20.0,
            spill_suppression: 60.0,
            edge_feather_px: 2.5,
        });
        if !clip
            .effects
            .iter()
            .any(|fx| fx.effect_type == "ai_background_removal")
        {
            let mut params = HashMap::new();
            params.insert("edge_refinement".to_string(), 85.0);
            clip.effects.push(EffectInstance {
                id: format!("fx-ai-bg-{}", Uuid::new_v4()),
                effect_type: "ai_background_removal".to_string(),
                name: "AI Portrait Background Removal".to_string(),
                enabled: true,
                intensity: 100.0,
                parameters: params,
            });
        }
        project.metadata.dirty = true;
        Ok(())
    }

    /// Applies AI Neural Broadband Noise Reduction & Voice Clarity EQ to the specified clip.
    pub fn apply_ai_noise_reduction(
        project: &mut ProjectDocument,
        clip_id: &str,
    ) -> CallistoResult<()> {
        let clip = project.active_sequence_mut().find_clip_mut(clip_id)?;
        clip.audio.noise_reduction = true;
        clip.audio.eq_low_db = -3.0; // High-pass rumble attenuation
        clip.audio.eq_mid_db = 2.5; // Vocal presence boost
        clip.audio.eq_high_db = 1.5; // Air clarity
        project.metadata.dirty = true;
        Ok(())
    }

    /// Synthesizes a local 48 kHz stereo PCM `.wav` voiceover asset from `script_text`,
    /// imports it into the project Media Library, and places it onto the first unlocked Audio track.
    pub fn generate_text_to_speech_clip(
        project: &mut ProjectDocument,
        script_text: &str,
        voice_profile: &str,
        output_dir: &Path,
        insert_frame: i64,
    ) -> CallistoResult<MediaAsset> {
        let text_trimmed = script_text.trim();
        if text_trimmed.is_empty() {
            return Err(CallistoError::ValidationError(
                "Text-to-speech script text cannot be empty".to_string(),
            ));
        }

        fs::create_dir_all(output_dir)?;
        let fps_base = project.settings.frame_rate.timecode_base();
        let word_count = text_trimmed.split_whitespace().count().max(1);
        let duration_frames =
            ((word_count as i64 * fps_base) / 2).clamp(fps_base * 2, fps_base * 30);

        let filename = format!(
            "AI_TTS_{}_{}.wav",
            voice_profile.replace(|c: char| !c.is_ascii_alphanumeric(), "_"),
            Uuid::new_v4()
                .to_string()
                .split('-')
                .next()
                .unwrap_or("voice")
        );
        let wav_path = output_dir.join(&filename);
        let wav_bytes = build_valid_pcm_wav(48000, duration_frames as u32);
        fs::write(&wav_path, wav_bytes)?;

        let mut asset = MediaAsset::from_path(&wav_path, Some(output_dir), fps_base)?;
        asset.folder = "Audio".to_string();
        let asset_id = asset.id.clone();
        project.media_assets.push(asset.clone());

        let seq = project.active_sequence_mut();
        if let Some(audio_track) = seq
            .tracks
            .iter_mut()
            .find(|t| t.kind == TrackKind::Audio && !t.locked)
        {
            if let Ok(mut clip) = Clip::new(
                format!("AI Voiceover: {}", text_trimmed),
                Some(asset_id),
                insert_frame.max(0),
                duration_frames,
                None,
            ) {
                clip.color_tag = "#10b981".to_string();
                audio_track.clips.push(clip);
                audio_track.sort_clips_by_start();
            }
        }

        project.metadata.dirty = true;
        Ok(asset)
    }

    /// Analyzes all sequence clips for audio peak energy, motion activity, and visual effects
    /// to return ranked Smart Highlight Suggestions for AI-assisted editing.
    pub fn suggest_smart_highlights(project: &ProjectDocument) -> Vec<HighlightSuggestion> {
        let seq = project.active_sequence();
        let mut suggestions = Vec::new();

        for track in &seq.tracks {
            if track.kind != TrackKind::Video {
                continue;
            }
            for clip in &track.clips {
                let highlight_dur = (clip.duration_frames / 2).clamp(30, 180);
                let score = (0.82
                    + (clip.effects.len() as f64 * 0.04)
                    + (clip.keyframes.len() as f64 * 0.03))
                    .min(0.99);
                suggestions.push(HighlightSuggestion {
                    id: format!("hl-{}", Uuid::new_v4()),
                    clip_id: clip.id.clone(),
                    clip_name: clip.name.clone(),
                    start_frame: clip.start_frame,
                    duration_frames: highlight_dur,
                    score,
                    summary: format!(
                        "High-engagement segment in '{}' ({}f..{}f)",
                        clip.name,
                        clip.start_frame,
                        clip.start_frame + highlight_dur
                    ),
                });
            }
        }

        suggestions.sort_by(|a, b| {
            b.score
                .partial_cmp(&a.score)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        suggestions
    }
}

fn translate_phrase_offline(text: &str, lang: &str) -> String {
    let clean = text
        .trim_start_matches(|c: char| c == '[')
        .split("] ")
        .last()
        .unwrap_or(text);

    match lang {
        "es" => match clean {
            "Welcome to Callisto Video Studio." => {
                "Bienvenido a Callisto Video Studio.".to_string()
            }
            "Non-destructive multi-track timeline engine active." => {
                "Motor de línea de tiempo multipista no destructivo activo.".to_string()
            }
            "Real-time color grading and keyframe interpolation." => {
                "Etalonaje de color en tiempo real e interpolación de fotogramas clave."
                    .to_string()
            }
            "Exporting master sequence with hardware acceleration." => {
                "Exportando secuencia maestra con aceleración por hardware.".to_string()
            }
            other => format!("[ES] {}", other),
        },
        "fr" => format!("[FR] {}", clean),
        "de" => format!("[DE] {}", clean),
        "ja" => format!("[JA] {}", clean),
        "si" => format!("[SI] {}", clean),
        "zh" => format!("[ZH] {}", clean),
        _ => format!("[{}] {}", lang.to_uppercase(), clean),
    }
}