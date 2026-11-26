# Callisto Video Studio — Third-Party Licenses & Codec Compliance

**Product**: Callisto Video Studio  
**Company**: Callisto Software Solution

---

## 1. Licensing Overview

Callisto Video Studio is proprietary/commercial-grade desktop software developed under **Callisto Software Solution**. All third-party dependencies are selected for permissive commercial compatibility (MIT, Apache-2.0, BSD, ISC) or dynamically linked under LGPLv2.1+ where applicable.

---

## 2. FFmpeg & Codec Licensing Compliance

### FFmpeg Integration Rules
1. **Dynamic / External Execution by Default**:
   - Callisto Video Studio interacts with FFmpeg via external binary execution or dynamic linking (`LGPL v2.1+` build configuration).
   - When distributing Callisto Video Studio commercially, **do not bundle a GPL-only FFmpeg binary** (e.g., builds compiled with `--enable-gpl` or `--enable-nonfree` such as `libx264`/`libx265`) unless the distribution complies with GPL obligations or uses separate user-supplied/licensed encoders.
2. **Patent-Encumbered Codecs (H.264 / AVC & H.265 / HEVC)**:
   - H.264 (AVC) and H.265 (HEVC) are subject to patent pools (Via LA / MPEG LA / HEVC Advance).
   - Callisto Video Studio leverages OS-provided hardware codecs (Windows Media Foundation / NVENC / AMF / QuickSync) or user-installed FFmpeg builds during development, and requires commercial patent licensing review prior to binary distribution containing bundled H.264/H.265 encoders.
   - Royalty-free codecs (VP9, AV1, Opus, FLAC, PCM WAV) are supported without patent pool royalties.

---

## 3. Software Bill of Materials (SBOM — Phase 1 Core Dependencies)

### Rust Crates (`Cargo.toml`)
| Crate | License | Purpose |
| --- | --- | --- |
| `tauri` (v2) | Apache-2.0 OR MIT | Desktop application framework and secure IPC host |
| `serde` / `serde_json` | Apache-2.0 OR MIT | Strongly typed serialization for `.cvsproj` and IPC |
| `rusqlite` (`bundled`) | MIT | Embedded SQLite 3 database engine (SQLite itself is Public Domain) |
| `uuid` | Apache-2.0 OR MIT | Unique identifiers for projects, assets, tracks, and clips |
| `chrono` | Apache-2.0 OR MIT | ISO-8601 UTC timestamps for projects, backups, and migrations |
| `thiserror` | Apache-2.0 OR MIT | Structured Rust error definitions |
| `tracing` / `tracing-subscriber` | MIT | Structured application logging and diagnostics |
| `sha2` | Apache-2.0 OR MIT | File, asset, plugin, and update payload SHA-256 fingerprinting |
| `png` | Apache-2.0 OR MIT | Pure-Rust RGBA PNG thumbnail decoder and encoder |
| `tempfile` | Apache-2.0 OR MIT | Isolated temporary directories for integration tests |

### Frontend Packages (`package.json`)
| Package | License | Purpose |
| --- | --- | --- |
| `react` / `react-dom` | MIT | UI rendering engine |
| `@tauri-apps/api` | Apache-2.0 OR MIT | Frontend Tauri IPC client |
| `zustand` | MIT | Deterministic frontend state management |
| `lucide-react` | ISC | Clean vector iconography |
| `tailwindcss` | MIT | Utility-first styling and dark theme tokens |
| `typescript` | Apache-2.0 | Static type checking |
| `vite` / `vitest` | MIT | Build bundler and unit/component test runner |
| `@testing-library/react` | MIT | Accessible UI component testing |
