# Callisto Video Studio — Phase 2 Implementation Plan: Professional Media Management System

**Product**: Callisto Video Studio  
**Company**: Callisto Software Solution  
**Phase**: Phase 2 — Professional Media Management System  
**Governance Standard**: Callisto Video Studio Senior Engineering Governance  

---

## 1. Repository Audit & Existing State Assessment

### 1.1 Existing Modules Inspected
1. **Domain & Core Media (`crates/callisto-core`)**:
   - `src/media.rs`: Defines `MediaKind` (`Video`, `Audio`, `Image`), `ProxyStatus`, `MediaAsset`, and `MissingMediaReport`. Supports extension classification for `MP4`, `MOV`, `MKV`, `WebM`, `AVI`, `MP3`, `WAV`, `AAC`, `FLAC`, `OGG`, `PNG`, `JPEG`, `JPG`, `WebP`, and `BMP`.
   - `src/media_processor.rs`: Implements `probe_media_file` (`ffprobe` + native binary container header inspection), `extract_waveform_peaks`, `generate_thumbnail_png`, `generate_proxy_media`, `build_minimal_isobmff_mp4`, and `build_valid_pcm_wav`.
2. **Persistence Layer (`crates/callisto-db`)**:
   - `src/migrations.rs`: Currently at `LATEST_SCHEMA_VERSION = 2` with `projects`, `media_assets`, `sequences`, `tracks`, `clips`, `export_jobs`, `user_preferences`, and `cache_entries`.
   - `src/repository.rs`: Implements `CallistoDatabase` with transactional `index_project`, `record_cache_entry`, `get_cache_stats`, and `clear_cache_entries`.
3. **Tauri IPC Layer (`src-tauri/src/commands/media_cmds.rs`)**:
   - Implements `detect_missing_media`, `relink_missing_media`, `register_media_asset`, `generate_asset_proxy`, `organize_media_asset`, and `create_sample_media_files`.
4. **Frontend Presentation & State (`src/`)**:
   - `src/components/panels/MediaLibraryPanel.tsx`: Media library sidebar with drag-and-drop, path import, file picker, folder bin filtering, search, waveform preview, and missing media relink prompt.
   - `src/store/useProjectStore.ts` & `src/store/useWorkspaceStore.ts`: Zustand stores managing active project assets, active folder bin, and background worker count.

### 1.2 Technical Debt & Gaps Identified for Phase 2
To satisfy every requirement of the **Phase 2 Specification** and the **Senior Engineering Governance** rules:
1. **Single-Responsibility Service Separation**:
   - Currently, validation, metadata probing, thumbnail generation, waveform generation, cache lookup, and proxy generation are co-located in free functions inside `media_processor.rs` and `MediaAsset` methods.
   - We must separate these into explicit, cohesive, single-responsibility services:
     - `MediaValidationService`: Extension validation, path traversal/null-byte protection, file existence/permission check, zero-byte and magic-header corruption validation, and duplicate fingerprint/path detection.
     - `MediaMetadataService`: Strategy-based metadata extraction (`FfprobeMetadataStrategy` with automatic fallback to `NativeContainerMetadataStrategy`) using Factory selection by `MediaKind`.
     - `ThumbnailGenerator`: Multi-size thumbnail generation (`Small` `160x90`, `Medium` `320x180`, `Large` `640x360`), deterministic cache key resolution (`fingerprint + size`), cache hit reuse (avoiding regeneration), cache invalidation, and failure recovery.
     - `WaveformGenerator`: Seek-based multi-resolution audio waveform peak extraction (`<= 64 KB` bounded reads, supporting arbitrarily long audio files) + JSON/binary cache persistence on disk (`<cache_dir>/waveforms/<fingerprint>_<buckets>.json`) so waveforms are never recomputed unnecessarily.
     - `ProxyGenerator`: Configurable proxy quality presets (`Quarter` `1/4`, `Half` `1/2`, `Standard720p`), progress callback observer, atomic cancellation token (`AtomicBool`), automatic fallback to original media, and strict guarantee never to overwrite original user files.
     - `MediaCacheService`: Manages `<cache_dir>/thumbnails`, `<cache_dir>/waveforms`, and `<cache_dir>/proxies`, validates cached files on disk, performs cache recovery when cached files are missing, and enforces disk budget limits.
     - `MediaImporter`: Orchestrates single-file, multi-file batch, and folder recursive/non-recursive imports with duplicate detection, progress observer callbacks, atomic cancellation (`AtomicBool`), and structured per-file import results (`Imported`, `DuplicateSkipped`, `UnsupportedFormat`, `ValidationFailed`, `Cancelled`).
