## 📌 Related Issue(s)
<!--
  Replace 000 with the Issue number this PR resolves.
  When merged, the linked issue will close automatically!
-->
Closes #000

---

## 🎯 Summary of Changes
- **Subsystem / Crate Scope**: (`callisto-core` / `callisto-db` / `src-tauri` / `src/`)
- **What Changed**:
  - 
- **Design Pattern / Architectural Approach**:
  - 

---

## 🛡️ 7-Gate Senior Engineering Verification Checklist

- [ ] **Gate 1 (SOLID & Anti-Patterns)**: Zero `unsafe` Rust blocks, zero `todo!()` / `unimplemented!()`, and zero TypeScript `any` types.
- [ ] **Gate 2 (Security & Capabilities)**: Least-privilege Tauri v2 capabilities and strict path validation preserved.
- [ ] **Gate 3 (Version & Schema Sync)**: Backward-compatible `.cvsproj` v1 (`#[serde(default)]`) and SQLite WAL migrations intact.
- [ ] **Gate 4 (Rust Workspace Tests)**: `cargo test --workspace` passes (`24/24`).
- [ ] **Gate 5 (Frontend Vitest Suite)**: `npm test` passes (`14/14`).
- [ ] **Gate 6 (Production Build)**: `npm run build` (`tsc && vite build`) succeeds with 0 errors.
- [ ] **Gate 7 (Full Governance Script)**: `npm run review:senior` passed locally with `0 FAILURES`.
