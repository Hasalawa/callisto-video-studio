<div align="center">

# 🎬 CALLISTO VIDEO STUDIO

### **Professional Offline-First, Non-Destructive Desktop & Web Non-Linear Video Editor (NLE)**
**Engineered by Callisto Software Solution**

[![Version](https://img.shields.io/badge/Version-1.0.0--beta.1-3b82f6?style=for-the-badge&logo=semanticrelease&logoColor=white)](./CHANGELOG.md)
[![Rust](https://img.shields.io/badge/Rust-Workspace%20(3%20Crates)-f97316?style=for-the-badge&logo=rust&logoColor=white)](./Cargo.toml)
[![Tauri 2](https://img.shields.io/badge/Tauri-2.0%20Desktop-14b8a6?style=for-the-badge&logo=tauri&logoColor=white)](./src-tauri/tauri.conf.json)
[![React 18 + TS](https://img.shields.io/badge/React%2018-TypeScript%205.6-61dafb?style=for-the-badge&logo=react&logoColor=black)](./package.json)
[![SQLite WAL](https://img.shields.io/badge/SQLite%203-WAL%20Persistence-0ea5e9?style=for-the-badge&logo=sqlite&logoColor=white)](./crates/callisto-db)
[![Tests](https://img.shields.io/badge/Tests-38%2F38%20Passing%20(7%20Gates)-10b981?style=for-the-badge&logo=checkmarx&logoColor=white)](./scripts/senior-code-review.ps1)

<p align="center">
  <a href="https://hasalawa.github.io/callisto-video-studio/"><strong>🌐 Launch Live Web Workstation</strong></a> ·
  <a href="./ARCHITECTURE.md"><strong>🏛️ System Architecture</strong></a> ·
  <a href="./USER_GUIDE.md"><strong>📖 User Guide & Shortcuts</strong></a> ·
  <a href="./SECURITY.md"><strong>🛡️ Security Policy</strong></a> ·
  <a href="./RELEASE_CHECKLIST.md"><strong>🚀 Release Checklist</strong></a>
</p>

</div>

---

## ✨ Executive Overview

**Callisto Video Studio** is a production-grade, non-destructive **Non-Linear Video Editing Workstation (NLE)** built on a native **Rust** multi-crate workspace (`callisto-core`, `callisto-db`, `src-tauri` on **Tauri 2**), embedded **SQLite 3 (WAL mode)** database, and a high-DPI dark **React 18 + TypeScript + Zustand + Tailwind CSS** interface.

Unlike prototype web wrappers, all rational frame-timing calculations (`i64` frames + rational `FrameRate { num, den }`), `.cvsproj` atomic serialization, crash-recovery journaling, media binary header probing, multi-track rendering graph compilation, 48 kHz stereo PCM audio mixing, and cryptographic update verification execute natively in Rust—while also providing a full **Browser Web Engine Fallback** so the entire editor can run live in the browser via GitHub Pages.

---

## 🖥️ Workstation UI Layout Blueprint

```text
+----------------------------------------------------------------------------------------------------+
| [C] CALLISTO VIDEO STUDIO   File  Edit  View  Timeline  Effects  AI  Window  Help   [Web/Desktop]  |
+----------------------------------------------------------------------------------------------------+
| [Select V] [Split C] [Trim T] [Crop K] [Text X] [Shape S] | [Undo] [Redo] | [Snap] [Nest] [AI] [Export] |
+---------------------------+--------------------------------------------+---------------------------+
| 📁 MEDIA LIBRARY          | 🎥 PROGRAM / SOURCE MONITOR                | 🎛️ INSPECTOR PANEL        |
| +-----------------------+ | +----------------------------------------+ | [Trans][Color][FX][VFX]   |
| | [All][Video][Audio]   | | | ● PAUSED · Frame 120      [Scopes][1/1]| | [Audio][Text/GFX]         |
| | [B-Roll][VFX][+Bin]   | | |                                        | | ------------------------- |
| +-----------------------+ | |     +----------------------------+     | | Position X/Y   [  0,  0 ] |
| | 🎞️ Reel_1080p.mp4     | | |     |   4K / 1080p COMPOSITOR    |     | | Scale X/Y      [ 100%   ] |
| |    1920x1080 · 30 FPS | | |     |   + Layer Masks & Chroma   |     | | Blend Mode     [ Screen ] |
| |    [Proxy: Ready]     | | |     |   + Lower Third Titles     |     | | Lift/Gamma/Gain Wheels    |
| | 🎵 Score_48kHz.wav    | | |     +----------------------------+     | | Chroma Key     [ #00FF00] |
| |    |||||l||ll||||||   | | |                          [LUMA PARADE] | | Speed Ramp     [ 2.00x  ] |
| +-----------------------+ | +----------------------------------------+ | Motion Tracker [ +Track ] |
| [Import] [Gen Samples]    | 00:00:04:00 / 00:00:20:00   [|<][<][▶][>][>|]  | 3-Band Audio EQ & Meter   |
+---------------------------+--------------------------------------------+---------------------------+
| ⏱️ MULTI-TRACK TIMELINE   [Main Sequence] [VFX Pre-Comp]    00:00:00:00    00:00:04:00   00:00:08:00|
|------------------------------------------------------------------------|---------------------------|
| [T1] Text / Titles    [🔒][👁️] |  [🟪 Opening Broadcast Lower Third ]   |  [🟪 Subtitle: Welcome...] |
| [V2] Video 2 Overlay  [🔒][👁️] |                [🟦 PiP Cutaway (Screen) · Mask + Chroma Key     ] |
| [V1] Video 1 Primary  [🔒][👁️] |  [🟦 Hero Shot A (FadeIn) ◆---◆ ] [🟦 Hero Shot B (Speed Ramp)  ] |
| [A1] Audio 1 Dialogue [🔒][🔇][S]| [🟩 Dialogue 48kHz |||l||ll|||l|||||l||ll||| (AI Denoise + EQ)] |
| [A2] Audio 2 Score    [🔒][🔇][S]| [🟩 Ambient Score  ||l|l|l|l|l|l|l|l|l|l|l|l (FadeIn/FadeOut) ] |
+----------------------------------------------------------------------------------------------------+
| 🟢 Ready · 1920×1080 @ 30 FPS (Rec.709) · Autosave: Active · Cache: Verified · 6/6 Security Passed |
+----------------------------------------------------------------------------------------------------+
```

---

## 🏛️ High-Level System Architecture

```mermaid
flowchart TB
    subgraph UI["🖥️ React 18 + TypeScript 5.6 + Zustand Workstation Shell"]
        direction TB
        Shell["TopMenuBar · MainToolbar · StatusBar"]
        Panels["MediaLibraryPanel · PreviewMonitorPanel · InspectorPanel (6 Tabs) · TimelinePanel (Virtualized)"]
        Modals["ProjectManagerModal · ExportModal · AiStudioModal · SettingsModal"]
        Services["playbackEngine.ts · aiSubtitleAndVfxService.ts · Zustand Undo/Redo Store"]
        Bridge["Typed IPC Bridge (src/services/ipc.ts)\nNative Tauri Invoke + Browser Web Engine Fallback"]
        Shell & Panels & Modals --> Services --> Bridge
    end

    subgraph TauriHost["🛡️ src-tauri (Tauri v2 Host & Least-Privilege IPC Boundary)"]
        direction LR
        CmdProj["project_cmds.rs"]
        CmdMedia["media_cmds.rs"]
        CmdTime["timeline_cmds.rs"]
        CmdRender["render_cmds.rs"]
        CmdAi["ai_cmds.rs"]
        CmdSys["system_cmds.rs"]
    end

    subgraph Core["⚙️ crates/callisto-core (Pure Rust NLE Domain Engine)"]
        direction TB
        TimeEngine["Rational Frame Engine\n(time.rs · 23.976..60 FPS)"]
        ProjEngine["Project & Recovery Service\n(project.rs · service.rs · DAG Cycle Guard)"]
        MediaSvc["7 Media Services\n(media_services.rs · media_processor.rs)"]
        TimelineEngine["Timeline & 18 Commands\n(timeline.rs · command.rs)"]
        EditSub["12 Editing & VFX Subsystems\n(editing_subsystems.rs · Scopes · Motion Tracker)"]
        RenderPipe["10-Part Render Pipeline\n(render.rs · Compiler · Audio Mixer · Muxer)"]
        AiSub["Modular AI Engine\n(ai.rs · Local/Remote · SRT/VTT · TTS)"]
        RelSub["Release & Security Engine\n(release.rs · 60FPS Bench · Update Rollback)"]
    end

    subgraph DB["🗄️ crates/callisto-db (SQLite 3 WAL Persistence)"]
        Migrations["Schema Migrations V1 -> V3\n(projects, media_metadata, folders, thumbnails, waveforms, proxies, export_jobs)"]
        Repo["CallistoDatabase Repository\n(Transactional Indexing & Interrupted Export Recovery)"]
        Migrations --> Repo
    end

    Bridge <-->|"Strongly Typed Commands"| TauriHost
    TauriHost --> Core
    TauriHost --> DB
```

---

## ⏱️ Rational Timeline & Non-Destructive Evaluation Pipeline

Callisto Video Studio never uses floating-point seconds for timeline positions—preventing cumulative NTSC frame drift over long-form timelines. Every playhead scrub or render frame evaluates a pure functional state graph:

```mermaid
sequenceDiagram
    autonumber
    participant User as Editor / Playhead (Frame F)
    participant Sync as PlaybackSyncController
    participant Seq as Sequence::evaluate_frame(F)
    participant Clip as Clip::evaluate_at_timeline_frame(F)
    participant Sub as Editing & VFX Subsystems
    participant Out as Canvas Monitor / RenderGraph

    User->>Sync: Scrub or Play at Rational FrameRate (num/den)
    Sync->>Seq: Request Evaluated Frame Descriptor @ Frame F
    loop Each Visible Video/Text & Audible Audio Track
        Seq->>Clip: Check TimeRange [start_frame .. end_frame)
        Clip->>Clip: Trapezoidal Speed Ramp Integration -> source_frame
        Clip->>Sub: Interpolate Keyframes (Linear / Bezier / EaseIn / EaseOut / Hold)
        Sub->>Sub: Apply Transform2D, CropRect, BlendMode & Entry/Exit Transitions
        Sub->>Sub: Evaluate Keyframe-Animated Masks (Rect/Ellipse/Polygon) & Chroma Key
        Sub->>Sub: Evaluate 13-Effect Stack, 3-Way Color Wheels (Lift/Gamma/Gain), RGB Curves & LUT
        Sub->>Sub: Compute Constant-Power Stereo Pan, 3-Band EQ & dB Envelope
        Sub-->>Seq: EvaluatedClipState + Master Stereo Peak Meter
    end
    Seq-->>Out: Composite Multi-Layer Frame + Luma Waveform / Histogram / Vectorscope
```

---

## 🎞️ Separated Media & Final Export Rendering Pipeline

```mermaid
flowchart LR
    subgraph Import["📥 Phase 2 Media Ingestion"]
        Raw["Source Files\n(MP4/MOV/MKV/WebM/AVI\nWAV/MP3/AAC/FLAC/OGG\nPNG/JPG/WebP/BMP)"]
        Val["MediaValidationService\n(Path Sanitization & Allowlist)"]
        Probe["MediaMetadataService\n(<=64KB Header Probe / ffprobe)"]
        Gen["Thumbnail · Waveform (48-bin)\n& Proxy Generator (1/4, 1/2, 720p)"]
        Raw --> Val --> Probe --> Gen
    end

    subgraph Compile["🧮 Phase 5 Timeline Compilation"]
        Validator["ExportConfigurationValidator\n(480p..4K · Even YUV420p)"]
        Compiler["TimelineCompiler\n-> Immutable RenderGraph"]
        EncStrat["EncoderSelectionStrategy\n(NVENC / QSV / AMF -> CPU Fallback)"]
        Validator --> Compiler --> EncStrat
    end

    subgraph Execute["📤 Atomic Render & Verification"]
        FSM["ExportJobState FSM\n(Queued -> Rendering -> Mixing -> Muxing)"]
        AudioMix["AudioRenderer\n(48kHz 16-bit Stereo PCM Bus)"]
        Mux["ContainerMuxer\n(Atomic .tmp -> .mp4 / .mov / .wav)"]
        Verify["Binary Container Prober\n& Interrupted Export Recovery"]
        FSM --> AudioMix --> Mux --> Verify
    end

    Import --> Compile --> Execute
```

---

## 🤖 Modular Offline-First AI Studio Architecture

```mermaid
flowchart TB
    subgraph PrivacyGate["🔒 Privacy & Provider Strategy Layer"]
        Trait["AiProvider Trait"]
        Local["LocalAiProvider (Default)\n100% Offline · Zero Cloud Upload"]
        Remote["RemoteAiProvider (Opt-In)\nHTTPS Only · Explicit Consent Gate · Masked API Key"]
        Trait --> Local
        Trait --> Remote
    end

    subgraph AiServices["🧠 7 Separated AI Domain Services"]
        STT["SpeechRecognitionService\nFrame-Aligned Captions + SRT / WebVTT Import & Export"]
        Trans["SubtitleTranslationService\nES · FR · DE · JA · SI · ZH (Preserves original_text)"]
        Sil["SilenceDetectionService\nWaveform RMS Dip Scan + User-Confirmed Non-Destructive Cut"]
        Scene["SceneDetectionService\nHistogram Cut Detection + Markers + Optional Split"]
        BgRem["BackgroundRemovalService\nPortrait Matte + Progress + Atomic Cancellation"]
        AudioInt["AudioIntelligenceService & TTS\nDialogue/Music Classification · Neural Denoise · 48kHz WAV TTS"]
        Assist["AiEditingAssistant\nReviewable Highlights & 9:16 Short-Form Cut Suggestions"]
    end

    PrivacyGate --> AiServices
```

---

## 🧩 8-Phase Engineering Capability Matrix

| Phase | Subsystem | Key Engineering Deliverables | Status |
| :---: | :--- | :--- | :---: |
| **Phase 1** | **Foundation & `.cvsproj` Engine** | Multi-crate Rust workspace, rational `FrameRate` (`23.976`–`60` FPS), `.cvsproj` schema v1, atomic save, backup snapshots, crash recovery journal, SQLite WAL v1. | ✅ **Verified** |
| **Phase 2** | **Media Management System** | 7 single-responsibility media services, 14 formats (`MP4`, `MOV`, `MKV`, `WebM`, `AVI`, `MP3`, `WAV`, `AAC`, `FLAC`, `OGG`, `PNG`, `JPG`, `WebP`, `BMP`), duplicate guard, multi-size PNG thumbnails, 48-bucket waveforms, proxy presets, custom bins, SQLite v3. | ✅ **Verified** |
| **Phase 3** | **Multi-Track Timeline Engine** | Strongly typed `TimelinePosition` & `TimeRange`, 18 reversible `TimelineCommand` operations (`CommandHistory`), ripple insert/delete, roll, slip, trim, magnetic snapping, clip grouping, 500-clip `< 5ms` virtualized timeline UI. | ✅ **Verified** |
| **Phase 4** | **Editing, FX, Color, Audio & Text** | 10 editing subsystems, 13 stackable visual effects (`EffectEvaluationStrategy`), 8 transitions, 5 keyframe curves (`Bezier`, `Linear`, `EaseIn`, `EaseOut`, `Hold`), `.cube` 3D LUTs, 3-band EQ, constant-power stereo pan & peak meters, animated titles. | ✅ **Verified** |
| **Phase 5** | **Rendering & Export Pipeline** | 10 rendering components, `ExportJobState` FSM, 48 kHz stereo PCM mixer, `NVENC`/`QSV`/`AMF` hardware encoding with automatic CPU fallback, `MP4`/`MOV`/`WAV` export, cancellation cleanup, binary output validation. | ✅ **Verified** |
| **Phase 6** | **Advanced VFX, Tracking & Scopes** | 7 blend modes (`Normal`..`Lighten`), PiP presets, keyframe-animated masks (`Rectangle`, `Ellipse`, `Polygon`), Chroma Key with spill suppression, planar Motion Tracking with occlusion recovery, variable Speed Ramping, 3-way Color Wheels, `Waveform`/`Histogram`/`Vectorscope`, circular-safe Nested Sequences. | ✅ **Verified** |
| **Phase 7** | **AI-Powered Editing System** | `LocalAiProvider` (100% offline) + consented `RemoteAiProvider`, auto-subtitles with `.srt`/`.vtt` import & export, multi-language translation preserving `original_text`, user-confirmed silence removal, scene cut detection, background removal, audio classification, 48 kHz TTS, reviewable AI Assistant. | ✅ **Verified** |
| **Phase 8** | **Production Hardening & Release** | 7-Gate Senior Code Review workflow, 6-point security audit (`SEC-01..SEC-06`), 60+ FPS timeline benchmark (`~15–45 µs/frame`), interrupted export `.tmp` recovery, cryptographic auto-update (`HTTPS + SHA-256 + Ed25519`) with rollback, Windows NSIS/MSI & GitHub Pages pipelines. | ✅ **Verified** |

---

## 🛡️ 7-Gate Senior Engineering Governance & CI/CD Pipeline

Every commit and release passes through our automated **7-Gate Senior Engineering Code Review Workflow** ([`scripts/senior-code-review.ps1`](./scripts/senior-code-review.ps1)):

```mermaid
flowchart LR
    G1["Gate 1\nSOLID & Anti-Pattern Audit\n(0 unsafe, 0 todo!, 0 any)"]
    G2["Gate 2\nTauri v2 Least-Privilege\n& CSP Security Audit"]
    G3["Gate 3\nSemantic Version Sync\n(Cargo.toml & package.json)"]
    G4["Gate 4\nRust Workspace Tests\n(24/24 Unit & E2E Acceptance)"]
    G5["Gate 5\nFrontend Vitest Suite\n(14/14 Workflow Tests)"]
    G6["Gate 6\nStrict TypeScript (tsc)\n& Vite Production Build"]
    G7["Gate 7\n16 Architecture, Security\n& Phase Docs Verified"]

    G1 --> G2 --> G3 --> G4 --> G5 --> G6 --> G7
```

---

## 📂 Repository Structure

```text
callisto-video-studio/
├── Cargo.toml                                # Rust multi-crate workspace (v1.0.0-beta.1, LTO release profile)
├── package.json                              # Frontend dependencies, test, review & deployment scripts
├── vite.config.ts                            # Vite + Vitest configuration (relative './' base for Web & Tauri)
├── crates/
│   ├── callisto-core/                        # Pure Rust NLE domain & media/timeline/render/AI/release engines
│   │   └── src/
│   │       ├── lib.rs                        # Public exports & 21 comprehensive unit/integration/acceptance tests
│   │       ├── time.rs                       # Rational FrameRate, TimelinePosition, TimeRange, SMPTE & ms math
│   │       ├── project.rs                    # .cvsproj v1 manifest, missing media relink, circular nesting DAG guard
│   │       ├── timeline.rs                   # Sequence, Track, Clip, Keyframe, SpeedRamp, Mask, ChromaKey, BlendMode
│   │       ├── command.rs                    # 18 reversible TimelineCommand operations & bounded CommandHistory
│   │       ├── media_processor.rs            # Bounded <=64KB binary MP4/WAV/PNG/JPG/BMP prober, thumbnail & waveform DSP
│   │       ├── media_services.rs             # 7 separated Phase 2 media services (Validation, Metadata, Cache, Proxy, Importer)
│   │       ├── editing_subsystems.rs         # 12 Phase 4 & 6 subsystems (FX Factory, Transitions, Scopes, Motion Tracker)
│   │       ├── render.rs                     # 10 Phase 5 render subsystems (Compiler, Graph, AudioRenderer, Muxer, FSM)
│   │       ├── ai.rs                         # Phase 7 modular AI providers, SRT/VTT, translation, silence removal, TTS
│   │       ├── release.rs                    # Phase 8 security audit, 60FPS benchmark, update rollback, export recovery
│   │       ├── plugin.rs                     # Signed plugin manifest validator
│   │       └── service.rs                    # Atomic .cvsproj.tmp writer, backup snapshots & crash recovery journal
│   └── callisto-db/                          # Embedded SQLite 3 WAL persistence crate
│       └── src/
│           ├── migrations.rs                 # Forward schema migrations V1 -> V3
│           └── repository.rs                 # Thread-safe repository & interrupted export job recovery
├── src-tauri/                                # Tauri v2 desktop application host
│   ├── tauri.conf.json                       # CSP, .cvsproj file association, NSIS (.exe) & WiX (.msi) bundler
│   ├── capabilities/default.json             # Least-privilege window permissions (zero arbitrary shell access)
│   └── src/
│       ├── state.rs                          # Thread-safe AppState & automatic startup recovery
│       └── commands/                         # 6 domain-separated IPC command modules
│           ├── project_cmds.rs
│           ├── media_cmds.rs
│           ├── timeline_cmds.rs
│           ├── render_cmds.rs
│           ├── ai_cmds.rs
│           └── system_cmds.rs
├── src/                                      # React 18 + TypeScript 5.6 + Tailwind CSS Workstation Frontend
│   ├── types/callisto.ts                     # Strict TypeScript domain contracts & frame evaluator
│   ├── services/
│   │   ├── ipc.ts                            # Typed Tauri invoke wrapper + Browser Web Engine Fallback
│   │   ├── playbackEngine.ts                 # Rational PlaybackSyncController
│   │   └── aiSubtitleAndVfxService.ts        # Pure SRT/VTT, PiP, Motion Tracker & Silence Removal domain helpers
│   ├── store/                                # Zustand stores (useProjectStore, useWorkspaceStore, useNotificationStore)
│   ├── components/
│   │   ├── shell/                            # TopMenuBar, MainToolbar, StatusBar
│   │   ├── panels/                           # MediaLibraryPanel, PreviewMonitorPanel, InspectorPanel (6 tabs), TimelinePanel
│   │   └── modals/                           # ProjectManagerModal, ExportModal, AiStudioModal, SettingsModal
│   └── test/App.test.tsx                     # 14 end-to-end Vitest + React Testing Library workflow tests
├── scripts/
│   ├── senior-code-review.ps1                # 7-Gate Senior Engineering Code Review automation
│   ├── deploy-release.ps1                    # 5-Stage Windows packaging, SHA-256 & latest-update.json generator
│   └── senior_review_workflow.py             # Multi-agent parallel code review workflow script
└── .github/workflows/
    ├── senior-code-review.yml                # Continuous 7-Gate CI verification on push/PR
    ├── deploy-release.yml                    # Automated Windows NSIS/MSI release & update feed publisher
    └── deploy-github-pages.yml               # Automated GitHub Pages Web Workstation deployment
```

---

## 🚀 Quick Start & Commands

```powershell
# 1. Install frontend dependencies
npm install

# 2. Run the 7-Gate Senior Engineering Code Review (Rust + Vitest + TypeScript + Security + Docs)
npm run review:senior

# 3. Run all 24 Rust workspace unit, integration & final acceptance tests
cargo test --workspace

# 4. Run all 14 Frontend Vitest + React Testing Library tests
npm test

# 5. Launch Callisto Video Studio in Web Browser mode (http://localhost:1420)
npm run dev

# 6. Launch Callisto Video Studio as a Native Windows Desktop App (Tauri 2)
npm run tauri dev

# 7. Run 5-Stage Deployment Preflight & Generate SHA256SUMS.txt + latest-update.json
npm run deploy:preflight
```

---

## ⌨️ Essential Keyboard Shortcuts

| Shortcut | Action | Shortcut | Action |
| :---: | :--- | :---: | :--- |
| `Space` | Play / Pause Timeline Transport | `V` / `C` / `T` | Select (`V`) · Split (`C`) · Trim (`T`) Tool |
| `←` / `→` | Step Backward / Forward 1 Frame | `K` / `X` / `S` | Crop (`K`) · Text (`X`) · Motion Shape (`S`) |
| `Home` / `End` | Jump to Timeline Start / End | `Ctrl+Z` / `Ctrl+Y` | Undo / Redo Timeline Command |
| `Ctrl+S` | Atomic Save Project (`.cvsproj`) | `Delete` / `Shift+Del` | Lift Delete / Ripple Delete Clip |

---

## 📚 Complete Documentation Suite

| Document | Description |
| :--- | :--- |
| 🏛️ **[ARCHITECTURE.md](./ARCHITECTURE.md)** | Full multi-crate system architecture, design patterns, SQLite schema V1–V3, and IPC contracts. |
| 📖 **[USER_GUIDE.md](./USER_GUIDE.md)** | Installation guide, step-by-step editing handbook, keyboard shortcuts, supported formats, and troubleshooting. |
| 🛠️ **[DEVELOPMENT.md](./DEVELOPMENT.md)** | Developer toolchain setup (Rust, Node.js, WebView2, FFmpeg), build commands, and coding conventions. |
| 🛡️ **[SECURITY.md](./SECURITY.md)** | Tauri v2 least-privilege capabilities, path traversal guards, subprocess argument isolation, and signed updates. |
| ✅ **[RELEASE_CHECKLIST.md](./RELEASE_CHECKLIST.md)** | Production readiness audit checklist, 60 FPS benchmark verification, and Windows installer packaging. |
| ⚖️ **[LICENSES.md](./LICENSES.md)** | Third-party SBOM inventory and FFmpeg LGPLv2.1 / H.264 / H.265 codec licensing analysis. |
| 🤝 **[CONTRIBUTING.md](./CONTRIBUTING.md)** | Senior Engineering Governance principles (SOLID, DRY, KISS) and pull request review gates. |
| 📝 **[CHANGELOG.md](./CHANGELOG.md)** | Complete semantic versioning history from `v0.1.0` (Phase 1) through `v1.0.0-beta.1` (Phase 8). |

---

<div align="center">
  <sub>Built with precision by <strong>Callisto Software Solution</strong> · Powered by Rust, Tauri 2, SQLite, React 18 & TypeScript</sub>
</div>
