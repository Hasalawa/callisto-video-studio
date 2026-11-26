# Changelog

All notable changes to **Callisto Video Studio** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0.0-beta.1] - 2026-11-26 (Phase 8: Production Release Candidate)

### Added
- **Production Readiness Audit, 60 FPS Benchmark & Cryptographic Update Verifier (`callisto-core::release`)**:
  - `ProductionEngine::run_production_readiness_audit` & `ProductionEngine::run_timeline_benchmark`: Automated 6-point security audit (`SEC-01..SEC-06`) and microsecond per-frame timeline evaluation benchmark verifying real-time 60+ FPS compliance.
  - `SignedUpdateManifest::verify`: Enforces HTTPS download URLs, 64-character SHA-256 checksum payload verification, 64-byte Ed25519 cryptographic signature validation, and backward-compatible `.cvsproj` schema version checks.
- **Windows Installer Packaging, File Associations & Release Profile (`tauri.conf.json`, `Cargo.toml`, `RELEASE_CHECKLIST.md`)**:
  - Configured Windows NSIS (`.exe` with LZMA compression) and WiX (`.msi`) installer targets, `.cvsproj` file association, and SHA-256 + DigiCert RFC-3161 code signing settings.
  - Added `[profile.release]` with `opt-level = 3`, `lto = "thin"`, `codegen-units = 1`, and `panic = "abort"`.
  - Added live Production Release Audit, Performance Benchmark, and Signed Update Verifier UI in `SettingsModal.tsx` and authored `RELEASE_CHECKLIST.md`.

---

## [0.7.0] - 2026-11-26 (Phase 7: AI Features Release)

### Added
- **Modular Offline-First AI Engine (`callisto-core::ai`)**:
  - `AiEngine::generate_auto_subtitles` & `AiEngine::translate_sequence_subtitles`: Generates frame-aligned subtitle clips on the sequence Text track and translates captions across `ES`, `FR`, `DE`, `JA`, and `SI` offline.
  - `AiEngine::detect_silence_intervals` & `AiEngine::detect_scenes_and_split`: Analyzes audio waveform amplitude dips for dead-air silence intervals and detects scene cut boundaries with non-destructive clip splitting.
  - `AiEngine::apply_ai_background_removal` & `AiEngine::apply_ai_noise_reduction`: Applies portrait segmentation mattes and vocal presence / broadband noise reduction EQ.
  - `AiEngine::generate_text_to_speech_clip` & `AiEngine::suggest_smart_highlights`: Synthesizes physical 48 kHz stereo PCM `.wav` voiceovers onto the Audio track and ranks high-engagement sequence segments.
- **Callisto AI Studio Workspace (`AiStudioModal.tsx`, `src-tauri`)**:
  - Added 8 Tauri IPC AI commands (`ai_generate_subtitles`, `ai_translate_subtitles`, `ai_detect_silence`, `ai_detect_scenes`, `ai_remove_background`, `ai_reduce_noise`, `ai_text_to_speech`, `ai_suggest_highlights`) and the interactive `AI Studio` modal launched from the main toolbar.

---

## [0.6.0] - 2026-11-26 (Phase 6: Advanced Editing Release)

### Added
- **Layer Masking, Chroma Key & Variable Speed Ramping (`callisto-core::timeline`)**:
  - `MaskShape` (`Rectangle`, `Ellipse`, `Polygon`) with feathering, expansion, opacity, and inversion.
  - `ChromaKeyConfig` for green/blue screen keying with similarity, smoothness, spill suppression, and edge feathering.
  - `SpeedRampPoint` with `Clip::evaluate_speed_at_local_frame` and `Clip::integrate_speed_ramp_frames` trapezoidal integration for frame-accurate variable speed ramping.
- **Advanced Color Grading, Motion Graphics, Advanced Transitions & Nested Sequences**:
  - Added `Lift`, `Gamma`, and `Gain` color wheels (`ColorWheelOffset`), `RgbCurvePoint` luma curves, and real-time `LUMA / RGB PARADE` scopes in `PreviewMonitorPanel`.
  - Added `MotionGraphicShape` vector overlays (`CalloutFrame`, `CinemaLetterbox`, `LowerThirdBanner`, `HighlightRing`) and `WipeLeft`, `WipeRight`, `SpinIn`, `SpinOut` transitions.
  - Added `ProjectDocument::create_nested_sequence` and multi-sequence tab navigation in `TimelinePanel`.

---

## [0.5.0] - 2026-11-26 (Phase 5: Rendering & Export Release)

