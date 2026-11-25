# Callisto Video Studio

**Professional Desktop Non-Linear Video Editing Software (NLE)**  
Developed by **Callisto Software Solution**

---

## Overview

**Callisto Video Studio** is an offline-first, non-destructive desktop video editing application engineered with a native **Rust** backend (`callisto-core`, `callisto-db`, `src-tauri` on **Tauri 2**), embedded **SQLite** database, and a high-DPI dark **React + TypeScript + Zustand + Tailwind CSS** workstation interface.

### Key Highlights (Phase 1 Foundation)
- **Rational Integer Frame Engine**: Exact frame-based timing (`i64` frames) supporting `24`, `25`, `30`, `50`, `60`, `23.976` (`24000/1001`), and `29.97` (`30000/1001`) FPS without floating-point drift.
- **Versioned `.cvsproj` Project System**: Atomic save-via-temp-rename, timestamped backup snapshots, automatic recovery, relative media path resolution, missing-media detection, and one-click media relinking.
- **SQLite Metadata & Preferences Engine**: Versioned schema migrations storing recent projects, media assets, sequences, tracks, clips, export jobs, user preferences, and cache records in WAL mode.
- **Professional Dark NLE Interface**:
  - **Top Menu Bar & Window Controls**: `File`, `Edit`, `View`, `Tools`, `Window`, and `Help` menus plus window minimize/maximize/fullscreen/close controls.
  - **Main NLE Toolbar**: `Select (V)`, `Split (C)`, `Trim (T)`, `Crop (K)`, `Text (X)`, `Shape (S)`, `Hand (H)`, Undo/Redo, Magnetic Snap, and Timeline Zoom.
  - **Media Library Panel**: Import video (`MP4`, `MOV`, `MKV`, `WebM`, `AVI`), audio (`MP3`, `WAV`, `AAC`, `FLAC`, `OGG`), and image (`PNG`, `JPEG`, `JPG`, `WebP`, `BMP`) assets, filter by media type, search, inspect metadata, and relink offline files.
  - **Real-Time Preview Monitor**: Live HTML5 Canvas multi-layer compositor previewing active timeline clips, text titles, transforms, color grading adjustments, playback quality (`Full`, `1/2`, `1/4`), frame stepping, and SMPTE timecode (`HH:MM:SS:FF`).
  - **Inspector Panel**: Non-destructive Transform (`Position X/Y`, `Scale X/Y`, `Rotation`, `Opacity`), Crop (`Top`, `Bottom`, `Left`, `Right`), Speed, Color Grading (`Exposure`, `Contrast`, `Saturation`, `Temperature`, `Tint`), Effects Stack, Audio Gain/Pan/Fade, and Text Typography editor.
  - **Multi-Track Timeline**: Multiple Video, Audio, and Text tracks with lock, mute, solo, and visibility toggles, playhead scrubbing, clip splitting, trimming, and resizable panel dividers.

---

## Quick Start

```powershell
# Install frontend dependencies
npm install

# Run Rust backend unit & integration tests
cargo test --workspace

# Run Frontend unit & component tests
npm test

# Build frontend production bundle
npm run build

# Launch Callisto Video Studio desktop application
npm run tauri dev
```

---

## Documentation Index

- [ARCHITECTURE.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/ARCHITECTURE.md) — System architecture, crate layout, IPC commands, SQLite schema, and `.cvsproj` format.
- [ROADMAP.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/ROADMAP.md) — 8-Phase development roadmap and Phase 1 verification checklist.
- [DEVELOPMENT.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/DEVELOPMENT.md) — Toolchain prerequisites, build commands, and testing procedures.
- [SECURITY.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/SECURITY.md) — Tauri capabilities, IPC validation, atomic writes, and safe subprocess rules.
- [LICENSES.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/LICENSES.md) — Third-party SBOM and FFmpeg / H.264 / H.265 licensing analysis.
- [CONTRIBUTING.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/CONTRIBUTING.md) — Engineering standards and PR verification checklist.
- [CHANGELOG.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/CHANGELOG.md) — Release history.
