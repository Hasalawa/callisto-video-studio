# Changelog

All notable changes to **Callisto Video Studio** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