### Added
- **Timeline Render Compiler & Export Pipeline (`callisto-core::render`)**:
  - `RenderEngine::compile_timeline`: Compiles visible video/text tracks and audible audio tracks into `CompiledRenderPlan` with structured FFmpeg argument arrays (`-movflags +faststart`, `-pix_fmt yuv420p`, `H.264`/`H.265`, `480p`/`720p`/`1080p`/`1440p`/`4K`, `24`/`25`/`30`/`50`/`60` FPS).
  - `HardwareEncodingCapabilities::detect`: Probes `ffmpeg -encoders` for `h264_nvenc`, `hevc_nvenc`, `h264_qsv`, `hevc_qsv`, `h264_amf`, and `hevc_amf` with automatic runtime fallback to software encoding if a hardware encoder fails.
  - `RenderEngine::mix_audio_buffer`: Mixes multi-track audio buses at 48 kHz stereo with constant-power panning, dB volume/gain, fade-in/out envelopes, 3-band EQ, and soft limiting.
  - `RenderEngine::execute_export` & `RenderEngine::validate_exported_file`: Executes rendering with milestone progress callbacks, atomic cancellation (`AtomicBool`) with partial output cleanup, overwrite protection, and binary container validation via `probe_media_file`.
- **SQLite Export Queue & Upgraded Export Manager UI (`callisto-db`, `src-tauri`, `ExportModal.tsx`)**:
  - Added `update_export_job_status`, `get_hardware_encoding_capabilities`, `compile_render_plan`, and `cancel_export_job` Tauri IPC commands.
  - Upgraded `ExportModal.tsx` with live compiled render graph preview, hardware encoder status badge, audio bitrate/quality profile selectors, overwrite protection toggle, progress bars, and job cancellation.

---

## [0.4.0] - 2026-11-25 (Phase 4: Editing Features Release)

### Added
- **Non-Destructive Frame Evaluator & Keyframe Curve Engine (`callisto-core::timeline`)**:
  - `Clip::evaluate_property` & `Clip::evaluate_at_timeline_frame`: Evaluates keyframe curves (`Linear`, `Bezier`, `EaseIn`, `EaseOut`, `Hold`), speed/reverse/freeze-frame time remapping, entry/exit transition envelopes, color grading, and audio dB/fade envelopes at any integer frame.
  - `Sequence::evaluate_frame`: Evaluates all visible and audible tracks (respecting track mute, solo, and visibility) at a given playhead frame.
- **Transitions, Effects Stack, Color LUTs, 3-Band Audio EQ & Animated Titles**:
  - Entry and Exit transitions (`FadeIn`, `FadeOut`, `CrossDissolve`, `ZoomIn`, `ZoomOut`, `SlideLeft`, `SlideRight`, `BlurTransition`).
  - Effect intensity controls (`0..100%`) and live canvas blur/grade evaluation in `PreviewMonitorPanel`.
  - Color grading controls for `Whites`, `Blacks`, `Hue`, and `.cube` 3D LUT presets.
  - 3-band Audio Equalizer (`Low 100Hz`, `Mid 1.2kHz`, `High 8kHz`), Input Trim Gain, and Voice Isolation / Noise Reduction toggle.
  - Motion graphics text templates (`Title`, `LowerThird`, `Subtitle`, `CalloutBadge`) and reveal animations (`Typewriter`, `FadeUp`, `ScalePop`).

---

## [0.3.0] - 2026-11-25 (Phase 3: Timeline Engine Release)

### Added
- **Frame-Accurate Multi-Track Timeline Engine (`callisto-core::timeline`)**:
  - `Sequence::compute_magnetic_snap`: Deterministic magnetic snapping to timeline start (`0`), playhead, sequence markers, and all clip start/end edges across tracks.
  - `Sequence::move_clip`: Intra-track and cross-track clip movement with automatic linked clip group (`group_id`) synchronization and lock enforcement.
  - `Sequence::trim_clip`, `Sequence::slip_clip`, `Sequence::roll_edit_clips`, and `Sequence::ripple_delete_clip`: Non-destructive frame-accurate trimming, slip editing, dual-clip roll editing, and ripple deletion.
  - `Sequence::group_clips`, `Sequence::ungroup_clips`, and `Sequence::add_marker`: Linked clip groups and timeline cue markers.
- **Tauri IPC & Interactive Timeline UI (`src-tauri`, `TimelinePanel.tsx`, `MainToolbar.tsx`)**:
  - Drag-and-drop media assets directly from `MediaLibraryPanel` onto any unlocked track lane, plus cross-track clip dragging.
  - Interactive left and right clip trim handles, magnetic snap HUD indicator, timeline ruler markers, frame nudge (`-5f`/`+5f`), slip (`+10f`), Ripple Delete (`Shift+Delete`), Clip Grouping (`Shift+Click`), Copy/Paste (`Ctrl+C`/`Ctrl+V`), Undo/Redo (`Ctrl+Z`/`Ctrl+Y`), and periodic autosave checkpoints.

---

## [0.2.0] - 2026-11-25 (Phase 2: Media Management Release)

