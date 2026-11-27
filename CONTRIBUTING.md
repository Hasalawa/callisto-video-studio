<div align="center">

# 🤝 Contributing to Callisto Video Studio

### **Open-Source Contribution & Senior Engineering Governance Guide**
**Maintained by Callisto Software Solution**

[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-10b981?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Hasalawa/callisto-video-studio/pulls)
[![Conventional Commits](https://img.shields.io/badge/Commits-Conventional%201.0.0-3b82f6?style=for-the-badge&logo=git&logoColor=white)](https://www.conventionalcommits.org/)
[![Governance Gate](https://img.shields.io/badge/CI%20Gate-7--Gate%20Senior%20Review-8b5cf6?style=for-the-badge&logo=githubactions&logoColor=white)](./scripts/senior-code-review.ps1)
[![Code Style](https://img.shields.io/badge/Rust%20%2B%20TS-Strict%20SOLID-f97316?style=for-the-badge&logo=rust&logoColor=white)](./ARCHITECTURE.md)

<img src="./docs/assets/contribution-workflow-banner.svg" alt="Callisto Video Studio — Open-Source Contribution & Governance Lifecycle" width="100%" />

</div>

---

## 🌟 Welcome Contributors!

Thank you for your interest in contributing to **Callisto Video Studio**! Whether you are fixing a bug, optimizing multi-track timeline performance, adding a new visual effect or transition, improving AI subtitle workflows, or enhancing documentation, this guide walks you through our **end-to-end open-source workflow**—from forking the repository and creating a branch to passing our **7-Gate Senior Engineering Code Review** and merging your Pull Request.

---

## 🧭 Table of Contents

1. [Code of Conduct & Core Engineering Tenets](#-1-code-of-conduct--core-engineering-tenets)
2. [End-to-End Contribution Workflow (Visual Map)](#-2-end-to-end-contribution-workflow-visual-map)
3. [Step-by-Step: Fork, Clone & Create a Branch](#-3-step-by-step-fork-clone--create-a-branch)
4. [Branch Naming Strategy & Git Flow](#-4-branch-naming-strategy--git-flow)
5. [Conventional Commit Message Standard](#-5-conventional-commit-message-standard)
6. [Where to Put Your Code (Crate & Module Routing)](#-6-where-to-put-your-code-crate--module-routing)
7. [Running the 7-Gate Senior Engineering Verification](#-7-running-the-7-gate-senior-engineering-verification)
8. [Opening a Pull Request & Review Process](#-8-opening-a-pull-request--review-process)
9. [Reporting Bugs & Proposing Features](#-9-reporting-bugs--proposing-features)

---

## 📜 1. Code of Conduct & Core Engineering Tenets

We foster a respectful, constructive, and high-craftsmanship engineering community. Every contribution must uphold our core architectural guarantees:

- **Strict Non-Destructive Guarantee**: Source media files on the user's disk are strictly read-only. Never mutate or delete a user's original media files.
- **Rational Integer Frame Timing**: Timeline positions must always use integer `i64` frame indices paired with rational `FrameRate { num, den }` (`23.976`..`60` FPS)—never floating-point seconds.
- **Production Craftsmanship (Zero Fake/Placeholder Code)**:
  - **Zero `unsafe {` blocks** in Rust (`crates/` and `src-tauri/`).
  - **Zero `todo!()`, `unimplemented!()`, or `dbg!()` macros** in committed Rust code.
  - **Zero explicit `any` types** (`: any`, `as any`, `<any>`) in TypeScript (`src/`).
- **SOLID & Separation of Concerns**: Keep domain logic in `callisto-core`, SQLite persistence in `callisto-db`, thin IPC adapters in `src-tauri/src/commands/`, and presentation/UI state in `src/`.

---

## 🔄 2. End-to-End Contribution Workflow (Visual Map)

```mermaid
flowchart TB
    subgraph Prep["1️⃣ Setup & Branching"]
        Issue["📌 Pick or Open a GitHub Issue"]
        Fork["🍴 Fork Repo & Clone Locally"]
        Sync["🔄 Sync with upstream/main"]
        Branch["🌿 Create Topic Branch\n(feat/* · fix/* · perf/* · docs/*)"]
        Issue --> Fork --> Sync --> Branch
    end

    subgraph Dev["2️⃣ Implementation & Testing"]
        WriteCode["⚙️ Implement Change Following SOLID & DRY"]
        WriteTests["🧪 Add Rust Unit Test & Vitest UI/Workflow Test"]
        UpdateDocs["📖 Update ARCHITECTURE.md & CHANGELOG.md"]
        WriteCode --> WriteTests --> UpdateDocs
    end

    subgraph Verify["3️⃣ Local 7-Gate Verification"]
        RunGate["🛡️ Run: npm run review:senior"]
        PassCheck{"All 7 Gates\nPassed?"}
        RunGate --> PassCheck
        PassCheck -->|"No (Fix Findings)"| WriteCode
    end

    subgraph Submit["4️⃣ Pull Request & Merge"]
        Commit["📝 Commit with Conventional Commit Format"]
        Push["⬆️ Push Branch to origin"]
        OpenPR["🚀 Open Pull Request against main"]
        CI["✅ GitHub Actions 7-Gate CI + Maintainer Review"]
        Merge["🎉 Squash & Merge into main"]
        PassCheck -->|"Yes (0 Failures)"| Commit --> Push --> OpenPR --> CI --> Merge
    end
```

---

## 🌿 3. Step-by-Step: Fork, Clone & Create a Branch

### Step 3.1: Fork & Clone the Repository
1. Click the **Fork** button at the top-right of the [Callisto Video Studio GitHub Repository](https://github.com/Hasalawa/callisto-video-studio).
2. Clone your fork to your local machine and add the `upstream` remote:

```powershell
# 1. Clone your fork
git clone https://github.com/<your-github-username>/callisto-video-studio.git
cd callisto-video-studio

# 2. Add the official upstream repository
git remote add upstream https://github.com/Hasalawa/callisto-video-studio.git

# 3. Verify your remotes (origin = your fork, upstream = official repo)
git remote -v

# 4. Install frontend dependencies
npm install
```

### Step 3.2: Keep Your `main` Branch Synchronized
Before starting any new work, always pull the latest changes from `upstream/main`:

```powershell
git checkout main
git fetch upstream
git merge upstream/main
git push origin main
```

### Step 3.3: Create a New Topic Branch
Never commit directly to `main`. Create a descriptive branch using our naming convention:

```powershell
# Example: Adding a new Halation film effect
git checkout -b feat/core-halation-film-effect

# Example: Fixing a timeline playhead snapping edge case
git checkout -b fix/timeline-playhead-snap-offset
```

---

## 🌳 4. Branch Naming Strategy & Git Flow

```mermaid
flowchart LR
    Main["🟢 main\n(Always Deployable · Protected)"]

    Feat["🟦 feat/<scope>-<description>\ne.g. feat/vfx-bezier-mask-feather"]
    Fix["🟧 fix/<scope>-<description>\ne.g. fix/db-wal-checkpoint-lock"]
    Perf["🟪 perf/<scope>-<description>\ne.g. perf/timeline-1000-clip-virtualization"]
    Refactor["🟨 refactor/<scope>-<description>\ne.g. refactor/inspector-audio-eq-tab"]
    Docs["🟩 docs/<scope>-<description>\ne.g. docs/windows-installer-guide"]
    CI["⬜ ci/<scope>-<description>\ne.g. ci/github-pages-workflow"]

    Main --> Feat & Fix & Perf & Refactor & Docs & CI
    Feat & Fix & Perf & Refactor & Docs & CI -->|"7-Gate PR Review"| Main
```

### Branch Prefix Reference Table

| Branch Prefix | When to Use | Example Branch Name |
| :--- | :--- | :--- |
| **`feat/`** | New user-facing or engine feature | `feat/ai-srt-batch-exporter` |
| **`fix/`** | Bug fix or crash recovery fix | `fix/render-wav-header-alignment` |
| **`perf/`** | Performance or memory optimization | `perf/media-waveform-seek-cache` |
| **`refactor/`** | Code restructuring without behavior change | `refactor/core-effect-strategy-trait` |
| **`docs/`** | Documentation, diagrams, or guides | `docs/contributing-gitflow-diagrams` |
| **`test/`** | Adding or expanding automated tests | `test/e2e-nested-sequence-cycle-guard` |
| **`ci/`** | GitHub Actions or PowerShell build scripts | `ci/windows-msi-artifact-signing` |

---

## 📝 5. Conventional Commit Message Standard

We follow the **[Conventional Commits 1.0.0](https://www.conventionalcommits.org/)** specification so our `CHANGELOG.md` and semantic releases stay clean and traceable.

### Commit Structure
```text
<type>(<scope>): <concise imperative summary in present tense>

[optional body explaining the "why" and architectural trade-offs]

[optional footer: Closes #123 or BREAKING CHANGE: description]
```

### Allowed `<type>` and `<scope>` Values

| Commit Type | Purpose | Valid Scopes (`<scope>`) | Example Commit Message |
| :---: | :--- | :---: | :--- |
| **`feat`** | New capability or subsystem feature | `core`, `timeline`, `media`, `render`, `vfx`, `color`, `audio`, `ai`, `db`, `ipc`, `ui` | `feat(vfx): add keyframe interpolation for polygon mask feathering` |
| **`fix`** | Bug fix or regression resolution | Same as above | `fix(render): clean up orphaned .tmp container when export is cancelled` |
| **`perf`** | Measurable speed or RAM improvement | `core`, `timeline`, `media`, `render`, `ui` | `perf(media): bound MP4 mvhd probe buffer to 64KB using SeekFrom::Start` |
| **`refactor`** | SOLID / DRY structural improvement | Any module scope | `refactor(ui): extract pure SRT/VTT helpers from useProjectStore` |
| **`test`** | Unit, integration, or E2E test additions | `core`, `db`, `tauri`, `ui` | `test(core): verify DAG cycle rejection for transitive nested sequences` |
| **`docs`** | Architecture, README, or user docs | `readme`, `arch`, `guide`, `security` | `docs(readme): embed high-DPI SVG workstation blueprint and Mermaid graphs` |
| **`ci`** | CI/CD workflows & release scripts | `actions`, `scripts`, `release` | `ci(actions): add 7-gate senior review check before Windows installer build` |

---

## 🗺️ 6. Where to Put Your Code (Crate & Module Routing)

Before writing code, use this architectural decision tree to place your logic in the correct single-responsibility module:

```mermaid
flowchart TD
    Start(["💡 What are you building or modifying?"])

    Start -->|"Frame math, .cvsproj schema,\nTimeline, FX, Render, AI, Release"| Core["⚙️ crates/callisto-core/src/"]
    Start -->|"SQLite tables, migrations,\ncache index, export queue"| DB["🗄️ crates/callisto-db/src/"]
    Start -->|"Desktop IPC command bridge\nor AppState startup"| Tauri["🛡️ src-tauri/src/"]
    Start -->|"React UI panel, modal,\ncanvas preview, or Zustand store"| Front["🖥️ src/"]

    Core --> CoreFiles["• time.rs (FrameRate, TimelinePosition, TimeRange)\n• project.rs / service.rs (.cvsproj, recovery, DAG guard)\n• media_services.rs / media_processor.rs (Import, Thumb, Proxy)\n• timeline.rs / command.rs (18 undoable TimelineCommands)\n• editing_subsystems.rs (12 FX/Color/Audio/Scope/Tracker subsystems)\n• render.rs (Compiler, Graph, AudioRenderer, Muxer, FSM)\n• ai.rs (Local/Remote AI, SRT/VTT, Translation, Silence, TTS)\n• release.rs (Security Audit, 60FPS Benchmark, Auto-Update)"]

    DB --> DBFiles["• migrations.rs (Add new forward migration V4+)\n• repository.rs (Thread-safe parameterized SQL queries)"]

    Tauri --> TauriFiles["• commands/project_cmds.rs\n• commands/media_cmds.rs\n• commands/timeline_cmds.rs\n• commands/render_cmds.rs\n• commands/ai_cmds.rs\n• commands/system_cmds.rs"]

    Front --> FrontFiles["• types/callisto.ts (Sync with Rust serde structs)\n• services/ipc.ts (Tauri invoke + Web Fallback)\n• services/playbackEngine.ts & aiSubtitleAndVfxService.ts\n• components/panels/ (Media, Preview, 6 Inspector Tabs, Virtualized Timeline)"]
```

---

## 🛡️ 7. Running the 7-Gate Senior Engineering Verification

Before pushing your branch or opening a Pull Request, run our single-command **7-Gate Senior Engineering Code Review** workflow:

```powershell
npm run review:senior
```

### What `npm run review:senior` Verifies Automatically

| Gate | Verification Check | Requirement to Pass |
| :---: | :--- | :--- |
| **Gate 1** | **Architecture, SOLID & Anti-Pattern Static Analysis** | `0` `unsafe {` blocks in Rust, `0` `todo!()` / `unimplemented!()` / `dbg!()`, `0` TypeScript `any` types, and all 13 separated domain modules intact. |
| **Gate 2** | **Security, CSP & Tauri v2 Least-Privilege Capabilities** | `src-tauri/capabilities/default.json` grants no unrestricted shell/fs access; `tauri.conf.json` enforces CSP, `.cvsproj` file association, and SHA-256 digesting. |
| **Gate 3** | **Semantic Version Alignment** | `Cargo.toml` and `package.json` semantic versions match identically. |
| **Gate 4** | **Rust Workspace Unit, Integration & Acceptance Tests** | `cargo test --workspace` passes all **24/24** tests across `callisto-core`, `callisto-db`, and `src-tauri`. |
| **Gate 5** | **Frontend Vitest + React Testing Library Suite** | `npm test` passes all **14/14** UI component and workflow tests in `src/test/App.test.tsx`. |
| **Gate 6** | **Strict TypeScript (`tsc`) & Vite Production Build** | `npm run build` compiles with `0` TypeScript errors and bundles `dist/`. |
| **Gate 7** | **Documentation & Phase Plan Completeness** | All 16 core architecture, user guide, security, license, and phase plan documents exist and are up to date. |

---

## 🚀 8. Opening a Pull Request & Review Process

Once `npm run review:senior` prints **`SENIOR ENGINEERING CODE REVIEW RESULT: PASSED (0 FAILURES across 7 GATES)`**:

1. **Stage, Commit, and Push Your Topic Branch**:
   ```powershell
   git add .
   git commit -m "feat(vfx): add keyframe interpolation for polygon mask feathering"
   git push -u origin feat/vfx-polygon-mask-feathering
   ```
2. **Open a Pull Request on GitHub**:
   - Navigate to `https://github.com/Hasalawa/callisto-video-studio/pulls` and click **New pull request**.
   - Set **base repository**: `Hasalawa/callisto-video-studio` (`main`) and **head repository**: your fork & topic branch.
3. **Include the Following in Your PR Description**:
   - **Problem / Motivation**: Which issue does this solve? (`Closes #<issue-number>`)
   - **Architectural Changes**: Which crate(s) or frontend services were updated and which design pattern was used?
   - **Verification Output**: Paste the terminal summary from `npm run review:senior` (and screenshots if UI components changed).
   - **Backward Compatibility**: Confirm that existing `.cvsproj` v1 project files and SQLite databases migrate cleanly (`#[serde(default)]` on any new struct fields).

---

## 🐛 9. Reporting Bugs & Proposing Features

- **Bug Reports**: Open a GitHub Issue including:
  1. OS version (e.g., Windows 11 23H2 x64) or Browser version (if using the Web Workstation).
  2. Frame rate and resolution of the sequence (`e.g., 1920×1080 @ 29.97 FPS`).
  3. Exact steps to reproduce and any error output from the Status Bar or terminal.
- **Security Vulnerabilities**: Please follow the responsible disclosure process in **[SECURITY.md](./SECURITY.md)** rather than posting public exploit details.

---

<div align="center">
  <sub>Thank you for helping build <strong>Callisto Video Studio</strong> · Engineered under Senior Engineering Governance by <strong>Callisto Software Solution</strong></sub>
</div>
