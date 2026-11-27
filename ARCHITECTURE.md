# Callisto Video Studio — System Architecture

**Product**: Callisto Video Studio  
**Company**: Callisto Software Solution  
**Application Class**: Desktop Non-Linear Video Editor (NLE)  
**Primary Target**: Windows 10/11 x64 (Cross-platform foundation for Linux and macOS)  
**Architecture Version**: 1.0.0 (Phases 1–8 Complete + Senior Engineering Governance)

---

## 1. Architectural Vision & Core Principles

Callisto Video Studio is engineered as an offline-first, non-destructive, modular desktop non-linear editing (NLE) workstation. Unlike web-wrapped demos, all persistent state, project serialization, rational frame-timing calculations, media indexing, database operations, and rendering orchestration reside in native Rust crates, while the React/TypeScript frontend serves as a deterministic, high-DPI GPU-accelerated presentation and interaction shell.

### Tenets
1. **Strict Non-Destructive Editing**: Source media files on disk are treated as immutable read-only assets. Every cut, trim, transform, color grade, and audio adjustment is expressed as an instruction node in the timeline graph.
2. **Rational Integer Frame Timing**: Floating-point timestamps cause cumulative drift in long-form video editing (especially at NTSC rates like `23.976` (`24000/1001`) and `29.97` (`30000/1001`)). Callisto uses integer frame indices paired with rational frame rates (`FrameRate { num, den }`).
3. **Offline-First & Deterministic Recovery**: Projects are saved both to portable `.cvsproj` manifest files and indexed in a local SQLite WAL database with periodic autosave snapshots and crash-recovery journals.
4. **Defense-in-Depth Security**: No arbitrary shell execution is exposed to the frontend. Every Tauri IPC command uses strongly typed request/response structs, canonical path validation, and bounded permissions.
5. **Multi-Crate Rust Workspace & Single-Responsibility Modules**: Major engines are isolated into dedicated Rust workspace crates (`callisto-core`, `callisto-db`, `src-tauri`) and domain-focused command modules (`project_cmds`, `media_cmds`, `timeline_cmds`, `render_cmds`, `ai_cmds`, `system_cmds`) so they can be unit-tested headlessly without spinning up a WebView window.

