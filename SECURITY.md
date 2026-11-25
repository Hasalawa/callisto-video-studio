# Callisto Video Studio — Security Policy & Architecture

**Company**: Callisto Software Solution  
**Product**: Callisto Video Studio

---

## 1. Security Design Principles

1. **Zero Arbitrary Shell Access**:
   - The frontend WebView has **no access** to arbitrary shell commands (`cmd.exe`, `powershell.exe`, `sh`).
   - All native operations are exposed strictly through domain-specific, strongly typed Tauri IPC commands.
2. **Principle of Least Privilege (Tauri v2 Capabilities)**:
   - Capabilities in `src-tauri/capabilities/default.json` grant only core window operations and explicit IPC command invocation.
3. **Path Validation & Canonicalization**:
   - All file paths passed across the IPC boundary (`.cvsproj` project files, imported media files, relink targets) are validated for:
     - Null-byte injection rejection.
     - Explicit extension validation (`.cvsproj` for project manifests; allowlisted video/audio/image extensions for media assets).
     - Non-destructive read-only access to user media assets.
4. **Atomic Writes & Data Integrity**:
   - `.cvsproj` files are written to a temporary sibling file first (`.cvsproj.tmp`), flushed to storage, and atomically renamed so a power loss or crash cannot corrupt an existing project file.
   - SQLite runs with `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;` with transactional writes.
5. **Safe External Process Execution (FFmpeg)**:
   - When invoking `ffmpeg` or `ffprobe`, arguments are passed as structured OS argument vectors (`std::process::Command::new("ffmpeg").args([...])`), preventing command injection via crafted filenames or metadata strings.
6. **Plugin Isolation**:
   - Third-party plugin manifests (`PluginManifest`) are validated against semantic version bounds, declared capability permissions, and SHA-256 checksums before registration. Native plugins are disabled by default unless signed or explicitly trusted.

---

## 2. Vulnerability Reporting

If you discover a security issue in Callisto Video Studio:
1. Do **not** open a public GitHub issue containing exploit details.
2. Report the vulnerability privately to the Callisto Software Solution security engineering team with reproduction steps, affected platform, and impact assessment.
3. We target initial triage within 48 hours and a remediation patch before disclosure.
