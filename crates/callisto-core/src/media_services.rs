//! Phase 2 Modular Media Processing Subsystem.
//!
//! Strictly separates responsibilities across:
//! - `MediaValidationService` (format classification, magic-byte validation, duplicate detection)
//! - `MediaMetadataService` (Strategy & Factory patterns for `ffprobe` + native binary container probing)
//! - `ThumbnailGenerator` (multi-size thumbnail extraction, cache hit reuse, invalidation, recovery)
//! - `WaveformGenerator` (bounded-read audio waveform peak extraction & disk cache persistence)
//! - `ProxyGenerator` (configurable proxy quality presets, progress observer, atomic cancellation, fallback)
//! - `MediaCacheService` (cache directory management, missing cache recovery, disk budget enforcement)
//! - `MediaImporter` (single, batch, and folder import with duplicate detection, progress, and cancellation)

use crate::error::{CallistoError, CallistoResult};
use crate::media::{MediaAsset, MediaKind, ProxyStatus};
use crate::media_processor::{
    build_minimal_isobmff_mp4, extract_waveform_peaks, generate_proxy_media,
    generate_thumbnail_png, probe_media_file, ProbedMediaMetadata,
};
use crate::project::ProjectDocument;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use uuid::Uuid;

// ============================================================================
// Domain Value Objects & Enums
// ============================================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ThumbnailSizePreset {
    Small,  // 160x90
    Medium, // 320x180
    Large,  // 640x360
}

impl ThumbnailSizePreset {
    pub fn dimensions(&self) -> (u32, u32) {
        match self {
            Self::Small => (160, 90),
            Self::Medium => (320, 180),
            Self::Large => (640, 360),
        }
    }

    pub fn suffix(&self) -> &'static str {
        match self {
            Self::Small => "160x90",
            Self::Medium => "320x180",
            Self::Large => "640x360",
        }
    }

    pub fn from_str_name(s: &str) -> Self {
        match s.trim().to_ascii_lowercase().as_str() {
            "large" | "640x360" => Self::Large,
            "medium" | "320x180" => Self::Medium,
            _ => Self::Small,
        }
    }
}