2. **Normalized SQLite Database Schema (Migration V3)**:
   - Extend `callisto-db` with Migration V3 adding normalized tables:
     - `media_metadata` (1:1 normalized stream metadata per asset: `asset_id`, `container_format`, `video_codec`, `audio_codec`, `pixel_format`, `frame_rate_fps`, `duration_secs`, `audio_channels`, `sample_rate`, `bitrate_kbps`, `color_space`).
     - `media_folders` (project folder bins: `id`, `project_id`, `name`, `parent_folder`, `created_at`).
     - `thumbnail_references` (`id`, `asset_id`, `source_fingerprint`, `size_preset`, `width`, `height`, `file_path`, `size_bytes`, `created_at`).
     - `waveform_references` (`id`, `asset_id`, `source_fingerprint`, `bucket_count`, `file_path`, `peaks_json`, `size_bytes`, `created_at`).
     - `proxy_references` (`id`, `asset_id`, `source_fingerprint`, `quality_preset`, `width`, `height`, `file_path`, `size_bytes`, `status`, `created_at`).
     - `import_jobs` (`id`, `project_id`, `total_files`, `completed_files`, `failed_files`, `duplicate_files`, `status`, `error_message`, `created_at`, `completed_at`).
3. **Media Library UI Enhancements**:
   - Grid and List view toggle (`Grid` / `List`).
   - Sorting by `Name`, `Duration`, `File Size`, `Import Date`, or `Type` (ascending/descending).
   - Multi-selection (`Ctrl/Shift` click, `Select All`, batch remove, batch move to folder, batch proxy generation).
   - Rename display label (`display_name` / `name` without renaming or touching the original file on disk).
   - Remove from library (non-destructively removes from project & unlinks timeline references if requested, **never** deleting original user files on disk).
   - Configurable proxy quality selector (`Quarter`, `Half`, `720p`), global proxy enable/disable toggle, and active import/proxy cancellation button.
   - Folder import input & custom folder bin creation.

---

## 2. Design Patterns Architecture

```mermaid
classDiagram
    class MediaImporter {
        +import_batch(project, paths, options, cancel_token, progress_cb) BatchImportReport
        +import_folder(project, folder_path, options, cancel_token, progress_cb) BatchImportReport
    }
    class MediaValidationService {
        +validate_candidate(path) CallistoResult~MediaKind~
        +detect_duplicate(project, path, fingerprint) Option~String~
        +verify_magic_header(path, kind) CallistoResult~()~
    }
    class MediaMetadataService {
        +extract_metadata(path, kind) CallistoResult~ProbedMediaMetadata~
    }
    class ThumbnailGenerator {
        +ensure_thumbnail(asset, size_preset, cache_dir) CallistoResult~ThumbnailReference~
        +invalidate_thumbnails(asset_id, cache_dir) CallistoResult~usize~
    }
    class WaveformGenerator {
        +ensure_waveform(asset, bucket_count, cache_dir) CallistoResult~WaveformReference~
    }
    class ProxyGenerator {
        +generate_proxy(asset, quality, cache_dir, cancel_token, progress_cb) CallistoResult~ProxyReference~
    }
    class MediaCacheService {
        +recover_or_regenerate_asset_cache(asset, cache_dir) CallistoResult~CacheRecoveryReport~
        +enforce_cache_budget(cache_dir, max_bytes) CallistoResult~u64~
    }

    MediaImporter --> MediaValidationService : validates & deduplicates
    MediaImporter --> MediaMetadataService : extracts stream info
    MediaImporter --> ThumbnailGenerator : caches thumbnails
    MediaImporter --> WaveformGenerator : caches waveforms
    MediaImporter --> ProxyGenerator : optional proxy generation
    ThumbnailGenerator --> MediaCacheService : stores & validates
    WaveformGenerator --> MediaCacheService : stores & validates
    ProxyGenerator --> MediaCacheService : stores & validates
```

