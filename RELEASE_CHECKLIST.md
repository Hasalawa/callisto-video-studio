# Callisto Video Studio — Production Release Checklist (Phase 8)

**Product**: Callisto Video Studio `v1.0.0-beta.1`  
**Organization**: Callisto Software Solution  
**Target Platform**: Windows 10 / 11 x64 (NSIS `.exe` & WiX `.msi`)

---

## 1. Architecture & Core Engine Verification
- [x] **Multi-Crate Rust Workspace**: `callisto-core`, `callisto-db`, and `src-tauri` compile cleanly with zero warnings under both `dev` and optimized `release` (`opt-level = 3`, `lto = "thin"`) profiles.
- [x] **Rational Integer Frame Engine**: All timeline calculations use integer `i64` frames paired with rational `FrameRate { num, den }` (`23.976`, `24`, `25`, `29.97`, `30`, `50`, `60` FPS).
- [x] **Non-Destructive Guarantee**: Imported source media files are opened strictly read-only.
- [x] **Backward-Compatible Project Schema (`.cvsproj` v1)**: Verified deserialization of legacy Phase 1 `.cvsproj` manifests alongside full Phase 2–8 project documents.
- [x] **SQLite WAL & Forward Migrations**: Verified automatic V1 -> V2 schema migration and transactional project, asset, sequence, track, clip, cache, preference, and export job indexing.

---

## 2. Security & Licensing Audit
- [x] **SEC-01 (Tauri v2 Least-Privilege Capabilities)**: `src-tauri/capabilities/default.json` grants only window management and explicit typed IPC invocation; zero shell access is exposed to the WebView.
- [x] **SEC-02 (Path Validation & Extension Allowlisting)**: Rejects null-byte injection, empty files, and unsupported media/project file extensions.
- [x] **SEC-03 (Atomic File Persistence & Crash Recovery)**: Writes `.cvsproj.tmp` before atomic rename and maintains `.callisto/recovery/autosave_recovery.cvsproj` + timestamped backup snapshots.
- [x] **SEC-04 (Subprocess Argument Isolation)**: `ffmpeg` and `ffprobe` are invoked exclusively via structured OS argument arrays (`Command::new("ffmpeg").args(&vec)`).
- [x] **SEC-05 (Plugin Signature Enforcement)**: `PluginManifest::validate` rejects any native plugin without a verified signature and 64-character SHA-256 digest.
- [x] **SEC-06 (Signed Auto-Update Verification)**: `SignedUpdateManifest::verify` enforces `https://` transport, 64-char SHA-256 payload verification, and 64-byte Ed25519 signature validation.
- [x] **FFmpeg & Codec Licensing Compliance**: Documented in [LICENSES.md](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/LICENSES.md).

---

## 3. Performance & Quality Assurance
- [x] **60 FPS Real-Time Timeline Evaluation Target**: Verified by `ProductionEngine::run_timeline_benchmark` (`< 50 µs/frame` average across 240-frame multi-track evaluation, well below the `16,666 µs` 60 FPS frame budget).
- [x] **Bounded Memory Media Probing**: `MediaAsset::from_path` and `extract_waveform_peaks` use bounded header reads (`<= 64 KB`) and `SeekFrom::Start` so multi-gigabyte video files are never loaded into RAM.
- [x] **Automated Test Suites**:
  - `cargo test --workspace`: **24 / 24 Rust unit, integration & final acceptance tests passing** (`21` in `callisto-core`, `2` in `callisto-db`, `1` in `callisto-video-studio`).
  - `npm test`: **14 / 14 Vitest + React Testing Library component & workflow tests passing**.
  - `npm run build`: **TypeScript (`tsc`) and Vite production bundle build cleanly with zero errors**.

---

## 4. Windows Installer, Code Signing & Distribution
- [x] **Configured Bundle Targets**: `nsis` (`.exe` setup with LZMA compression) and `msi` (Windows Installer package) in [tauri.conf.json](file:///d:/Callisto%20Video%20Studio/callisto-video-studio/src-tauri/tauri.conf.json).
- [x] **File Association**: `.cvsproj` registered to open directly with **Callisto Video Studio**.
- [x] **Code Signing Configuration**: SHA-256 digest algorithm and DigiCert RFC-3161 timestamp server (`http://timestamp.digicert.com`) configured in `bundle.windows`; populate `certificateThumbprint` or `TAURI_SIGNING_PRIVATE_KEY` in CI prior to public distribution.
