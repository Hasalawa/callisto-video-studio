---
name: deploy-release
description: >-
  Executes the Callisto Video Studio production build, packaging, checksum,
  update manifest generation, and deployment workflow (`scripts/deploy-release.ps1`
  and `.github/workflows/deploy-release.yml`).
---

# Callisto Video Studio — Production Deployment Skill

Use this skill when the user wants to prepare, verify, package, or deploy a release of **Callisto Video Studio**.

## Available Commands

1. **Fast Preflight Deployment & Update Manifest Generation (`npm run deploy:preflight`)**:
   - Runs all 7 Senior Engineering Code Review gates.
   - Detects whether code-signing secrets (`CALLISTO_WINDOWS_CERT_THUMBPRINT` / `TAURI_SIGNING_PRIVATE_KEY`) are configured and honestly tags the build as `SIGNED_RELEASE` or `UNSIGNED_BETA_CANDIDATE`.
   - Packages the production bundle into `dist-release/`, computes SHA-256 digests (`dist-release/SHA256SUMS.txt`), and generates the auto-update manifest (`dist-release/latest-update.json`).
   ```powershell
   npm run deploy:preflight
   ```

2. **Full Native Windows Installer Packaging (`npm run deploy:release`)**:
   - Runs the 7-gate review, executes `npm run tauri build` to produce the Windows NSIS (`.exe`) and WiX (`.msi`) installers, copies them to `dist-release/`, and generates `SHA256SUMS.txt` and `latest-update.json`.
   ```powershell
   npm run deploy:release
   ```

3. **CI/CD GitHub Actions Release Pipeline**:
   - Defined in `.github/workflows/deploy-release.yml`.
   - Triggers automatically on version tags (`v*.*.*`, e.g., `git tag v1.0.0-beta.1 && git push origin v1.0.0-beta.1`) or manually via `workflow_dispatch`.
