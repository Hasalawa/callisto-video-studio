---
name: senior-code-review
description: >-
  Executes a 7-gate Senior Engineering Code Review across Callisto Video Studio
  (Architecture & SOLID, Security & Tauri Capabilities, Semantic Versioning,
  Rust Workspace Tests, Vitest Frontend Suite, TypeScript/Vite Production Build,
  and Documentation Completeness), plus an optional multi-agent `run_workflow`
  deep architectural audit.
---

# Callisto Video Studio — Senior Engineering Code Review Skill

Use this skill whenever the user asks to verify whether the codebase meets **Senior Engineering Governance** standards or requests a comprehensive code review before a release.

## Step 1: Run the 7-Gate Automated Senior Review Script

Execute `npm run review:senior` (or `powershell -ExecutionPolicy Bypass -File scripts/senior-code-review.ps1`) via `run_command`:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/senior-code-review.ps1
```

This script verifies:
1. **Gate 1 — Architecture, SOLID & Anti-Pattern Static Analysis**:
   - Zero `unsafe {` blocks in Rust (`crates/` and `src-tauri/`).
   - Zero `todo!()`, `unimplemented!()`, or `dbg!()` macros in Rust.
   - Zero explicit `any` types (`: any`, `as any`, `<any>`) in TypeScript (`src/`).
   - Presence of all separated domain modules (`project_cmds`, `media_cmds`, `timeline_cmds`, `render_cmds`, `ai_cmds`, `system_cmds`, `media_services`, `editing_subsystems`, `render`, `ai`, `release`, `playbackEngine`, `aiSubtitleAndVfxService`).
2. **Gate 2 — Security & Tauri v2 Least-Privilege Audit**:
   - Verifies `src-tauri/capabilities/default.json` exposes no unrestricted shell or filesystem permissions.
   - Verifies `src-tauri/tauri.conf.json` enforces a strict Content Security Policy (CSP), `.cvsproj` file association, and SHA-256 installer digesting.
3. **Gate 3 — Semantic Version Alignment**:
   - Verifies `Cargo.toml` and `package.json` versions are synchronized.
4. **Gate 4 — Rust Workspace Unit, Integration & Final Acceptance Tests (`cargo test --workspace`)**:
   - Executes all 24 tests across `callisto-core`, `callisto-db`, and `callisto-video-studio`.
5. **Gate 5 — Frontend Vitest + React Testing Library Suite (`npm test`)**:
   - Executes all 14 end-to-end component and workflow tests in `src/test/App.test.tsx`.
6. **Gate 6 — Strict TypeScript & Vite Production Build (`npm run build`)**:
   - Runs `tsc && vite build` and verifies zero type or bundler errors.
7. **Gate 7 — Documentation Completeness**:
   - Verifies all 16 architecture, user guide, security, license, release checklist, and phase implementation plan documents exist on disk.

## Step 2: Optional Multi-Agent Deep Review via `run_workflow`

When a multi-agent architectural review across subsystems is requested, invoke the `run_workflow` tool with:
- `ScriptPath`: `d:\Callisto Video Studio\callisto-video-studio\scripts\senior_review_workflow.py`
- `Description`: `"Multi-agent Senior Engineering Code Review of Callisto Video Studio"`

## Step 3: Report Format

Summarize the review results in a structured table listing:
- Status of all 7 Automated Gates (`PASS` / `FAIL`).
- SOLID & Design Pattern verification summary.
- Prioritized findings (Critical / High / Medium / Low) and fixes applied.
- Honest disclosure of any remaining environment limitations (such as local unsigned builds when `CALLISTO_WINDOWS_CERT_THUMBPRINT` is not set).