| Pattern | Application in Phase 2 |
| --- | --- |
| **Strategy Pattern** | `MediaMetadataService` selects between `FfprobeMetadataStrategy` (external `ffprobe` JSON stream inspection) and `NativeContainerMetadataStrategy` (bounded binary parsing for ISO-BMFF, RIFF WAVE/AVI/WebP, EBML MKV/WebM, PNG, JPEG, BMP, FLAC, OGG, MP3, AAC). |
| **Factory Pattern** | Container parser factory dispatches `MediaKind::Video`, `MediaKind::Audio`, and `MediaKind::Image` to specialized header analyzers; thumbnail generator dispatches by `ThumbnailSizePreset` (`Small`, `Medium`, `Large`). |
| **Repository Pattern** | `CallistoDatabase` encapsulates transactional persistence across `media_assets`, `media_metadata`, `media_folders`, `thumbnail_references`, `waveform_references`, `proxy_references`, and `import_jobs`. |
| **Observer Pattern** | Progress callbacks (`FnMut(ImportProgressEvent)` and `FnMut(ProxyProgressEvent)`) report non-blocking batch import and proxy generation progress alongside atomic cancellation flags (`Arc<AtomicBool>`). |
| **Adapter Pattern** | Wraps external `ffmpeg`/`ffprobe` CLI binaries via safe structured argument arrays (never shell interpolation) with deterministic native Rust fallbacks when external binaries are absent. |

---

## 3. Incremental Implementation Steps

1. **Step 1 — Core Media Services (`crates/callisto-core/src/media_services.rs` & `media.rs`)**:
   - Implement `MediaValidationService`, `MediaMetadataService`, `ThumbnailGenerator` (supporting `Small`, `Medium`, `Large` presets + cache hit reuse), `WaveformGenerator` (with disk cache in `<cache_dir>/waveforms/`), `ProxyGenerator` (with `ProxyQualityPreset`: `Quarter`, `Half`, `Standard720p`, progress callback, and cancellation token), `MediaCacheService`, and `MediaImporter` (batch + folder import with duplicate detection and cancellation).
2. **Step 2 — SQLite Migration V3 (`crates/callisto-db/src/migrations.rs` & `repository.rs`)**:
   - Add Migration V3 tables (`media_metadata`, `media_folders`, `thumbnail_references`, `waveform_references`, `proxy_references`, `import_jobs`) and transactional repository methods.
3. **Step 3 — Tauri IPC Commands (`src-tauri/src/commands/media_cmds.rs` & `lib.rs`)**:
   - Add `import_media_batch`, `import_media_folder`, `cancel_media_operation`, `rename_media_asset`, `remove_media_assets`, `create_media_folder`, `generate_asset_proxy_with_quality`, and `recover_media_cache`.
4. **Step 4 — Frontend Store & Media Library UI (`src/store/useProjectStore.ts`, `src/services/ipc.ts`, `src/components/panels/MediaLibraryPanel.tsx`)**:
   - Add Grid/List view toggle, sorting (`name`, `duration`, `size`, `date`, `kind`), multi-select, rename asset label, remove from library (preserving disk files), custom folder bin creation, folder import, proxy quality selector, and batch import progress/cancellation UI.
5. **Step 5 — Comprehensive Automated Tests & Documentation**:
   - Add Rust unit & integration tests covering all 14 supported extensions (`MP4`, `MOV`, `MKV`, `WebM`, `AVI`, `MP3`, `WAV`, `AAC`, `FLAC`, `OGG`, `PNG`, `JPG/JPEG`, `WebP`, `BMP`), corrupted/invalid files, duplicate detection, metadata extraction, multi-size thumbnail cache hit/invalidation, waveform caching, proxy quality & cancellation, missing file detection, SQLite V3 normalized persistence across restart, and cache recovery.
   - Add Vitest UI & workflow tests for Grid/List views, sorting, filtering, batch import, duplicate rejection, rename, non-destructive removal, and proxy generation.