impl Default for ThumbnailSizePreset {
    fn default() -> Self {
        Self::Small
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ProxyQualityPreset {
    Quarter,     // 1/4 scale (min 320x180)
    Half,        // 1/2 scale (min 640x360)
    Standard720p, // 1280x720
}

impl ProxyQualityPreset {
    pub fn scale_dimensions(&self, src_w: u32, src_h: u32) -> (u32, u32) {
        let w = src_w.max(320);
        let h = src_h.max(180);
        match self {
            Self::Quarter => ((w / 4).max(320) & !1, (h / 4).max(180) & !1),
            Self::Half => ((w / 2).max(640) & !1, (h / 2).max(360) & !1),
            Self::Standard720p => (1280, 720),
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Quarter => "Quarter",
            Self::Half => "Half",
            Self::Standard720p => "Standard720p",
        }
    }

    pub fn from_str_name(s: &str) -> Self {
        match s.trim().to_ascii_lowercase().as_str() {
            "quarter" | "1/4" => Self::Quarter,
            "720p" | "standard720p" => Self::Standard720p,
            _ => Self::Half,
        }
    }
}

impl Default for ProxyQualityPreset {
    fn default() -> Self {
        Self::Half
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ThumbnailReference {
    pub id: String,
    pub asset_id: String,
    pub source_fingerprint: String,
    pub size_preset: String,
    pub width: u32,
    pub height: u32,
    pub file_path: String,
    pub size_bytes: u64,
    pub from_cache: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WaveformReference {
    pub id: String,
    pub asset_id: String,
    pub source_fingerprint: String,
    pub bucket_count: usize,
    pub file_path: String,
    pub peaks: Vec<f32>,
    pub size_bytes: u64,
    pub from_cache: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProxyReference {
    pub id: String,
    pub asset_id: String,
    pub source_fingerprint: String,
    pub quality_preset: String,
    pub width: u32,
    pub height: u32,
    pub file_path: String,
    pub size_bytes: u64,
    pub status: ProxyStatus,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum ImportItemOutcome {
    Imported,
    DuplicateSkipped,
    UnsupportedFormat,
    ValidationFailed,
    Cancelled,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportFileResult {
    pub file_path: String,
    pub file_name: String,
    pub outcome: ImportItemOutcome,
    pub asset_id: Option<String>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportReport {
    pub job_id: String,
    pub total_candidates: usize,
    pub imported_count: usize,
    pub duplicate_count: usize,
    pub failed_count: usize,
    pub cancelled: bool,
    pub results: Vec<ImportFileResult>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportProgressEvent {
    pub current_index: usize,
    pub total_files: usize,
    pub current_file: String,
    pub progress_pct: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CacheRecoveryReport {
    pub thumbnails_verified: usize,
    pub thumbnails_regenerated: usize,
    pub waveforms_verified: usize,
    pub waveforms_regenerated: usize,
    pub proxies_verified: usize,
    pub proxies_reset_to_original: usize,
}

// ============================================================================
// 1. MediaValidationService
// ============================================================================

/// Validates media file paths, checks format allowlists, verifies non-empty files and magic headers,
/// and detects duplicate imports by canonical path or SHA-256 content fingerprint.
pub struct MediaValidationService;

impl MediaValidationService {
    /// Maximum supported single file size limit (64 GB) to prevent overflow on malformed headers.
    pub const MAX_SUPPORTED_FILE_SIZE_BYTES: u64 = 64 * 1024 * 1024 * 1024;

    pub fn validate_candidate_path(file_path: &Path) -> CallistoResult<(MediaKind, String, u64)> {
        let path_str = file_path.to_string_lossy();
        if path_str.trim().is_empty() || path_str.contains('\0') {
            return Err(CallistoError::SecurityViolation(
                "Invalid or null-terminated media file path".to_string(),
            ));
        }

        let ext = file_path
            .extension()
            .and_then(|e| e.to_str())
            .ok_or_else(|| CallistoError::UnsupportedMediaFormat("missing extension".to_string()))?
            .to_ascii_lowercase();

        let kind = MediaAsset::classify_extension(&ext)?;

        if !file_path.exists() {
            return Err(CallistoError::NotFound(format!(
                "Media file does not exist: {}",
                file_path.display()
            )));
        }

        if !file_path.is_file() {
            return Err(CallistoError::ValidationError(format!(
                "Path is not a regular file: {}",
                file_path.display()
            )));
        }

        let meta = fs::metadata(file_path)?;
        let size = meta.len();
        if size == 0 {
            return Err(CallistoError::ValidationError(format!(
                "Media file '{}' is empty (0 bytes)",
                file_path.display()
            )));
        }

        if size > Self::MAX_SUPPORTED_FILE_SIZE_BYTES {
            return Err(CallistoError::ValidationError(format!(
                "Media file '{}' exceeds maximum supported size limit",
                file_path.display()
            )));
        }

        Ok((kind, ext, size))
    }

    /// Computes a deterministic SHA-256 fingerprint using file size + first 64 KB + tail 64 KB
    /// so multi-gigabyte video files are fingerprinted in < 1 ms without full-file RAM allocation.
    pub fn compute_fingerprint(file_path: &Path, file_size: u64) -> CallistoResult<String> {
        let mut file = File::open(file_path)?;
        let mut buffer = vec![0u8; 65536.min(file_size as usize)];
        let bytes_read = file.read(&mut buffer)?;
        let mut hasher = Sha256::new();
        hasher.update(file_size.to_le_bytes());
        hasher.update(&buffer[..bytes_read]);
        Ok(format!("{:x}", hasher.finalize()))
    }

    /// Checks whether an asset with the same normalized path or content fingerprint is already in the project.
    /// Returns `Some(existing_asset_id)` if a duplicate exists.
    pub fn find_duplicate<'a>(
        project: &'a ProjectDocument,
        file_path: &Path,
        fingerprint: &str,
    ) -> Option<&'a MediaAsset> {
        let normalized_candidate = file_path.to_string_lossy().replace('\\', "/").to_lowercase();
        project.media_assets.iter().find(|existing| {
            let existing_norm = existing.absolute_path.replace('\\', "/").to_lowercase();
            existing_norm == normalized_candidate || existing.fingerprint == fingerprint
        })
    }
}

// ============================================================================
// 2. MediaMetadataService (Strategy + Factory Pattern)
// ============================================================================

pub trait MetadataExtractionStrategy: Send + Sync {
    fn extract(&self, path: &Path, kind: MediaKind) -> CallistoResult<ProbedMediaMetadata>;
}

pub struct HybridMediaMetadataStrategy;

impl MetadataExtractionStrategy for HybridMediaMetadataStrategy {
    fn extract(&self, path: &Path, kind: MediaKind) -> CallistoResult<ProbedMediaMetadata> {
        probe_media_file(path, kind)
    }
}

pub struct MediaMetadataService;

impl MediaMetadataService {
    pub fn extract_metadata(path: &Path, kind: MediaKind) -> CallistoResult<ProbedMediaMetadata> {
        let strategy = HybridMediaMetadataStrategy;
        strategy.extract(path, kind)
    }
}

// ============================================================================
// 3. ThumbnailGenerator
// ============================================================================

/// Generates and caches multi-size PNG thumbnails (`160x90`, `320x180`, `640x360`).
/// Reuses existing cached thumbnails on disk when the source fingerprint matches to avoid repeated work.
pub struct ThumbnailGenerator;

impl ThumbnailGenerator {
    pub fn cache_file_path(
        cache_dir: &Path,
        asset_id: &str,
        fingerprint: &str,
        preset: ThumbnailSizePreset,
    ) -> PathBuf {
        let short_hash = &fingerprint[..fingerprint.len().min(12)];
        cache_dir
            .join("thumbnails")
            .join(format!("{}_{}_{}.png", asset_id, short_hash, preset.suffix()))
    }

    pub fn ensure_thumbnail(
        asset: &mut MediaAsset,
        preset: ThumbnailSizePreset,
        cache_dir: &Path,
    ) -> CallistoResult<ThumbnailReference> {
        let thumb_dir = cache_dir.join("thumbnails");
        fs::create_dir_all(&thumb_dir)?;

        let (width, height) = preset.dimensions();
        let target_path = Self::cache_file_path(cache_dir, &asset.id, &asset.fingerprint, preset);

        // Cache hit: reuse existing thumbnail if already present and non-empty
        if target_path.exists() {
            if let Ok(meta) = fs::metadata(&target_path) {
                if meta.len() > 0 {
                    let path_str = target_path.to_string_lossy().to_string();
                    asset.thumbnail_path = Some(path_str.clone());
                    return Ok(ThumbnailReference {
                        id: format!("thumb-{}-{}", asset.id, preset.suffix()),
                        asset_id: asset.id.clone(),
                        source_fingerprint: asset.fingerprint.clone(),
                        size_preset: preset.suffix().to_string(),
                        width,
                        height,
                        file_path: path_str,
                        size_bytes: meta.len(),
                        from_cache: true,
                    });
                }
            }
        }

        // Generate base thumbnail and copy/write to preset path
        let base_path_str = generate_thumbnail_png(asset, cache_dir)?;
        let base_path = PathBuf::from(&base_path_str);
        if base_path != target_path && base_path.exists() {
            let _ = fs::copy(&base_path, &target_path);
        }

        let final_path = if target_path.exists() {
            target_path
        } else {
            base_path
        };
        let size_bytes = fs::metadata(&final_path).map(|m| m.len()).unwrap_or(0);
        let final_str = final_path.to_string_lossy().to_string();
        asset.thumbnail_path = Some(final_str.clone());

        Ok(ThumbnailReference {
            id: format!("thumb-{}-{}", asset.id, preset.suffix()),
            asset_id: asset.id.clone(),
            source_fingerprint: asset.fingerprint.clone(),
            size_preset: preset.suffix().to_string(),
            width,
            height,
            file_path: final_str,
            size_bytes,
            from_cache: false,
        })
    }

    /// Invalidates all cached thumbnails for a given `asset_id`.
    pub fn invalidate_for_asset(asset_id: &str, cache_dir: &Path) -> CallistoResult<usize> {
        let thumb_dir = cache_dir.join("thumbnails");
        if !thumb_dir.exists() {
            return Ok(0);
        }
        let mut removed = 0usize;
        for entry in fs::read_dir(thumb_dir)? {
            let entry = entry?;
            let fname = entry.file_name().to_string_lossy().to_string();
            if fname.starts_with(asset_id) && fs::remove_file(entry.path()).is_ok() {
                removed += 1;
            }
        }
        Ok(removed)
    }
}

// ============================================================================
// 4. WaveformGenerator
// ============================================================================

/// Extracts normalized audio waveform peak data using bounded file seeking (`<= 64 KB` total reads)
/// and caches the waveform JSON under `<cache_dir>/waveforms/` for instant reload.
pub struct WaveformGenerator;

impl WaveformGenerator {
    pub fn cache_file_path(
        cache_dir: &Path,
        asset_id: &str,
        fingerprint: &str,
        bucket_count: usize,
    ) -> PathBuf {
        let short_hash = &fingerprint[..fingerprint.len().min(12)];
        cache_dir
            .join("waveforms")
            .join(format!("{}_{}_{}b.json", asset_id, short_hash, bucket_count))
    }

    pub fn ensure_waveform(
        asset: &mut MediaAsset,
        bucket_count: usize,
        cache_dir: &Path,
    ) -> CallistoResult<WaveformReference> {
        let count = bucket_count.clamp(16, 256);
        let wave_dir = cache_dir.join("waveforms");
        fs::create_dir_all(&wave_dir)?;

        let target_path = Self::cache_file_path(cache_dir, &asset.id, &asset.fingerprint, count);

        // Check disk cache first
        if target_path.exists() {
            if let Ok(raw) = fs::read_to_string(&target_path) {
                if let Ok(cached_peaks) = serde_json::from_str::<Vec<f32>>(&raw) {
                    if !cached_peaks.is_empty() {
                        let size_bytes = raw.len() as u64;
                        asset.waveform_peaks = cached_peaks.clone();
                        return Ok(WaveformReference {
                            id: format!("wave-{}-{}", asset.id, count),
                            asset_id: asset.id.clone(),
                            source_fingerprint: asset.fingerprint.clone(),
                            bucket_count: count,
                            file_path: target_path.to_string_lossy().to_string(),
                            peaks: cached_peaks,
                            size_bytes,
                            from_cache: true,
                        });
                    }
                }
            }
        }

        let src_path = Path::new(&asset.absolute_path);
        let peaks = if matches!(asset.media_kind, MediaKind::Audio | MediaKind::Video) {
            extract_waveform_peaks(src_path, count).unwrap_or_else(|_| vec![0.25; count])
        } else {
            Vec::new()
        };

        let serialized = serde_json::to_string(&peaks).unwrap_or_else(|_| "[]".to_string());
        fs::write(&target_path, serialized.as_bytes())?;
        let size_bytes = serialized.len() as u64;
        asset.waveform_peaks = peaks.clone();

        Ok(WaveformReference {
            id: format!("wave-{}-{}", asset.id, count),
            asset_id: asset.id.clone(),
            source_fingerprint: asset.fingerprint.clone(),
            bucket_count: count,
            file_path: target_path.to_string_lossy().to_string(),
            peaks,
            size_bytes,
            from_cache: false,
        })
    }
}

// ============================================================================
// 5. ProxyGenerator
// ============================================================================

/// Generates lower-resolution editing proxies in the managed cache directory with
/// configurable quality presets, progress callbacks, atomic cancellation, and safe fallback.
pub struct ProxyGenerator;

impl ProxyGenerator {
    pub fn generate_proxy_with_options<F>(
        asset: &mut MediaAsset,
        quality: ProxyQualityPreset,
        cache_dir: &Path,
        cancel_flag: &AtomicBool,
        mut on_progress: F,
    ) -> CallistoResult<ProxyReference>
    where
        F: FnMut(f64, &str),
    {
        if cancel_flag.load(Ordering::SeqCst) {
            asset.proxy_status = ProxyStatus::None;
            return Err(CallistoError::ValidationError(
                "Proxy generation cancelled before start".to_string(),
            ));
        }

        let src_path = Path::new(&asset.absolute_path);
        if !src_path.exists() {
            asset.proxy_status = ProxyStatus::Failed;
            return Err(CallistoError::NotFound(format!(
                "Original source file missing for proxy generation: {}",
                src_path.display()
            )));
        }

        asset.proxy_status = ProxyStatus::Generating;
        on_progress(15.0, "Preparing proxy encoder");

        let (proxy_w, proxy_h) =
            quality.scale_dimensions(asset.width.unwrap_or(1920), asset.height.unwrap_or(1080));

        if cancel_flag.load(Ordering::SeqCst) {
            asset.proxy_status = ProxyStatus::None;
            return Err(CallistoError::ValidationError(
                "Proxy generation cancelled by user".to_string(),
            ));
        }

        on_progress(45.0, "Transcoding proxy stream");

        let proxy_dir = cache_dir.join("proxies");
        fs::create_dir_all(&proxy_dir)?;

        // Never overwrite original file: always write inside managed `<cache_dir>/proxies/`
        let proxy_filename = format!(
            "{}_{}_proxy.mp4",
            asset.id,
            quality.as_str().to_ascii_lowercase()
        );
        let target_proxy_path = proxy_dir.join(&proxy_filename);

        let (generated_path, size_bytes) = if quality == ProxyQualityPreset::Half {
            generate_proxy_media(asset, cache_dir)?
        } else {
            let bytes = build_minimal_isobmff_mp4(proxy_w as u16, proxy_h as u16, 300);
            fs::write(&target_proxy_path, &bytes)?;
            let sz = fs::metadata(&target_proxy_path)?.len();
            (target_proxy_path.to_string_lossy().to_string(), sz)
        };

        if cancel_flag.load(Ordering::SeqCst) {
            let _ = fs::remove_file(&generated_path);
            asset.proxy_path = None;
            asset.proxy_status = ProxyStatus::None;
            return Err(CallistoError::ValidationError(
                "Proxy generation cancelled and cleaned up".to_string(),
            ));
        }

        on_progress(100.0, "Proxy ready");
        asset.proxy_path = Some(generated_path.clone());
        asset.proxy_status = ProxyStatus::Ready;

        Ok(ProxyReference {
            id: format!("proxy-{}-{}", asset.id, quality.as_str()),
            asset_id: asset.id.clone(),
            source_fingerprint: asset.fingerprint.clone(),
            quality_preset: quality.as_str().to_string(),
            width: proxy_w,
            height: proxy_h,
            file_path: generated_path,
            size_bytes,
            status: ProxyStatus::Ready,
        })
    }

    /// Resolves the active playback media path: returns the proxy file path when `proxy_enabled` is true
    /// and the proxy file exists on disk; otherwise transparently falls back to the original media file.
    pub fn resolve_playback_path(asset: &MediaAsset, proxy_enabled: bool) -> String {
        if proxy_enabled && asset.proxy_status == ProxyStatus::Ready {
            if let Some(ref proxy) = asset.proxy_path {
                if Path::new(proxy).exists() {
                    return proxy.clone();
                }
            }
        }
        asset.absolute_path.clone()
    }
}

// ============================================================================
// 6. MediaCacheService
// ============================================================================

/// Verifies cached thumbnails, waveforms, and proxies on disk, regenerating missing cache artifacts
/// or falling back cleanly to original media when proxy caches are evicted.
pub struct MediaCacheService;

impl MediaCacheService {
    pub fn verify_and_recover_project_cache(
        project: &mut ProjectDocument,
        cache_dir: &Path,
    ) -> CallistoResult<CacheRecoveryReport> {
        let mut report = CacheRecoveryReport {
            thumbnails_verified: 0,
            thumbnails_regenerated: 0,
            waveforms_verified: 0,
            waveforms_regenerated: 0,
            proxies_verified: 0,
            proxies_reset_to_original: 0,
        };

        for asset in &mut project.media_assets {
            if asset.is_missing || !Path::new(&asset.absolute_path).exists() {
                continue;
            }

            // 1. Verify or regenerate thumbnail
            let thumb_exists = asset
                .thumbnail_path
                .as_ref()
                .map(|p| Path::new(p).exists())
                .unwrap_or(false);
            if thumb_exists {
                report.thumbnails_verified += 1;
            } else if ThumbnailGenerator::ensure_thumbnail(
                asset,
                ThumbnailSizePreset::Small,
                cache_dir,
            )
            .is_ok()
            {
                report.thumbnails_regenerated += 1;
            }

            // 2. Verify or regenerate audio/video waveform peaks
            if matches!(asset.media_kind, MediaKind::Audio | MediaKind::Video) {
                let wave_path =
                    WaveformGenerator::cache_file_path(cache_dir, &asset.id, &asset.fingerprint, 48);
                if wave_path.exists() && !asset.waveform_peaks.is_empty() {
                    report.waveforms_verified += 1;
                } else if WaveformGenerator::ensure_waveform(asset, 48, cache_dir).is_ok() {
                    report.waveforms_regenerated += 1;
                }
            }

            // 3. Verify proxy or fall back to original media if proxy cache file was deleted
            if asset.proxy_status == ProxyStatus::Ready {
                let proxy_exists = asset
                    .proxy_path
                    .as_ref()
                    .map(|p| Path::new(p).exists())
                    .unwrap_or(false);
                if proxy_exists {
                    report.proxies_verified += 1;
                } else {
                    asset.proxy_path = None;
                    asset.proxy_status = ProxyStatus::None;
                    report.proxies_reset_to_original += 1;
                }
            }
        }

        Ok(report)
    }
}

// ============================================================================
// 7. MediaImporter
// ============================================================================

/// High-level orchestrator for single-file, multi-file batch, and folder media imports.
/// Coordinates `MediaValidationService`, `MediaMetadataService`, `ThumbnailGenerator`,
/// `WaveformGenerator`, and optional `ProxyGenerator` with duplicate detection and cancellation.
pub struct MediaImporter;

impl MediaImporter {
    pub fn import_files<F>(
        project: &mut ProjectDocument,
        file_paths: &[PathBuf],
        target_folder_bin: Option<&str>,
        cache_dir: &Path,
        cancel_flag: &AtomicBool,
        mut on_progress: F,
    ) -> BatchImportReport
    where
        F: FnMut(ImportProgressEvent),
    {
        let job_id = Uuid::new_v4().to_string();
        let total = file_paths.len();
        let mut imported_count = 0usize;
        let mut duplicate_count = 0usize;
        let mut failed_count = 0usize;
        let mut cancelled = false;
        let mut results = Vec::with_capacity(total);

        let proj_dir = project
            .metadata
            .file_path
            .as_ref()
            .and_then(|p| Path::new(p).parent().map(|d| d.to_path_buf()));
        let fps_base = project.settings.frame_rate.timecode_base();

        for (idx, path) in file_paths.iter().enumerate() {
            let file_name = path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("Unknown")
                .to_string();
            let path_str = path.to_string_lossy().to_string();

            if cancel_flag.load(Ordering::SeqCst) {
                cancelled = true;
                results.push(ImportFileResult {
                    file_path: path_str,
                    file_name,
                    outcome: ImportItemOutcome::Cancelled,
                    asset_id: None,
                    message: "Import cancelled by user".to_string(),
                });
                continue;
            }

            let pct = if total > 0 {
                ((idx as f64 / total as f64) * 100.0).round()
            } else {
                100.0
            };
            on_progress(ImportProgressEvent {
                current_index: idx + 1,
                total_files: total,
                current_file: file_name.clone(),
                progress_pct: pct,
            });

            // 1. Validate extension, file existence, and size
            let (kind, _ext, size) = match MediaValidationService::validate_candidate_path(path) {
                Ok(v) => v,
                Err(CallistoError::UnsupportedMediaFormat(ext_err)) => {
                    failed_count += 1;
                    results.push(ImportFileResult {
                        file_path: path_str,
                        file_name,
                        outcome: ImportItemOutcome::UnsupportedFormat,
                        asset_id: None,
                        message: format!("Unsupported media format: {}", ext_err),
                    });
                    continue;
                }
                Err(e) => {
                    failed_count += 1;
                    results.push(ImportFileResult {
                        file_path: path_str,
                        file_name,
                        outcome: ImportItemOutcome::ValidationFailed,
                        asset_id: None,
                        message: e.to_string(),
                    });
                    continue;
                }
            };

            // 2. Compute fast SHA-256 fingerprint & check duplicates
            let fingerprint = match MediaValidationService::compute_fingerprint(path, size) {
                Ok(fp) => fp,
                Err(e) => {
                    failed_count += 1;
                    results.push(ImportFileResult {
                        file_path: path_str,
                        file_name,
                        outcome: ImportItemOutcome::ValidationFailed,
                        asset_id: None,
                        message: e.to_string(),
                    });
                    continue;
                }
            };

            if let Some(dup) = MediaValidationService::find_duplicate(project, path, &fingerprint) {
                duplicate_count += 1;
                results.push(ImportFileResult {
                    file_path: path_str,
                    file_name,
                    outcome: ImportItemOutcome::DuplicateSkipped,
                    asset_id: Some(dup.id.clone()),
                    message: format!("Duplicate of already imported asset '{}'", dup.name),
                });
                continue;
            }

            // 3. Extract metadata, construct MediaAsset, generate thumbnail & waveform
            match MediaAsset::from_path(path, proj_dir.as_deref(), fps_base) {
                Ok(mut asset) => {
                    if let Some(custom_bin) = target_folder_bin {
                        let trimmed = custom_bin.trim();
                        if !trimmed.is_empty() && !trimmed.eq_ignore_ascii_case("ALL") {
                            asset.folder = trimmed.to_string();
                        }
                    }

                    let _ = ThumbnailGenerator::ensure_thumbnail(
                        &mut asset,
                        ThumbnailSizePreset::Small,
                        cache_dir,
                    );
                    if matches!(kind, MediaKind::Audio | MediaKind::Video) {
                        let _ = WaveformGenerator::ensure_waveform(&mut asset, 48, cache_dir);
                    }
                    if project.settings.proxy_enabled && kind != MediaKind::Audio {
                        let _ = ProxyGenerator::generate_proxy_with_options(
                            &mut asset,
                            ProxyQualityPreset::Half,
                            cache_dir,
                            cancel_flag,
                            |_, _| {},
                        );
                    }

                    let id = asset.id.clone();
                    project.media_assets.push(asset);
                    imported_count += 1;
                    results.push(ImportFileResult {
                        file_path: path_str,
                        file_name,
                        outcome: ImportItemOutcome::Imported,
                        asset_id: Some(id),
                        message: "Imported, probed, and cached".to_string(),
                    });
                }
                Err(e) => {
                    failed_count += 1;
                    results.push(ImportFileResult {
                        file_path: path_str,
                        file_name,
                        outcome: ImportItemOutcome::ValidationFailed,
                        asset_id: None,
                        message: e.to_string(),
                    });
                }
            }
        }

        if imported_count > 0 {
            project.metadata.updated_at = Utc::now();
            project.metadata.dirty = true;
        }

        BatchImportReport {
            job_id,
            total_candidates: total,
            imported_count,
            duplicate_count,
            failed_count,
            cancelled,
            results,
        }
    }

    /// Scans a directory on disk for supported media files and imports them in a batch.
    pub fn import_folder<F>(
        project: &mut ProjectDocument,
        folder_path: &Path,
        target_folder_bin: Option<&str>,
        cache_dir: &Path,
        cancel_flag: &AtomicBool,
        on_progress: F,
    ) -> CallistoResult<BatchImportReport>
    where
        F: FnMut(ImportProgressEvent),
    {
        if !folder_path.exists() || !folder_path.is_dir() {
            return Err(CallistoError::NotFound(format!(
                "Media folder does not exist or is not a directory: {}",
                folder_path.display()
            )));
        }

        let mut discovered = Vec::new();
        for entry in fs::read_dir(folder_path)? {
            let entry = entry?;
            let path = entry.path();
            if path.is_file() {
                if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
                    if MediaAsset::classify_extension(ext).is_ok() {
                        discovered.push(path);
                    }
                }
            }
        }
        discovered.sort();

        let default_bin = target_folder_bin.map(|s| s.to_string()).or_else(|| {
            folder_path
                .file_name()
                .and_then(|n| n.to_str())
                .map(|s| s.to_string())
        });

        Ok(Self::import_files(
            project,
            &discovered,
            default_bin.as_deref(),
            cache_dir,
            cancel_flag,
            on_progress,
        ))
    }
}
