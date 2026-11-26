# Callisto Video Studio — Product Roadmap & Implementation Plan

**Product**: Callisto Video Studio  
**Organization**: Callisto Software Solution  
**Current Phase**: Phase 8 — Production Release (All 8 Phases Completed & Verified)

---

## Phase Overview

```mermaid
flowchart LR
    P1["Phase 1: Foundation"] --> P2["Phase 2: Media Management"]
    P2 --> P3["Phase 3: Timeline Engine"]
    P3 --> P4["Phase 4: Editing Features"]
    P4 --> P5["Phase 5: Rendering & Export"]
    P5 --> P6["Phase 6: Advanced Editing"]
    P6 --> P7["Phase 7: AI Features"]
    P7 --> P8["Phase 8: Production Release"]
```

---

## Phase 1: Foundation (Current Phase)

### Implementation Checklist
- [x] Inspect workspace and verify Windows 10/11 x64 development toolchain (Node.js, npm, Rust/Cargo, MSVC BuildTools, Git).
- [x] Author comprehensive architecture and governance documentation (`ARCHITECTURE.md`, `ROADMAP.md`, `DEVELOPMENT.md`, `SECURITY.md`, `LICENSES.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `README.md`).
- [x] Configure multi-crate Rust workspace (`crates/callisto-core`, `crates/callisto-db`, `src-tauri`).
- [x] Implement rational integer frame timing engine (`24`, `25`, `30`, `50`, `60`, `23.976`, `29.97` FPS).
- [x] Implement `.cvsproj` v1 structured project format with atomic file saving, backup snapshots, crash recovery metadata, missing-media detection, and relinking.
- [x] Implement SQLite persistence layer (`callisto-db`) with versioned migrations, WAL mode, recent projects index, export jobs table, cache metadata registry, and user preferences.
- [x] Configure Tauri 2 desktop host with secure capabilities, window controls, structured logging, and strongly typed IPC commands.
- [x] Build Callisto Video Studio dark professional UI shell in React + TypeScript + Tailwind CSS + Zustand:
  - Top Menu Bar (`File`, `Edit`, `View`, `Tools`, `Window`, `Help`) & window controls
  - Main NLE Toolbar (`Select`, `Split`, `Trim`, `Crop`, `Text`, `Shape`, `Hand`, `Zoom`, `Undo/Redo`, `Snap`)
  - Left Media Library Panel (Category filtering: Video, Audio, Images; Search; Import; Missing-Media Relink badge)
  - Center Preview Monitor Panel (Real-time HTML5 Canvas compositor preview, transport controls, frame stepping, SMPTE timecode display, playback quality selector `Full`/`Half`/`Quarter`, aspect ratio frame guides, fullscreen toggle)
  - Right Inspector Panel (Transform, Crop, Speed, Effects stack, Color Grading controls, Audio properties, Text properties)
  - Bottom Multi-Track Timeline Panel (Video, Audio, and Text tracks; track lock/mute/solo/visibility controls; playhead scrubbing; clip selection, non-destructive split, trim, and zoom; draggable panel splitters)
  - Project Manager Modal (Create New Project with Resolution/FPS/Aspect presets, Open `.cvsproj`, Recent Projects list, Rename, Backup Snapshot)
  - Settings & Diagnostics Modal (Autosave interval, cache limits, hardware capability status, keyboard shortcuts)
- [x] Write and execute Rust unit/integration tests and Frontend Vitest + React Testing Library tests.

---

## Phase 2: Media Management (Completed & Verified)
- [x] Real container & header stream probing (`probe_media_file` supporting `ffprobe` and native binary parsing for ISO-BMFF `MP4`/`MOV`, RIFF `WAV`/`AVI`/`WebP`, `PNG`, `JPEG`, `BMP`, `FLAC`, `OGG`, `MP3`) extracting duration, resolution, codec, pixel format, audio channels, sample rate, and bitrate without loading large files into RAM.
- [x] Physical 160×90 RGBA PNG thumbnail extraction (`generate_thumbnail_png`) stored in `.callisto/cache/thumbnails/` and indexed in SQLite `cache_entries`.
- [x] Real PCM audio peak waveform extraction (`extract_waveform_peaks`) computing 48 normalized amplitude buckets via file seeking, rendered in both the Media Library and Timeline Audio clips.
- [x] Quarter-resolution proxy media generation (`generate_proxy_media`) stored in `.callisto/cache/proxies/` with proxy status badges (`None`, `Generating`, `Ready`, `Failed`).
- [x] Folder bins (`Video`, `Audio`, `Images`, `B-Roll`, `VFX`), search by name/extension/codec, drag-and-drop & file browser importing, Source Monitor asset previewing, cache usage statistics & purge, and missing-media relinking.

---

## Phase 3: Timeline Engine (Completed & Verified)
- [x] Frame-accurate multi-track timeline (`Video`, `Audio`, and `Text` tracks) using integer `i64` frame counts and rational `FrameRate`.
- [x] Drag-and-drop media assets from Media Library directly onto timeline track lanes at frame-snapped positions, plus cross-track clip dragging.
- [x] Interactive left/right edge trim handles (`trim_clip`), non-destructive split at playhead (`split_clip`), slip editing (`slip_clip`), roll editing between adjacent clips (`roll_edit_clips`), and ripple delete (`ripple_delete_clip`).
- [x] Magnetic multi-track snapping (`compute_magnetic_snap`) to timeline start (`00:00:00:00`), playhead, timeline cue markers, and clip start/end boundaries across all tracks.
- [x] Clip grouping (`group_clips` / `ungroup_clips`) with synchronized multi-track movement, copy/paste (`Ctrl+C` / `Ctrl+V`), track lock/mute/solo/visibility controls, 30-step Undo/Redo history, and background autosave checkpoints.

---

## Phase 4: Editing Features, Color, Audio & Motion Graphics (Completed & Verified)
- [x] Non-destructive frame evaluator (`Clip::evaluate_at_timeline_frame` / `Sequence::evaluate_frame`) computing exact interpolated state at any playhead frame `F`.
- [x] Keyframe animation engine (`upsert_keyframe`, `remove_keyframe`, `evaluate_property`) supporting `Linear`, `Bezier` (cubic Hermite smoothstep), `EaseIn`, `EaseOut`, and `Hold` curves across Transform, Color, and Audio parameters.
- [x] Entry & Exit Transitions (`FadeIn`, `FadeOut`, `CrossDissolve`, `ZoomIn`, `ZoomOut`, `SlideLeft`, `SlideRight`, `BlurTransition`) dynamically modulating clip opacity, scale, position, and blur envelope.
- [x] Stackable Visual Effects (`Gaussian Blur`, `Sharpen`, `Anamorphic Glow`, `35mm Film Grain`, `Chroma Key`, `Cinema Vignette`) with enable/disable toggles and live intensity sliders (`0%..100%`).
- [x] Color Grading & 3D LUT Workspace (`Exposure`, `Contrast`, `Saturation`, `Temperature`, `Tint`, `Highlights`, `Shadows`, `Whites`, `Blacks`, `Hue`, `Vignette`, `.cube` 3D LUT presets, and Before/After grade bypass in Program Monitor).
- [x] Audio Processing Controls (`Volume dB`, `Input Trim Gain dB`, `Stereo Pan`, `Fade In/Out` frame envelopes, 3-Band Parametric EQ `Low 100Hz / Mid 1.2kHz / High 8kHz`, and Broadband Noise Reduction toggle).
- [x] Text, Lower-Thirds & Motion Graphics Templates (`Title`, `LowerThird`, `Subtitle`, `CalloutBadge`) with `Typewriter`, `FadeUp`, and `ScalePop` frame-accurate reveal animations.

---

## Phase 5: Rendering and Export Engine (Completed & Verified)
- [x] Timeline Render Graph Compiler (`RenderEngine::compile_timeline`) translating sequences, tracks, clips, transforms, color grades, effects, text overlays, and audio tracks into a deterministic `CompiledRenderPlan` with structured FFmpeg argument arrays (zero shell string interpolation).
- [x] Real Hardware Encoder Capability Probe (`HardwareEncodingCapabilities::detect`) checking actual `ffmpeg -encoders` support for `h264_nvenc`, `hevc_nvenc`, `h264_qsv`, `hevc_qsv`, `h264_amf`, and `hevc_amf` with automatic software fallback (`libx264` / `libx265` / native ISO-BMFF muxer).
- [x] Multi-Track 48 kHz Stereo Audio Mixer (`RenderEngine::mix_audio_buffer`) applying clip dB gain, constant-power stereo panning, fade-in/out frame envelopes, 3-band EQ gain, and soft limiting.
- [x] Controlled Export Execution (`RenderEngine::execute_export`) with milestone progress reporting, atomic cancellation (`AtomicBool`) with partial file cleanup, overwrite protection (`overwrite_existing`), and output container validation (`RenderEngine::validate_exported_file`) via real binary container probing (`probe_media_file`).

---

## Phase 6: Advanced Editing (Completed & Verified)
- [x] Layer Masking Engine (`MaskShape`, `MaskShapeKind::Rectangle | Ellipse | Polygon`) with feathering, size/position controls, inversion, and live canvas clip evaluation.
- [x] Chroma Key / Green Screen Compositor (`ChromaKeyConfig`) with key color picker, similarity, edge smoothness, green spill suppression, and edge feathering.
- [x] Variable Speed Ramping (`SpeedRampPoint`, `evaluate_speed_at_local_frame`, `integrate_speed_ramp_frames`) using trapezoidal curve integration for smooth speed transitions (`0.1x..8.0x`).
- [x] Advanced Color Grading (`ColorWheelOffset` for `Lift`, `Gamma`, `Gain` + `RgbCurvePoint` luma curve) and real-time Luma/RGB Parade Scopes overlay (`lumetri-scopes-overlay`) in the Program Monitor.
- [x] Motion Graphics Vector Overlays (`MotionGraphicShape`: `CalloutFrame`, `CinemaLetterbox`, `LowerThirdBanner`, `HighlightRing`) and Advanced Transitions (`WipeLeft`, `WipeRight`, `SpinIn`, `SpinOut`).
- [x] Nested Sequences (`ProjectDocument::create_nested_sequence`, `switch_active_sequence`) extracting selected timeline clips into a dedicated sub-sequence tab and replacing them with a compound nested clip.

---

## Phase 7: AI Features (Completed & Verified)
- [x] Modular Offline-First AI Engine (`callisto-core::ai::AiEngine`) with zero dependency on paid cloud APIs and configurable `AiAdapterConfig` (`LocalOfflineEngine`, `ExternalWhisperCompatible`, `ExternalCloudAdapter`).
- [x] Automatic Frame-Aligned Subtitles (`AiEngine::generate_auto_subtitles`) placing time-synced caption clips onto the sequence Text track.
- [x] Offline Subtitle & Title Translation (`AiEngine::translate_sequence_subtitles`) supporting `ES`, `FR`, `DE`, `JA`, and `SI`.
- [x] Dead-Air Silence Detection (`AiEngine::detect_silence_intervals`) scanning normalized audio waveform peaks and reporting silent frame ranges.
- [x] Visual Scene Cut Detection (`AiEngine::detect_scenes_and_split`) marking cut boundaries on the timeline ruler and automatically splitting flattened clips non-destructively.
- [x] AI Portrait Background Removal (`AiEngine::apply_ai_background_removal`) and Neural Broadband Audio Denoising (`AiEngine::apply_ai_noise_reduction`).
- [x] Local 48 kHz Stereo Text-to-Speech Voiceover Synthesis (`AiEngine::generate_text_to_speech_clip`) and Smart Highlight Extraction (`AiEngine::suggest_smart_highlights`) integrated into `AiStudioModal.tsx`.

---

## Phase 8: Production Release (Completed & Verified)
- [x] Production Readiness & Security Audit Engine (`ProductionEngine::run_production_readiness_audit`) verifying IPC isolation (`SEC-01`), path sanitization (`SEC-02`), atomic persistence (`SEC-03`), subprocess argument isolation (`SEC-04`), plugin signature verification (`SEC-05`), and signed update enforcement (`SEC-06`).
- [x] Real-Time 60 FPS Timeline Evaluation Benchmark (`ProductionEngine::run_timeline_benchmark`) measuring microsecond per-frame evaluation latency across multi-track sequences.
- [x] Cryptographic Auto-Update Manifest Verifier (`SignedUpdateManifest::verify`) enforcing HTTPS transport, 64-character SHA-256 payload digest validation, 64-byte Ed25519 signature verification, and `.cvsproj` schema compatibility.
- [x] Windows NSIS (`.exe` with LZMA compression) & WiX (`.msi`) installer bundling configuration, `.cvsproj` file association, SHA-256 + DigiCert timestamp code-signing configuration in `tauri.conf.json`, and optimized LTO release profile in `Cargo.toml`.
- [x] Complete documentation suite (`README.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `DEVELOPMENT.md`, `SECURITY.md`, `LICENSES.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, and `RELEASE_CHECKLIST.md`).
