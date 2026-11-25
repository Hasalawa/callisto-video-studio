# Callisto Video Studio — Development Guide

This document covers environment setup, building, testing, debugging, and architectural conventions for **Callisto Video Studio**.

---

## 1. Prerequisites

### Operating System
- **Primary**: Windows 10 / Windows 11 x64
- **Secondary**: Linux (Ubuntu 22.04+) and macOS 13+

### Required Toolchain
1. **Node.js**: `v20.x` or `v22.x` LTS (`node --version`) and `npm` (`v10+`).
2. **Rust Toolchain**: Stable Rust (`1.80+`, tested on `1.100.0`) with `x86_64-pc-windows-msvc` target via `rustup`.
3. **C/C++ Build Tools (Windows)**:
   - Microsoft Visual Studio Build Tools (2019 or 2022) with the **Desktop development with C++** workload and Windows 10/11 SDK.
   - Microsoft Edge WebView2 Runtime (pre-installed on Windows 11 and modern Windows 10).
4. **FFmpeg (Optional in Phase 1, Required for Phase 2/5 native transcoding)**:
   - Place `ffmpeg.exe` and `ffprobe.exe` on the system `PATH` or configure the binary path in **Callisto Settings -> Media & Rendering**.

---

## 2. Repository Setup & Installation

```powershell
# 1. Clone the repository
git clone https://github.com/Hasalawa/callisto-video-studio.git
cd callisto-video-studio

# 2. Install frontend dependencies
npm install

# 3. Verify Rust workspace compilation
cargo check --workspace
```

---

## 3. Running in Development Mode

### Full Desktop Application (Tauri + Rust + React HMR)
```powershell
npm run tauri dev
```
This compiles the Rust workspace (`callisto-core`, `callisto-db`, `src-tauri`), launches the Vite dev server on `http://localhost:1420`, and opens the native Callisto Video Studio desktop window.

### Frontend-Only UI Server (Vite)
For rapid UI layout adjustments with the deterministic browser fallback bridge:
```powershell
npm run dev
```

---

## 4. Building for Production

```powershell
# 1. Build and type-check the React/TypeScript frontend
npm run build

# 2. Build the native Rust release binary and Tauri bundle
npm run tauri build
```

---

## 5. Testing & Quality Assurance

Callisto Video Studio enforces automated testing across both the Rust backend crates and the TypeScript/React frontend.

### Run All Rust Unit & Integration Tests
```powershell
cargo test --workspace
```
This executes:
- **`callisto-core` tests**: Rational frame rate conversion (`23.976`, `29.97`, `24`, `30`, `60` FPS), SMPTE timecode parsing/formatting, `.cvsproj` serialization and schema validation, atomic project saving, backup snapshot generation, non-destructive clip splitting/trimming, missing media detection, and media relinking.
- **`callisto-db` tests**: SQLite schema migrations, project CRUD indexing, recent projects ordering, user preferences persistence, export job lifecycle, and cache entry cleanup.

### Run All Frontend Unit & Component Tests
```powershell
npm test
```
This executes Vitest + React Testing Library tests verifying the application shell, menu actions, tool switching, project creation flow, timeline clip splitting, and inspector state binding.

---

## 6. Coding Conventions & Standards

1. **No Panics in Production Code**: Rust functions in `callisto-core` and `callisto-db` must return `Result<T, CallistoError>` instead of calling `.unwrap()` on fallible I/O or user inputs.
2. **Rational Frame Timing**: Never store timeline positions as `f64` seconds. Always use `i64` frame indices relative to the sequence's `FrameRate { num, den }`.
3. **Non-Destructive Mutations**: Operations on clips or tracks must never alter imported files on disk.
4. **Strict TypeScript**: Avoid `any`. Keep `src/types/callisto.ts` synchronized with Rust `serde` models in `crates/callisto-core`.
