# Callisto Video Studio

**Professional Desktop Non-Linear Video Editing Workstation (NLE)**  
Developed by **Callisto Software Solution** · **Version**: `1.0.0-beta.1` (Phases 1–8 Complete)

---

## Overview

**Callisto Video Studio** is a production-grade, offline-first, non-destructive desktop video editing application engineered with a native **Rust** multi-crate workspace (`callisto-core`, `callisto-db`, `src-tauri` on **Tauri 2**), embedded **SQLite 3 (WAL mode)** persistence, and a high-DPI dark **React 18 + TypeScript + Zustand + Tailwind CSS** workstation interface.

### Complete Feature Matrix (Phases 1–8)
- **Phase 1 — Foundation & Rational Frame Engine**:
  - Integer frame-based timing (`i64` frames) with rational `FrameRate { num, den }` (`24`, `25`, `30`, `50`, `60`, `23.976`, `29.97` FPS) eliminating floating-point drift.
  - Versioned `.cvsproj` project format with atomic `.tmp` write-then-rename, timestamped backup snapshots, crash recovery journal, and SQLite WAL database indexing.
- **Phase 2 — Professional Media Management System**:
  - Single-responsibility media services (`MediaValidationService`, `MediaMetadataService`, `ThumbnailGenerator`, `WaveformGenerator`, `ProxyGenerator`, `MediaCacheService`, `MediaImporter`).
  - Supports Video (`MP4`, `MOV`, `MKV`, `WebM`, `AVI`), Audio (`MP3`, `WAV`, `AAC`, `FLAC`, `OGG`), and Images (`PNG`, `JPG/JPEG`, `WebP`, `BMP`) with duplicate detection, multi-size PNG thumbnails, 48-bucket audio waveforms, configurable proxies (`1/4`, `1/2`, `720p`), custom folder bins, and missing-media relinking.
- **Phase 3 — Multi-Track Timeline Engine**:
  - Strongly typed domain entities (`Timeline`, `Sequence`, `Track`, `Clip`, `ClipSource`, `Transition`, `Keyframe`, `TimelinePosition`, `TimeRange`) and 18 reversible `TimelineCommand` operations (`CommandHistory`).
  - Supports Ripple Insert, Split at Playhead, Trim, Slip, Roll Edit, Ripple Delete, Linked Clip Grouping, Magnetic Snapping, Timeline Markers, and horizontal viewport virtualization (`500+` clips at `60 FPS`).
- **Phase 4 — Editing, Effects, Audio, Color Grading, Text & Transitions**:
  - 10 separated editing subsystems (`TransformSubsystem`, `CropSubsystem`, `SpeedSubsystem`, `EffectsSubsystem` with 13 effects, `TransitionSubsystem`, `KeyframeSubsystem`, `ColorGradingSubsystem`, `AudioEditingSubsystem` with constant-power stereo pan & peak meters, `TextGraphicsSubsystem`, and `CompositingSubsystem`).
- **Phase 5 — Professional Rendering & Export Engine**:
  - Separated rendering pipeline (`TimelineCompiler`, `RenderGraph`, `VideoFrameRenderer`, `AudioRenderer`, `EncoderSelectionStrategy`, `ContainerMuxer`, `ExportJobState` FSM, `RenderProgressService`) exporting `MP4`, `MOV`, and `48 kHz Stereo WAV` with hardware encoding (`NVENC`/`QSV`/`AMF`) and automatic software fallback.
- **Phase 6 — Advanced VFX, Motion Tracking, Speed Ramping, Scopes & Nested Sequences**:
  - Layer blend modes (`Normal`, `Multiply`, `Screen`, `Overlay`, `Add`, `Darken`, `Lighten`), Picture-in-Picture presets, keyframe-animated masks (`Rectangle`, `Ellipse`, `Polygon`), green-screen Chroma Key, planar Motion Tracking with occlusion recovery, variable Speed Ramping, 3-way Color Wheels (`Lift`, `Gamma`, `Gain`), RGB curves, live `Waveform`/`Histogram`/`Vectorscope` scopes, and circular-safe Nested Sequences.
- **Phase 7 — Modular Offline-First AI Editing System**:
  - `AiProvider` abstraction (`LocalAiProvider` + consented HTTPS `RemoteAiProvider`), automatic frame-aligned subtitles with `.srt` and `.vtt` import/export, multi-language translation preserving original text, user-confirmed silence removal, scene cut detection, portrait background removal with cancellation, audio classification, local 48 kHz TTS synthesis, and non-destructive AI Editing Assistant recommendations.
- **Phase 8 — Production Hardening, Security, Packaging & Auto-Update**:
  - Automated 6-point security audit (`SEC-01..SEC-06`), 60+ FPS timeline benchmark, interrupted export `.tmp` recovery, cryptographic auto-update verification (`HTTPS + SHA-256 + Ed25519`) with automatic rollback on failure, and Windows NSIS (`.exe`) & WiX (`.msi`) installer configurations.

---

## Quick Start

```powershell
# 1. Install frontend dependencies
npm install

# 2. Run all Rust workspace unit, integration & acceptance tests (24 tests)
cargo test --workspace

# 3. Run all Frontend Vitest + React Testing Library tests (14 tests)
npm test

# 4. Build production frontend bundle
npm run build

# 5. Launch Callisto Video Studio desktop workstation
npm run tauri dev
```

---

## Documentation Index

- [ARCHITECTURE.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/ARCHITECTURE.md) — System architecture, crate layout, design patterns, IPC contracts, SQLite schema, and `.cvsproj` format.
- [USER_GUIDE.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/USER_GUIDE.md) — Installation, user workflow guide, keyboard shortcuts, supported formats, troubleshooting, and known limitations.
- [DEVELOPMENT.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/DEVELOPMENT.md) — Toolchain prerequisites, build commands, and testing procedures.
- [SECURITY.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/SECURITY.md) — Tauri v2 least-privilege capabilities, IPC validation, atomic writes, AI privacy controls, and signed updates.
- [RELEASE_CHECKLIST.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/RELEASE_CHECKLIST.md) — Phase 8 production readiness checklist and Windows installer verification.
- [LICENSES.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/LICENSES.md) — Third-party SBOM and FFmpeg / H.264 / H.265 licensing compliance.
- [CONTRIBUTING.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/CONTRIBUTING.md) — Senior Engineering Governance standards and PR verification checklist.
- [CHANGELOG.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/CHANGELOG.md) — Semantic versioning release history (`0.1.0` through `1.0.0-beta.1`).