### Implemented Design Patterns
| Design Pattern | Module / Location | Engineering Problem Solved |
| --- | --- | --- |
| **Command Pattern** | `crates/callisto-core/src/command.rs` (`TimelineCommand`, `CommandHistory`) & `src/store/useProjectStore.ts` | Encapsulates all 18 track and clip timeline mutations (`AddTrack`, `DeleteTrack`, `RenameTrack`, `ReorderTrack`, `SetTrackFlags`, `AddClip`, `InsertClipRipple`, `DeleteClip`, `DuplicateClip`, `SplitClip`, `TrimClip`, `MoveClip`, `SlipClip`, `RollEdit`, `RippleDeleteClip`, `GroupClips`, `UngroupClips`, `AddMarker`) with bounded undo/redo snapshot stacks. |
| **Rational Time & Domain Entities** | `crates/callisto-core/src/time.rs` (`FrameRate`, `TimelinePosition`, `TimeRange`) & `crates/callisto-core/src/timeline.rs` (`Timeline`, `Sequence`, `Track`, `Clip`, `ClipSource`, `Transition`, `Keyframe`) | Enforces integer frame-accurate arithmetic across `24`, `25`, `30`, `50`, `60`, `23.976`, and `29.97` FPS with zero floating-point drift, paired with modular timeline UI virtualization (`TimelineRuler`, `TimelineTrackHeader`, `TimelineClipBlock`, `TimelineContextMenu`) and separated playback synchronization (`PlaybackSyncController`). |
| **Finite State Machine (FSM)** | `crates/callisto-core/src/render.rs` (`ExportJobState::can_transition_to`, `transition_to`) | Enforces explicit valid state transitions (`Queued -> CompilingGraph -> RenderingFrames -> MixingAudio -> EncodingContainer -> ValidatingOutput -> Completed / Failed / Cancelled`) and prevents invalid mutations on terminal states. |
| **Phase 5 Separated Render Pipeline** | `crates/callisto-core/src/render.rs` | Separates `ExportConfigurationValidator` (even YUV420p dimensions, 480p–4K, 24–60 FPS), `TimelineCompiler`, `RenderGraph`, `VideoFrameRenderer`, `AudioRenderer` (48 kHz stereo PCM mixer), `EncoderSelectionStrategy` (NVENC/QSV/AMF -> software fallback), `ContainerMuxer` (atomic `.tmp` MP4/MOV/WAV muxing), and `RenderProgressService` (stage % and ETA). |
| **Builder Pattern** | `crates/callisto-core/src/render.rs` (`ExportSettingsBuilder`) | Fluent construction and invariant validation (output path, even pixel dimensions, positive bitrates) for complex export configurations. |
| **Strategy & Adapter Patterns (Media, Render & AI)** | `crates/callisto-core/src/media_services.rs` (`MediaMetadataService`), `crates/callisto-core/src/render.rs` (`HardwareEncodingCapabilities`) & `crates/callisto-core/src/ai.rs` (`AiProvider`, `LocalAiProvider`, `RemoteAiProvider`, `SpeechRecognitionService`, `SubtitleTranslationService`, `SilenceDetectionService`, `BackgroundRemovalService`, `AudioIntelligenceService`, `AiEditingAssistant`) | Runtime selection between `ffprobe` and native binary header probing (`MP4`, `MOV`, `MKV`, `WebM`, `AVI`, `MP3`, `WAV`, `AAC`, `FLAC`, `OGG`, `PNG`, `JPG/JPEG`, `WebP`, `BMP`), between hardware and software video encoders, and between 100% offline local AI and consented HTTPS external AI providers with SRT/VTT subtitle interchange. |
| **Single-Responsibility Media Services** | `crates/callisto-core/src/media_services.rs` | Separates `MediaValidationService`, `MediaMetadataService`, `ThumbnailGenerator`, `WaveformGenerator`, `ProxyGenerator`, `MediaCacheService`, and `MediaImporter` with zero God classes. |
| **Phase 4 & 6 Editing & VFX Subsystems** | `crates/callisto-core/src/editing_subsystems.rs`, `crates/callisto-core/src/project.rs` & `src/components/panels/inspector/` | Separates `TransformSubsystem`, `CropSubsystem`, `SpeedSubsystem`, `EffectsSubsystem` (13 effects via `EffectEvaluationStrategy`), `TransitionSubsystem`, `KeyframeSubsystem`, `ColorGradingSubsystem`, `ColorScopeAnalyzer` (24-column Luma Waveform IRE, 16-bin Histogram, Chroma Vectorscope), `AudioEditingSubsystem` (constant-power stereo pan & peak meters), `TextGraphicsSubsystem`, `CompositingSubsystem` (`BlendMode`, PiP presets, keyframe-animated masks), `MotionTrackerSubsystem` (trajectory solving, occlusion recovery, transform/mask binding), and circular nested sequence DAG cycle validation (`would_create_circular_nesting`). |
| **Repository Pattern** | `crates/callisto-db/src/repository.rs` (`CallistoDatabase`) | Isolates all SQLite WAL queries, schema migrations (V1–V3 including normalized `media_metadata`, `media_folders`, `thumbnail_references`, `waveform_references`, `proxy_references`, and `import_jobs`), recent projects, preferences, cache tracking, and export job records behind a thread-safe repository interface. |
| **Facade Pattern** | `ProjectService`, `RenderEngine`, `AiEngine`, `ProductionEngine` | Provides clean, high-level domain APIs over file I/O, crash recovery journals, multi-track compilation, audio mixing, and cryptographic release verification. |

---

## 2. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Frontend["React 18 + TypeScript + Zustand Frontend"]
        Shell["Application Shell & Window Chrome"]
        Menu["Top Menu & Command Palette"]
        Toolbar["Main NLE Toolbar & Shortcuts"]
        MediaUI["Media Library & Asset Browser"]
        PreviewUI["Preview Monitor & Timecode Transport"]
        TimelineUI["Multi-Track Timeline Editor"]
        InspectorUI["Inspector, Effects, Color & Audio Panels"]
        ProjectModal["Project Manager & Settings Dialogs"]
        State["Zustand Typed Stores + IPC Bridge"]
    end

    subgraph IPC["Tauri 2 Secure IPC Boundary"]
        Commands["Typed Tauri Commands (project, db, media, timeline, system)"]
    end

    subgraph Backend["Rust Workspace (Native Core)"]
        AppCrate["src-tauri (Tauri Host & IPC Router)"]
        CoreCrate["callisto-core (Domain Models, Rational Timing, Project Engine, Autosave)"]
        DbCrate["callisto-db (SQLite WAL, Migrations, Repositories, Cache Metadata)"]
        FutureEngines["Phase 2-7 Engines (Media, Timeline, Render, Audio, GPU, Plugin, AI)"]
    end

    subgraph Storage["Local Persistence & OS Resources"]
        SQLite[("SQLite Database (callisto.db)")]
        CVSProj[(".cvsproj Project Files & Backups")]
        CacheDir[("Proxy & Thumbnail Cache Directory")]
        FFmpegBin["FFmpeg / Hardware Decode Pipeline"]
    end

    Shell & Menu & Toolbar & MediaUI & PreviewUI & TimelineUI & InspectorUI & ProjectModal --> State
    State <--> Commands
    Commands --> AppCrate
    AppCrate --> CoreCrate
    AppCrate --> DbCrate
    CoreCrate <--> CVSProj
    DbCrate <--> SQLite
    CoreCrate --> CacheDir
    FutureEngines --> FFmpegBin