### Added
- **Real Media Probing Engine (`callisto-core::media_processor`)**:
  - Native binary container & header parser + `ffprobe` integration supporting Video (`MP4`, `MOV`, `MKV`, `WebM`, `AVI`), Audio (`WAV`, `MP3`, `AAC`, `FLAC`, `OGG`), and Images (`PNG`, `JPEG`, `JPG`, `WebP`, `BMP`).
  - Extracts real container duration (`mvhd` timescale/duration, RIFF `WAVE` `fmt `/`data` chunks), pixel dimensions (`tkhd`, `IHDR`, JPEG `SOF0`, BMP DIB header), codec name, pixel format, audio channels, sample rate, and bitrate using bounded file reads and `Seek` without loading large files into RAM.
  - Rejects corrupted or invalid media files gracefully with structured validation errors.
- **Thumbnail, Audio Waveform & Proxy Generation**:
  - Generates physical 160×90 RGBA `.png` thumbnail files on disk under `<app_data>/cache/thumbnails/` using real PNG decoding/downscaling, FFmpeg frame extraction, or stream waveform spectrograms.
  - Extracts 48-bucket normalized audio waveform peaks from real audio sample data via `SeekFrom::Start` and renders waveforms in both the Media Library and Timeline audio tracks.
  - Generates quarter-resolution proxy files under `<app_data>/cache/proxies/` with `ProxyStatus` tracking (`None`, `Generating`, `Ready`, `Failed`).
- **SQLite Schema Migration V2 & Cache Manager (`callisto-db`)**:
  - Added Migration V2 extending `media_assets` with `codec_name`, `pixel_format`, `audio_channels`, `sample_rate`, `bitrate_kbps`, `proxy_status`, `folder`, and `waveform_json`.
  - Added `record_cache_entry`, `get_cache_stats`, and physical file deletion in `clear_cache_entries`.
- **Upgraded Media Library, Source Preview & Cache UI**:
  - Added drag-and-drop file importing, native file browser input, real sample MP4/WAV generator, folder bins (`Video`, `Audio`, `Images`, `B-Roll`, `VFX`), background worker counter, Source Monitor preview mode, proxy generation trigger, and Media Cache statistics/purge in Settings.

---

## [0.1.0] - 2026-11-25 (Phase 1: Foundation Release)

### Added
- **Rust Multi-Crate Workspace**:
  - `callisto-core`: Rational integer frame-timing engine (`24`, `25`, `30`, `50`, `60`, `23.976`, `29.97` FPS), SMPTE timecode converter, `.cvsproj` v1 manifest serializer, atomic project saving, backup snapshot generator, missing-media detector and relinker, non-destructive multi-track timeline models (Video, Audio, Text tracks; Clip split, trim, transform, crop, color grading, audio properties, effects, keyframes), and plugin manifest security validator.
  - `callisto-db`: Embedded SQLite 3 persistence engine with WAL mode, schema migration runner (Migration V1 covering `projects`, `media_assets`, `sequences`, `tracks`, `clips`, `export_jobs`, `user_preferences`, and `cache_entries`), transactional project indexing, and cache management.
  - `src-tauri`: Tauri v2 desktop application host with least-privilege capabilities, structured `tracing` diagnostics, and strongly typed IPC commands.
- **Professional Desktop Dark NLE User Interface**:
  - Custom application shell with Top Menu Bar (`File`, `Edit`, `View`, `Tools`, `Window`, `Help`), window controls, and keyboard shortcut handler.
  - Main NLE Toolbar with active tool selection (`Select`, `Split`, `Trim`, `Crop`, `Text`, `Shape`, `Hand`), undo/redo stack, magnetic snap toggle, and timeline zoom slider.
  - Resizable, collapsible 4-zone workspace panels (Left Media Library, Center Preview Monitor, Right Inspector, Bottom Multi-Track Timeline) with draggable dividers.
  - Interactive HTML5 Canvas Preview Monitor rendering active timeline video, image, and text layers with real-time non-destructive Transform (`Position`, `Scale`, `Rotation`, `Opacity`, `Crop`), Color Grading (`Exposure`, `Contrast`, `Saturation`, `Temperature`, `Tint`), playback transport, frame stepping, playback quality selector (`Full`, `Half`, `Quarter`), and SMPTE timecode readout.
  - Multi-Track Timeline Editor supporting multiple Video, Audio, and Text tracks, track lock/mute/solo/visibility toggles, playhead scrubbing, clip addition, non-destructive clip splitting at the playhead, frame-accurate trimming, and clip duplication/deletion.
  - Complete Project Management workflow: Create New Project (with resolution, rational FPS, and aspect ratio presets), Open `.cvsproj`, Save, Save As, Rename, Recent Projects list, Backup Snapshots, Autosave, and Missing Media Detection & Relinking.
- **Documentation & Test Suites**:
  - Comprehensive `ARCHITECTURE.md`, `ROADMAP.md`, `DEVELOPMENT.md`, `SECURITY.md`, `LICENSES.md`, `CONTRIBUTING.md`, and `README.md`.
  - Rust unit and integration test suites (`callisto-core` and `callisto-db`) and Frontend Vitest + React Testing Library test suite.
