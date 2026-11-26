use crate::error::{CallistoError, CallistoResult};
use crate::media_processor::{
    extract_waveform_peaks, generate_proxy_media, generate_thumbnail_png, probe_media_file,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum MediaKind {
    Video,
    Audio,
    Image,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ProxyStatus {
    None,
    Generating,
    Ready,
    Failed,
}

impl Default for ProxyStatus {
    fn default() -> Self {
        Self::None
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaAsset {
    pub id: String,
    pub name: String,
    pub absolute_path: String,
    pub relative_path: Option<String>,
    pub media_kind: MediaKind,
    pub extension: String,
    pub duration_frames: i64,
    #[serde(default)]
    pub duration_secs: f64,
    pub width: Option<u32>,
    pub height: Option<u32>,
    #[serde(default)]
    pub codec_name: Option<String>,
    #[serde(default)]
    pub pixel_format: Option<String>,
    pub audio_channels: Option<u16>,
    pub sample_rate: Option<u32>,
    #[serde(default)]
    pub bitrate_kbps: Option<u32>,
    pub file_size_bytes: u64,
    pub fingerprint: String,
    pub is_missing: bool,
    pub proxy_path: Option<String>,
    #[serde(default)]
    pub proxy_status: ProxyStatus,
    pub thumbnail_path: Option<String>,
    #[serde(default)]
    pub waveform_peaks: Vec<f32>,
    pub folder: String,
    pub imported_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MissingMediaReport {
    pub asset_id: String,
    pub name: String,
    pub last_known_path: String,
    pub relative_path: Option<String>,
}

impl MediaAsset {
    pub const SUPPORTED_VIDEO_EXTENSIONS: &'static [&'static str] =
        &["mp4", "mov", "mkv", "webm", "avi"];
    pub const SUPPORTED_AUDIO_EXTENSIONS: &'static [&'static str] =
        &["mp3", "wav", "aac", "flac", "ogg"];
    pub const SUPPORTED_IMAGE_EXTENSIONS: &'static [&'static str] =
        &["png", "jpeg", "jpg", "webp", "bmp"];

    /// Renames the display label of a media asset in the library without modifying the physical file on disk.
    pub fn rename_display_label(&mut self, new_label: impl Into<String>) -> CallistoResult<()> {
        let trimmed = new_label.into().trim().to_string();
        if trimmed.is_empty() {
            return Err(CallistoError::ValidationError(
                "Media asset display name cannot be empty".to_string(),
            ));
        }
        self.name = trimmed;
        Ok(())
    }

    pub fn classify_extension(ext: &str) -> CallistoResult<MediaKind> {
        let lower = ext.trim().trim_start_matches('.').to_ascii_lowercase();
        if Self::SUPPORTED_VIDEO_EXTENSIONS.contains(&lower.as_str()) {
            Ok(MediaKind::Video)
        } else if Self::SUPPORTED_AUDIO_EXTENSIONS.contains(&lower.as_str()) {
            Ok(MediaKind::Audio)
        } else if Self::SUPPORTED_IMAGE_EXTENSIONS.contains(&lower.as_str()) {
            Ok(MediaKind::Image)
        } else {
            Err(CallistoError::UnsupportedMediaFormat(ext.to_string()))
        }
    }

    /// Inspects a real media file on disk without loading the entire file into RAM.
    /// Validates the file exists, parses real container/header metadata, extracts waveform peaks,
    /// and computes a fast 64 KB + file-size SHA-256 fingerprint.
    pub fn from_path(
        file_path: &Path,
        project_dir: Option<&Path>,
        default_fps_base: i64,
    ) -> CallistoResult<Self> {
        let path_str = file_path.to_string_lossy().to_string();
        if path_str.contains('\0') {
            return Err(CallistoError::SecurityViolation(
                "Null byte detected in media path".to_string(),
            ));
        }

        let ext = file_path
            .extension()
            .and_then(|e| e.to_str())
            .ok_or_else(|| CallistoError::UnsupportedMediaFormat("missing extension".to_string()))?
            .to_ascii_lowercase();

        let media_kind = Self::classify_extension(&ext)?;

        if !file_path.exists() || !file_path.is_file() {
            return Err(CallistoError::NotFound(format!(
                "Media file does not exist on disk: {}",
                file_path.display()
            )));
        }

        let meta = fs::metadata(file_path)?;
        let file_size_bytes = meta.len();
        if file_size_bytes == 0 {
            return Err(CallistoError::ValidationError(format!(
                "Media file '{}' is empty (0 bytes)",
                file_path.display()
            )));
        }

        let fingerprint = compute_fast_fingerprint(file_path, file_size_bytes)?;
        let probed = probe_media_file(file_path, media_kind)?;

        let fps = default_fps_base.max(1);
        let duration_frames = ((probed.duration_secs * fps as f64).round() as i64).max(fps);

        let waveform_peaks = if matches!(media_kind, MediaKind::Audio | MediaKind::Video) {
            extract_waveform_peaks(file_path, 48).unwrap_or_else(|_| vec![0.25; 48])
        } else {
            Vec::new()
        };

        let name = file_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("Untitled Asset")
            .to_string();

        let relative_path = project_dir.and_then(|base| {
            file_path
                .strip_prefix(base)
                .ok()
                .map(|p| p.to_string_lossy().replace('\\', "/"))
        });

        let folder = match media_kind {
            MediaKind::Video => "Video".to_string(),
            MediaKind::Audio => "Audio".to_string(),
            MediaKind::Image => "Images".to_string(),
        };

        Ok(Self {
            id: Uuid::new_v4().to_string(),
            name,
            absolute_path: path_str,
            relative_path,
            media_kind,
            extension: ext,
            duration_frames,
            duration_secs: probed.duration_secs,
            width: probed.width,
            height: probed.height,
            codec_name: Some(probed.codec_name),
            pixel_format: probed.pixel_format,
            audio_channels: probed.audio_channels,
            sample_rate: probed.sample_rate,
            bitrate_kbps: probed.bitrate_kbps,
            file_size_bytes,
            fingerprint,
            is_missing: false,
            proxy_path: None,
            proxy_status: ProxyStatus::None,
            thumbnail_path: None,
            waveform_peaks,
            folder,
            imported_at: Utc::now(),
        })
    }

    /// Generates and attaches a physical PNG thumbnail file inside `<cache_dir>/thumbnails/`.
    pub fn ensure_thumbnail(&mut self, cache_dir: &Path) -> CallistoResult<String> {
        let thumb_path = generate_thumbnail_png(self, cache_dir)?;
        self.thumbnail_path = Some(thumb_path.clone());
        Ok(thumb_path)
    }

    /// Generates and attaches a physical proxy media file inside `<cache_dir>/proxies/`.
    pub fn generate_proxy(&mut self, cache_dir: &Path) -> CallistoResult<(String, u64)> {
        self.proxy_status = ProxyStatus::Generating;
        match generate_proxy_media(self, cache_dir) {
            Ok((path, size)) => {
                self.proxy_path = Some(path.clone());
                self.proxy_status = ProxyStatus::Ready;
                Ok((path, size))
            }
            Err(e) => {
                self.proxy_status = ProxyStatus::Failed;
                Err(e)
            }
        }
    }

    /// Resolves whether the media file exists on disk (either via absolute_path or relative_path).
    pub fn resolve_on_disk(&mut self, project_dir: Option<&Path>) -> bool {
        let abs = PathBuf::from(&self.absolute_path);
        if abs.exists() && abs.is_file() {
            self.is_missing = false;
            return true;
        }

        if let (Some(base), Some(rel)) = (project_dir, &self.relative_path) {
            let candidate = base.join(rel);
            if candidate.exists() && candidate.is_file() {
                self.absolute_path = candidate.to_string_lossy().to_string();
                self.is_missing = false;
                return true;
            }
        }

        self.is_missing = true;
        false
    }
}

/// Computes a fast fingerprint from file size + first 64 KB so multi-gigabyte video files
/// are never loaded entirely into RAM during import.
fn compute_fast_fingerprint(path: &Path, size: u64) -> CallistoResult<String> {
    use std::io::Read;
    let mut file = fs::File::open(path)?;
    let mut buffer = vec![0u8; 65536.min(size as usize)];
    let bytes_read = file.read(&mut buffer)?;
    let mut hasher = Sha256::new();
    hasher.update(size.to_le_bytes());
    hasher.update(&buffer[..bytes_read]);
    let digest = hasher.finalize();
    Ok(format!("{:x}", digest))
}