```

---

## 3. Repository & Folder Structure

```text
callisto-video-studio/
├── Cargo.toml                      # Root Rust workspace manifest
├── package.json                    # Frontend dependencies & scripts
├── tsconfig.json                   # Strict TypeScript configuration
├── vite.config.ts                  # Vite + Vitest configuration
├── tailwind.config.js              # Callisto dark theme design tokens
├── postcss.config.js               # PostCSS setup
├── index.html                      # Entry HTML shell
├── crates/
│   ├── callisto-core/              # Core domain models, rational time, .cvsproj engine, recovery
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── error.rs            # Unified domain errors
│   │       ├── time.rs             # Rational FrameRate, Timecode, frame math
│   │       ├── project.rs          # .cvsproj v1 schema, validation, relative path resolution
│   │       ├── timeline.rs         # Sequences, tracks, clips, transforms, effects, keyframes
│   │       ├── media.rs            # Media asset models, missing-media detector & relinker
│   │       ├── plugin.rs           # Extensible plugin manifest & security validation schema
│   │       └── service.rs          # File I/O, atomic save, backup snapshots, crash recovery
│   └── callisto-db/                # SQLite persistence layer
│       ├── Cargo.toml
│       └── src/
│           ├── lib.rs
│           ├── migrations.rs       # Versioned schema migrations (v1)
│           └── repository.rs       # Projects, recent projects, preferences, cache & export jobs
├── src-tauri/                      # Tauri v2 desktop host crate
│   ├── Cargo.toml
│   ├── build.rs
│   ├── tauri.conf.json             # Window configuration, CSP, capabilities
│   ├── capabilities/
│   │   └── default.json            # Principle-of-least-privilege Tauri v2 permissions
│   ├── icons/                      # Application icons
│   └── src/
│       ├── main.rs                 # Binary entrypoint
│       ├── lib.rs                  # Tauri builder, state initialization, logging
│       ├── state.rs                # Thread-safe AppState (Database, ProjectService, SystemInfo)
│       └── commands/
│           ├── mod.rs
│           ├── project_cmds.rs     # Create, open, save, save-as, snapshot, relink, autosave
│           ├── timeline_cmds.rs    # Track & clip mutation commands with validation
│           └── system_cmds.rs      # Preferences, diagnostics, FFmpeg & GPU capability probe
└── src/                            # React + TypeScript Frontend
    ├── main.tsx
    ├── App.tsx
    ├── index.css
    ├── types/
    │   └── callisto.ts             # Strictly typed models mirroring Rust serde structs
    ├── services/
    │   └── ipc.ts                  # Typed Tauri invoke wrapper with browser test fallback
    ├── store/
    │   ├── useWorkspaceStore.ts    # Panel layouts, active tools, zoom, transport, shortcuts
    │   ├── useProjectStore.ts      # Active .cvsproj state, dirty tracking, undo/redo stack
    │   └── useNotificationStore.ts # Toast & diagnostic notification queue
    ├── components/
    │   ├── shell/
    │   │   ├── TopMenuBar.tsx      # Window titlebar, File/Edit/View/Tools/Window/Help menus
    │   │   ├── MainToolbar.tsx     # Selection, Split, Trim, Crop, Text, Shape, Hand, Zoom
    │   │   └── StatusBar.tsx       # Autosave indicator, FPS, memory/cache status, notifications
    │   ├── panels/
    │   │   ├── MediaLibraryPanel.tsx   # Asset browser, folders, search, missing media relink
    │   │   ├── PreviewMonitorPanel.tsx # Real-time canvas monitor, transport, timecode, quality
    │   │   ├── InspectorPanel.tsx      # Transform, Effects, Color, Audio, Text tabs
    │   │   └── TimelinePanel.tsx       # Multi-track ruler, playhead, video/audio/text tracks
    │   └── modals/
    │       ├── ProjectManagerModal.tsx # New/Open/Recent projects, resolution & FPS presets
    │       ├── SettingsModal.tsx       # Preferences, cache limits, autosave, shortcuts
    │       └── ExportModal.tsx         # Export configuration & queue overview
    └── test/
        ├── setup.ts
        └── App.test.tsx            # Component & workflow verification tests
