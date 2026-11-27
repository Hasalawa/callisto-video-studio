<div align="center">

# ⚖️ Licenses, SBOM & Codec Compliance

### **Third-Party Software Bill of Materials (SBOM) & Media Patent Governance**
**Maintained by Callisto Software Solution**

[![License Governance](https://img.shields.io/badge/Dependencies-MIT%20%7C%20Apache--2.0%20%7C%20ISC-10b981?style=for-the-badge&logo=opensourceinitiative&logoColor=white)](#3-software-bill-of-materials-sbom--rust-workspace)
[![SQLite](https://img.shields.io/badge/SQLite%203-Public%20Domain-0ea5e9?style=for-the-badge&logo=sqlite&logoColor=white)](#3-software-bill-of-materials-sbom--rust-workspace)
[![FFmpeg Compliance](https://img.shields.io/badge/FFmpeg-LGPLv2.1%2B%20Process%20Boundary-f59e0b?style=for-the-badge&logo=ffmpeg&logoColor=white)](#2-ffmpeg--video-codec-licensing-architecture)
[![Patent Policy](https://img.shields.io/badge/Codecs-OS%20%2F%20GPU%20Hardware%20Delegation-8b5cf6?style=for-the-badge&logo=nvidia&logoColor=white)](#2-ffmpeg--video-codec-licensing-architecture)

<img src="./docs/assets/licenses-sbom-banner.svg" alt="Callisto Video Studio — Software Bill of Materials (SBOM) & Codec Compliance" width="100%" />

</div>

---

## 📜 1. Licensing Architecture Overview

**Callisto Video Studio** is developed by **Callisto Software Solution**. To ensure clean intellectual-property boundaries and full open-source compliance across both desktop installers and web deployments:

1. **Zero Copyleft Contamination in Core Binaries**: Every statically linked Rust crate in `Cargo.toml` and frontend package in `package.json` uses a permissive license (**MIT**, **Apache-2.0**, **ISC**, or **Public Domain**).
2. **Process-Isolated Media Transcoding**: External transcoding tools (`ffmpeg` / `ffprobe`) are invoked across an OS process boundary using structured argument arrays (`std::process::Command`), preserving clean separation between Callisto's native core and third-party codec libraries.
3. **Royalty-Free Native Fallbacks**: Built-in pure-Rust binary generators and probers (`build_minimal_isobmff_mp4`, `build_valid_pcm_wav`, `png` RGBA encoder/decoder) operate without bundling restricted third-party codec binaries.

---

## 🎞️ 2. FFmpeg & Video Codec Licensing Architecture

```mermaid
flowchart TB
    subgraph Callisto["🦀 Callisto Video Studio Core (MIT / Apache-2.0 Deps Only)"]
        NativeProbe["Pure-Rust Binary Container Prober\n(MP4/MOV mvhd/tkhd · RIFF WAV · PNG · JPEG · BMP)"]
        NativePCM["Pure-Rust 48kHz Stereo PCM Audio Mixer\n& RGBA Thumbnail Generator"]
        EncSelector["EncoderSelectionStrategy\n(crates/callisto-core/src/render.rs)"]
    end

    subgraph Boundary["🛡️ OS Subprocess / Hardware Driver Boundary"]
        HwEnc["⚡ GPU Hardware Encoders\n(NVIDIA NVENC · Intel QSV · AMD AMF)\nLicensed via GPU Silicon Vendor"]
        SysFFmpeg["🔧 User / System FFmpeg Binary\n(Invoked via Command::new('ffmpeg').args(&vec))\nLGPLv2.1+ Process Isolation"]
        RoyaltyFree["🟢 Royalty-Free Formats\n(Uncompressed PCM WAV · PNG · WebM/VP9/AV1)"]
    end

    EncSelector -->|"Preferred When Available"| HwEnc
    EncSelector -->|"External CLI Invocation"| SysFFmpeg
    NativePCM & NativeProbe -->|"100% Built-In"| RoyaltyFree
```

### 2.1 FFmpeg Distribution Rules
- **No Bundled GPL Binaries**: Callisto Video Studio does **not** bundle `--enable-gpl` or `--enable-nonfree` FFmpeg binaries (such as statically compiled `libx264` or `libx265`) inside its default repository or installer packages.
- **LGPLv2.1+ Compliance**: When bundling an optional FFmpeg distribution with commercial installers, only dynamically linked **LGPLv2.1+** builds (compiled without `--enable-gpl` and without `--enable-nonfree`) may be shipped, accompanied by the full LGPLv2.1 license text and build configuration flags.

### 2.2 Patent-Encumbered Codecs (`H.264 / AVC` & `H.265 / HEVC`) vs. Royalty-Free Formats

| Codec / Container | Patent / Royalty Status | How Callisto Video Studio Handles It |
| :--- | :---: | :--- |
| **PCM Stereo Audio (`.wav`)** | 🟢 **Royalty-Free** | Synthesized and mixed 100% natively in `callisto-core` at 48 kHz 16-bit stereo. |
| **PNG / BMP / WebP Images** | 🟢 **Royalty-Free** | Decoded and encoded natively via the pure-Rust `png` crate (`Apache-2.0 OR MIT`) and binary header parsers. |
| **VP9 / AV1 / Opus / FLAC** | 🟢 **Royalty-Free** | Open, royalty-free media formats supported without patent pool royalties. |
| **H.264 / AVC (`.mp4` / `.mov`)** | 🟡 **Via LA (MPEG LA) Patent Pool** | Uses GPU hardware encoders (`h264_nvenc`, `h264_qsv`, `h264_amf`), OS Media Foundation codecs, or user-supplied FFmpeg on `PATH`. Commercial redistribution of bundled software H.264 encoders requires Via LA patent licensing review. |
| **H.265 / HEVC (`.mp4` / `.mov`)** | 🟧 **Access Advance / Via LA Pools** | Never bundled as a proprietary software encoder. Delegated strictly to the user's GPU hardware encoder (`hevc_nvenc`, `hevc_qsv`, `hevc_amf`) or system-installed codecs. |

---

## 🦀 3. Software Bill of Materials (SBOM — Rust Workspace)

All direct Rust dependencies declared in [`Cargo.toml`](./Cargo.toml), [`crates/callisto-core/Cargo.toml`](./crates/callisto-core/Cargo.toml), [`crates/callisto-db/Cargo.toml`](./crates/callisto-db/Cargo.toml), and [`src-tauri/Cargo.toml`](./src-tauri/Cargo.toml):

| Crate Name | Version | License | Subsystem Usage in Callisto Video Studio |
| :--- | :---: | :---: | :--- |
| **`tauri`** | `2.x` | `Apache-2.0 OR MIT` | Native desktop application shell, window management, and least-privilege IPC router |
| **`tauri-build`** | `2.x` | `Apache-2.0 OR MIT` | Compile-time capability schema and Windows resource manifest generator |
| **`serde`** | `1.0` | `Apache-2.0 OR MIT` | Strongly typed struct serialization/deserialization across `.cvsproj` and IPC |
| **`serde_json`** | `1.0` | `Apache-2.0 OR MIT` | JSON parser and formatter for `.cvsproj` v1 project manifests and waveform caches |
| **`rusqlite`** (`bundled`) | `0.32` | `MIT` *(SQLite: Public Domain)* | Embedded SQLite 3 database engine running in `WAL` mode with schema migrations V1–V3 |
| **`uuid`** | `1.11` | `Apache-2.0 OR MIT` | RFC-4122 v4 unique identifiers for projects, assets, sequences, tracks, clips, and jobs |
| **`chrono`** | `0.4` | `Apache-2.0 OR MIT` | ISO-8601 / RFC-3339 UTC timestamps for project metadata, snapshots, and audit logs |
| **`thiserror`** | `2.0` | `Apache-2.0 OR MIT` | Ergonomic `std::error::Error` derivation for `CallistoError` and `DbError` |
| **`tracing`** | `0.1` | `MIT` | Structured diagnostic and startup recovery instrumentation |
| **`tracing-subscriber`** | `0.3` | `MIT` | Environment-filtered structured log output formatting |
| **`sha2`** | `0.10` | `Apache-2.0 OR MIT` | Cryptographic SHA-256 checksum verification for media fingerprints, plugins, and auto-updates |
| **`png`** | `0.18` | `Apache-2.0 OR MIT` | Pure-Rust RGBA PNG decoder and encoder for multi-size media thumbnails (`160×90`..`640×360`) |
| **`tempfile`** *(dev)* | `3.13` | `Apache-2.0 OR MIT` | Isolated temporary filesystem sandboxes for unit, integration, and final acceptance tests |

---

## ⚛️ 4. Software Bill of Materials (SBOM — Frontend & Build Toolchain)

All production and development packages declared in [`package.json`](./package.json):

### 4.1 Runtime Frontend Dependencies
| Package Name | Version | License | Usage in Callisto Video Studio |
| :--- | :---: | :---: | :--- |
| **`react`** & **`react-dom`** | `^18.3.1` | `MIT` | Core declarative UI component and DOM rendering engine |
| **`@tauri-apps/api`** | `^2.1.1` | `Apache-2.0 OR MIT` | Type-safe frontend IPC `invoke` bridge to the Rust backend |
| **`zustand`** | `^5.0.1` | `MIT` | High-performance reactive state stores (`useProjectStore`, `useWorkspaceStore`, `useNotificationStore`) |
| **`lucide-react`** | `^0.460.0` | `ISC` | Crisp vector iconography across NLE toolbars, tracks, scopes, and modals |

### 4.2 Build, Styling & Verification Toolchain (`devDependencies`)
| Package Name | Version | License | Usage in Callisto Video Studio |
| :--- | :---: | :---: | :--- |
| **`typescript`** | `~5.6.2` | `Apache-2.0` | Strict static type checking (`tsc --noEmit`) with zero `any` enforcement |
| **`vite`** & **`@vitejs/plugin-react`** | `^5.4.11` | `MIT` | Sub-second HMR dev server and optimized production Web/Desktop bundler |
| **`vitest`** & **`jsdom`** | `^2.1.5` | `MIT` | Fast unit, component, and end-to-end NLE workflow test runner |
| **`@testing-library/react`** | `^16.0.1` | `MIT` | User-centric DOM interaction and accessibility verification in `App.test.tsx` |
| **`tailwindcss`** / **`postcss`** / **`autoprefixer`** | `^3.4.15` | `MIT` | Dark-theme NLE workstation design system and CSS utility compiler |
| **`@tauri-apps/cli`** | `^2.1.0` | `Apache-2.0 OR MIT` | Desktop bundler producing Windows NSIS (`.exe`) and WiX (`.msi`) installers |

---

## 🔍 5. License Verification & Audit Policy

```mermaid
flowchart LR
    AddDep["➕ Developer Proposes\nNew Dependency"]
    CheckLic{"Permissive License?\n(MIT / Apache-2.0 /\nBSD / ISC)"}
    Reject["🚫 Blocked\n(GPL / AGPL / Unknown\nNot Permitted in Core)"]
    UpdateSBOM["📝 Record in LICENSES.md\n& Run 7-Gate Audit"]
    Approved["✅ Approved for Merge"]

    AddDep --> CheckLic
    CheckLic -->|"No"| Reject
    CheckLic -->|"Yes"| UpdateSBOM --> Approved
```

Before adding any new crate to `Cargo.toml` or package to `package.json`, contributors must:
1. Verify that its license is permissive (**MIT**, **Apache-2.0**, **BSD-2-Clause**, **BSD-3-Clause**, **ISC**, or **Zlib**).
2. Add the dependency, its version, license identifier, and purpose to the SBOM tables in this document.
3. Run `npm run review:senior` to confirm all 7 Senior Engineering Governance gates pass.

---

<div align="center">
  <sub>Software Bill of Materials &amp; Licensing Governance · <strong>Callisto Video Studio</strong> · <strong>Callisto Software Solution</strong></sub>
</div>
