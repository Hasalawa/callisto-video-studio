# Contributing to Callisto Video Studio

Thank you for contributing to **Callisto Video Studio** by **Callisto Software Solution**.

---

## 1. Engineering Principles

- **Quality over Shortcuts**: Never submit fake buttons, silent no-ops, or hardcoded mock workflows claiming to be finished features.
- **Modular Architecture**:
  - Core business logic, timing math, and `.cvsproj` serialization belong in `crates/callisto-core`.
  - Database persistence and SQL migrations belong in `crates/callisto-db`.
  - Tauri IPC wrappers belong in `src-tauri/src/commands`.
  - React UI components and Zustand stores belong in `src/`.
- **Non-Destructive Guarantee**: Never mutate a user's source media files.

---

## 2. Pull Request Checklist

Before opening a Pull Request:
1. Run `cargo fmt --all -- --check` and `cargo clippy --workspace`.
2. Run `cargo test --workspace` and ensure 100% of Rust unit and integration tests pass.
3. Run `npm test` and ensure all Vitest / React Testing Library tests pass.
4. Run `npm run build` to verify strict TypeScript compilation and production asset bundling.
5. Update `CHANGELOG.md`, `ARCHITECTURE.md`, and `ROADMAP.md` if your change introduces new IPC commands, database migrations, or `.cvsproj` fields.
6. Ensure database changes include a forward migration in `crates/callisto-db/src/migrations.rs`.