```

---

## 4. Detailed Subsystem Specifications

### 4.1 Rational Timing & Frame Engine (`callisto-core::time`)
- **`FrameRate`**: Represented as `{ num: u32, den: u32 }`.
  - Presets: `24/1`, `25/1`, `30/1`, `50/1`, `60/1`, `24000/1001` (23.976 fps), `30000/1001` (29.97 fps).
- **Frame-Accurate Math**:
  - All clip positions (`start_frame`, `duration_frames`, `source_in_frame`, `source_out_frame`) are stored as `i64` frame counts relative to the sequence frame rate.
  - Conversion helpers `frames_to_timecode(frame, rate) -> "HH:MM:SS:FF"` and `timecode_to_frames(tc, rate) -> Result<i64>` provide deterministic SMPTE non-drop/drop-aware formatting.

### 4.2 Versioned `.cvsproj` Project Format (`callisto-core::project`)
- Every project file uses the `.cvsproj` extension and contains a self-describing JSON manifest with:
  - `schema_version`: Integer schema version (`1`) for forward-compatible migrations.
  - `app_version`: Semantic version of Callisto Video Studio that wrote the file.
  - `metadata`: UUID, project name, author, created/updated UTC timestamps, project notes.
  - `settings`: Resolution (`width`, `height`), `FrameRate`, `AspectRatio`, color space (`Rec709`), sample rate (`48000 Hz`), audio channels (`2`), autosave interval, proxy mode.
  - `media_assets`: Map/vector of imported `MediaAsset` items storing both absolute path, project-relative path (when under the project directory), file size, SHA-256/fast fingerprint, media kind (`Video`, `Audio`, `Image`), stream metadata, and online/missing status.
  - `sequences`: Vector of `Sequence` objects (supporting nested sequences), each containing ordered `Track` items (`Video`, `Audio`, `Text`) and `Clip` items with non-destructive `Transform2D`, `CropRect`, `AudioProperties`, `ColorGrading`, `EffectInstance` stacks, and `Keyframe` curves.
- **Atomic Writes & Backups**:
  - Saving a project writes to `<filename>.cvsproj.tmp` first, flushes to disk, and atomically renames to `<filename>.cvsproj`.
  - Backup snapshots are written to `<project_dir>/.callisto/backups/<timestamp>_<name>.cvsproj`.

### 4.3 SQLite Database Layer (`callisto-db`)
- Powered by `rusqlite` (`bundled` SQLite 3 with WAL mode and `FOREIGN_KEYS = ON`).
- Schema Tables (Migration V1):
  - `schema_migrations (version PRIMARY KEY, applied_at)`
  - `projects (id PRIMARY KEY, name, file_path UNIQUE, width, height, fps_num, fps_den, aspect_num, aspect_den, duration_frames, last_opened_at, created_at, updated_at, is_Pinned, backup_count)`
  - `media_assets (id PRIMARY KEY, project_id, name, absolute_path, relative_path, media_kind, duration_frames, width, height, file_size_bytes, checksum, is_missing, proxy_path, thumbnail_path, created_at)`
  - `sequences (id PRIMARY KEY, project_id, name, width, height, fps_num, fps_den, duration_frames, created_at)`
  - `tracks (id PRIMARY KEY, sequence_id, name, track_kind, track_index, is_locked, is_muted, is_solo, is_visible, height_px)`
  - `clips (id PRIMARY KEY, track_id, asset_id, name, start_frame, duration_frames, source_in_frame, source_out_frame, speed, transform_json, effects_json, keyframes_json)`
  - `export_jobs (id PRIMARY KEY, project_id, output_path, format, codec, width, height, fps_num, fps_den, bitrate_kbps, status, progress_pct, error_message, created_at, completed_at)`
  - `user_preferences (key PRIMARY KEY, value_json, updated_at)`
  - `cache_entries (id PRIMARY KEY, cache_kind, source_hash, file_path, size_bytes, last_accessed_at)`

### 4.4 Tauri IPC Command Contract (`src-tauri::commands`)
All commands return `Result<T, String>` with structured error messages and never expose raw shell invocation:

| Command Name | Input Payload | Return Payload | Purpose |
| --- | --- | --- | --- |
| `get_system_capabilities` | `()` | `SystemCapabilities` | Probes OS, CPU cores, memory, FFmpeg availability, GPU backend |
| `create_project` | `CreateProjectRequest` | `ProjectDocument` | Creates a new `.cvsproj`, initializes default tracks, records in SQLite |
| `open_project` | `{ path: String }` | `ProjectDocument` | Loads `.cvsproj`, checks missing media, updates recent projects |
| `save_project` | `{ project: ProjectDocument, path?: String }` | `SaveProjectResponse` | Atomically saves `.cvsproj` and syncs metadata to SQLite |
| `create_backup_snapshot` | `{ project: ProjectDocument }` | `BackupInfo` | Creates a timestamped `.cvsproj` backup snapshot |
| `list_recent_projects` | `()` | `Vec<RecentProjectRecord>` | Lists recent projects from SQLite and verifies if files exist on disk |
| `rename_project` | `{ project_id: String, new_name: String }` | `ProjectDocument` | Renames active project and updates SQLite index |
| `detect_missing_media` | `{ project: ProjectDocument }` | `Vec<MissingMediaReport>` | Checks disk presence for all referenced media assets |
| `relink_missing_media` | `{ project: ProjectDocument, asset_id: String, new_path: String }` | `ProjectDocument` | Validates and relinks a missing media asset to a new file path |
| `register_media_asset` | `{ project: ProjectDocument, file_path: String }` | `ProjectDocument` | Validates supported extension, inspects file metadata, adds to project |
| `add_timeline_track` | `{ project: ProjectDocument, track_kind: TrackKind, name?: String }` | `ProjectDocument` | Appends a new Video, Audio, or Text track to the active sequence |
| `add_timeline_clip` | `AddClipRequest` | `ProjectDocument` | Places a clip on a track with frame-accurate bounds |
| `split_timeline_clip` | `{ project: ProjectDocument, clip_id: String, split_frame: i64 }` | `ProjectDocument` | Non-destructively splits a clip at `split_frame` into two clips |
| `get_user_preferences` | `()` | `UserPreferences` | Loads application preferences from SQLite |
| `save_user_preferences` | `{ prefs: UserPreferences }` | `UserPreferences` | Persists application preferences in SQLite |
| `clear_application_cache` | `()` | `CacheCleanupReport` | Purges expired cache entries in SQLite and cache directory |

---

## 5. Preview & Rendering Pipeline Architecture (Phases 1–5 Blueprint)

### Separate Pipelines
1. **Interactive Preview Pipeline**:
   - Evaluates the active `Sequence` at playhead frame `F`.
   - Identifies visible video/text tracks and active audio tracks overlapping `F`.
   - Decodes or fetches cached proxy frames (`1/1`, `1/2`, `1/4` playback quality).
   - Applies non-destructive transform (`Position`, `Scale`, `Rotation`, `Opacity`, `Crop`), color grading, and active effect stack on the preview canvas / GPU compositor.
2. **Final Export Rendering Pipeline**:
   - Compiles the `Sequence` into an immutable `RenderGraph`.
   - Spawns a background worker connected to an `ExportJob` record in SQLite.
   - Invokes FFmpeg via structured argument arrays (never shell string interpolation) to decode full-resolution source assets, execute filtergraphs, mix multi-track audio at 48 kHz, encode to H.264/H.265 MP4/MOV, and validate output container integrity.

---

## 6. Key Technical Risks & Architectural Decisions

| Risk / Decision Area | Decision Made | Mitigation Strategy |
| --- | --- | --- |
| **NTSC Frame Drift** | Integer `i64` frame counts + rational `FrameRate { num, den }` | All edits snap to integer frame boundaries; rational arithmetic used for wall-clock conversion. |
| **FFmpeg Availability & Licensing** | Dynamic probe of system/bundled FFmpeg binary; LGPLv2.1 dynamic linking compliance | `get_system_capabilities` reports exact FFmpeg status; `LICENSES.md` documents LGPLv2.1 vs GPL build requirements. |
| **Crash During Project Save** | Atomic write-then-rename + SQLite WAL + `.callisto/backups/` snapshots | Original `.cvsproj` is never truncated in-place; partial writes fail safely in `.tmp`. |
| **UI Responsiveness with Multi-Track Timelines** | Resizable split panels + virtualized/canvas-assisted timeline rulers + Zustand selectors | Heavy file and DB operations execute asynchronously on Rust background threads via Tauri IPC. |
| **Untrusted Paths / Arbitrary File Access** | Canonical path sanitization + extension allowlist in `callisto-core` | Rejects path traversal, unsupported file types, and empty files before adding to project state. |
