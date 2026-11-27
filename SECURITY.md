<div align="center">

# 🛡️ Security Policy & Defense-in-Depth Architecture

### **Application Security, Threat Model, Privacy Controls & Responsible Disclosure**
**Maintained by Callisto Software Solution**

[![Security Audit](https://img.shields.io/badge/Security%20Audit-6%2F6%20Controls%20Verified-10b981?style=for-the-badge&logo=shield&logoColor=white)](#2-automated-security-controls-matrix-sec-01--sec-06)
[![Tauri v2 CSP](https://img.shields.io/badge/Tauri%20v2-Least--Privilege%20IPC-14b8a6?style=for-the-badge&logo=tauri&logoColor=white)](#3-defense-in-depth-security-boundary-diagram)
[![Memory Safety](https://img.shields.io/badge/Rust%20Safety-0%20Unsafe%20Blocks-f97316?style=for-the-badge&logo=rust&logoColor=white)](#2-automated-security-controls-matrix-sec-01--sec-06)
[![AI Privacy](https://img.shields.io/badge/AI%20Privacy-100%25%20Offline%20Default-8b5cf6?style=for-the-badge&logo=privacypass&logoColor=white)](#5-ai-privacy-credential-redaction--consent-gate)

<img src="./docs/assets/security-architecture-banner.svg" alt="Callisto Video Studio — Defense-in-Depth Security & Privacy Architecture" width="100%" />

</div>

---

## 🔒 1. Security Philosophy & Supported Versions

**Callisto Video Studio** is engineered from the ground up as a **secure-by-design, offline-first desktop and web Non-Linear Video Editor (NLE)**. Because video editors process untrusted media containers from third-party cameras, downloads, and external drives, we enforce strict trust boundaries between the frontend WebView, the Tauri IPC router, the pure-Rust domain engine, the SQLite WAL database, and external subprocesses (`ffmpeg`).

### Supported Versions for Security Patches

| Version | Release Channel | Supported Status | Automated Audit Gate |
| :---: | :--- | :---: | :---: |
| **`1.0.0-beta.1`** | Production Release Candidate (`main`) | ✅ **Actively Supported** | `6/6` Controls + `7/7` Senior Review Gates |
| `< 1.0.0` (`0.1.0`..`0.7.0`) | Legacy Phase Milestones | ❌ Superseded by `1.0.0-beta.1` | Upgrade to `1.0.0-beta.1` |

---

## ✅ 2. Automated Security Controls Matrix (`SEC-01` .. `SEC-06`)

Every launch of Callisto Video Studio—and every run of `npm run review:senior`—executes `ProductionEngine::run_production_readiness_audit` ([`crates/callisto-core/src/release.rs`](./crates/callisto-core/src/release.rs)) to verify all 6 mandatory security controls:

| Control ID | Security Domain | Enforced Invariant & Implementation | Verification Status |
| :---: | :--- | :--- | :---: |
| **`SEC-01`** | **Tauri v2 Least-Privilege IPC** | [`src-tauri/capabilities/default.json`](./src-tauri/capabilities/default.json) grants only window management (`minimize`, `maximize`, `fullscreen`, `close`, `set-title`) and typed IPC command invocation. **Zero arbitrary shell (`cmd.exe`, `powershell.exe`, `sh`) or unrestricted filesystem write permissions** are exposed to the WebView. | ✅ **VERIFIED** |
| **`SEC-02`** | **Path Sanitization & Extension Allowlist** | `MediaValidationService::validate_candidate_path` ([`media_services.rs`](./crates/callisto-core/src/media_services.rs)) rejects null-byte injection (`\0`), parent-directory traversal (`..`) escapes, zero-byte files, and non-allowlisted extensions before any file is opened. | ✅ **VERIFIED** |
| **`SEC-03`** | **Atomic Persistence & Crash/Export Recovery** | Project saves (`ProjectService::save_project_to_file`) and media muxing (`ContainerMuxer::write_atomic`) write to `.tmp` sibling files first and atomically rename on completion. SQLite runs in `WAL` mode with `FOREIGN_KEYS = ON`. Orphaned `.tmp` files are purged on startup. | ✅ **VERIFIED** |
| **`SEC-04`** | **Subprocess Argument Isolation (FFmpeg)** | When `ffmpeg` or `ffprobe` is invoked, arguments are passed strictly as structured OS argument vectors (`std::process::Command::new("ffmpeg").args(&vec)`), eliminating shell command injection via crafted media filenames or metadata tags. | ✅ **VERIFIED** |
| **`SEC-05`** | **Plugin Cryptographic Signature Guard** | `PluginManifest::validate` ([`plugin.rs`](./crates/callisto-core/src/plugin.rs)) rejects any native plugin (`is_native_library == true`) unless `signature_verified == true` and a valid 64-character SHA-256 hex digest is provided. | ✅ **VERIFIED** |
| **`SEC-06`** | **Signed Auto-Update & Atomic Rollback** | `SignedUpdateManifest::verify` and `UpdateManager::apply_update_with_rollback` ([`release.rs`](./crates/callisto-core/src/release.rs)) enforce `https://` transport, 64-char SHA-256 payload verification, 64-byte Ed25519 signature validation, user confirmation, and automatic binary rollback on failure. | ✅ **VERIFIED** |

---

## 🏛️ 3. Defense-in-Depth Security Boundary Diagram

```mermaid
flowchart TB
    subgraph Untrusted["🌐 Untrusted External Inputs"]
        UserFiles["External Media Files\n(MP4/MOV/MKV/WAV/PNG/SRT)"]
        WebViewUI["React 18 WebView Frontend\n(CSP: default-src 'self' · No eval/remote scripts)"]
        UpdateFeed["Remote Auto-Update Feed\n& Optional External AI Endpoint"]
    end

    subgraph Gateways["🛡️ Security Validation & Capability Gateways"]
        CapGate["Tauri v2 Capability Gate\n(src-tauri/capabilities/default.json)\nBlocks raw shell & arbitrary fs access"]
        PathGate["MediaValidationService\nNull-byte check · Extension allowlist\nBounded <=64KB header seek prober"]
        CryptoGate["SignedUpdateManifest & RemoteAiProvider\nHTTPS-only · SHA-256 + Ed25519 check\nExplicit user consent gate"]
    end

    subgraph TrustedCore["🦀 Trusted Rust Native Core (0 unsafe blocks)"]
        CoreEngine["callisto-core\nNon-destructive read-only media access\nAtomic .cvsproj.tmp write-then-rename"]
        SQLiteWAL["callisto-db (SQLite 3 WAL)\nParameterized queries (?1, ?2)\nZero SQL string concatenation"]
        SafeProc["Isolated OS Subprocess\nCommand::new('ffmpeg').args(&vec)\nNo shell interpreter (cmd/sh)"]
    end

    WebViewUI -->|"Typed JSON Payloads"| CapGate
    UserFiles -->|"Read-Only Handle"| PathGate
    UpdateFeed -->|"TLS 1.2+ / HTTPS"| CryptoGate

    CapGate --> CoreEngine & SQLiteWAL
    PathGate --> CoreEngine & SafeProc
    CryptoGate --> CoreEngine
```

---

## 🔐 4. Cryptographic Auto-Update & Automatic Rollback Flow

Callisto Video Studio never installs unverified updates silently. Every update goes through a 5-step cryptographic verification and atomic rollback protocol (`UpdateManager::apply_update_with_rollback`):

```mermaid
sequenceDiagram
    autonumber
    participant User as User / SettingsModal
    participant Upd as UpdateManager (release.rs)
    participant Verify as SignedUpdateManifest::verify
    participant Disk as Local Installation Directory

    User->>Upd: Click "Verify & Apply Update" (user_confirmed = true)
    Upd->>Disk: Stage rollback backup (callisto-video-studio.rollback.bak)
    Upd->>Verify: Validate HTTPS URL + 64-char SHA-256 + 128-hex Ed25519 Signature + Schema Version
    alt Verification Fails (Tampered Payload or Insecure HTTP)
        Verify-->>Upd: Err(SecurityViolation)
        Upd->>Disk: Restore rollback backup immediately
        Upd-->>User: Abort Update & Surface Security Alert
    else Verification Succeeds
        Verify-->>Upd: Ok(true)
        Upd->>Disk: Write callisto-video-studio.staged.tmp
        alt Post-Install Health Check Fails
            Upd->>Disk: Remove .staged.tmp & restore .rollback.bak
            Upd-->>User: Rolled Back Safely to Previous Version
        else Health Check Passes
            Upd->>Disk: Atomically rename .staged.tmp -> active binary
            Upd-->>User: Update Completed Successfully
        end
    end
```

---

## 🧠 5. AI Privacy, Credential Redaction & Consent Gate

```mermaid
flowchart LR
    Req["🎬 User Triggers AI Task\n(Subtitles / Translation / TTS)"]
    Mode{"Selected AI Provider?"}

    Local["🟢 LocalAiProvider (Default)\n• 100% On-Device Processing\n• 0 Bytes Leave Device\n• Works Completely Offline"]

    Consent{"user_consent_for_cloud_upload\n== true AND HTTPS?"}
    Blocked["🚫 SecurityViolation\nRequest Blocked Before\nAny Network Call"]
    Remote["🟣 RemoteAiProvider\n• HTTPS Encrypted Transit\n• API Key Redacted (sk-s...****)\n• Auto Fallback to Local on Error"]

    Req --> Mode
    Mode -->|"LocalOfflineEngine"| Local
    Mode -->|"ExternalAdapter"| Consent
    Consent -->|"No"| Blocked
    Consent -->|"Yes"| Remote
```

1. **100% Local Default (`LocalAiProvider`)**: By default, speech recognition, subtitle translation, silence detection, scene cut detection, background removal, audio classification, and 48 kHz WAV text-to-speech run entirely on the user's machine with zero network calls.
2. **Explicit Data-Leaves-Device Consent**: Switching to an external provider (`RemoteAiProvider`) requires checking the **"Allow Data Transmission"** opt-in consent box. If `user_consent_for_cloud_upload == false` or the endpoint is not `https://`, `RemoteAiProvider::validate_readiness()` immediately aborts with `CallistoError::SecurityViolation`.
3. **API Key Redaction**: API keys are never written into `.cvsproj` project files or plain-text logs. `AiAdapterConfig::masked_api_key()` redacts keys to `"sk-s...****"`.

---

## 📬 6. Responsible Vulnerability Disclosure Process

If you discover a security vulnerability in Callisto Video Studio, please report it responsibly:

```mermaid
flowchart LR
    Discover["🔍 1. Researcher Discovers\nVulnerability"]
    Report["📩 2. Private Report\n(Do NOT open public issue)"]
    Triage["⏱️ 3. Maintainer Triage\n(< 48 Hours Ack)"]
    Patch["🛠️ 4. Fix & 7-Gate Audit\n+ Regression Test"]
    Advisory["📢 5. Signed Release\n& Credit Attribution"]

    Discover --> Report --> Triage --> Patch --> Advisory
```

### Reporting Guidelines
1. **Do Not Open a Public Issue**: Never post active exploit payloads or zero-day details in public GitHub Issues or Discussions.
2. **Submit a Private Security Report**: Use GitHub's **Report a vulnerability** button under the repository's **Security -> Advisories** tab, or contact the **Callisto Software Solution Security Engineering Team** directly.
3. **What to Include**:
   - Affected component (`callisto-core`, `callisto-db`, `src-tauri`, or `src/`) and version (`v1.0.0-beta.1`).
   - Step-by-step reproduction or proof-of-concept (`.cvsproj` or sample media file).
   - Impact assessment (e.g., path traversal, denial-of-service on malformed container header, CSP bypass).
4. **Our Response SLA**:
   - **Initial Acknowledgment**: Within **48 hours**.
   - **Triage & Severity Classification**: Within **5 business days**.
   - **Patch & Coordinated Advisory**: Released via a signed update manifest with full researcher credit (if desired).

---

<div align="center">
  <sub>Security &amp; Privacy Engineering Governance · <strong>Callisto Video Studio</strong> · <strong>Callisto Software Solution</strong></sub>
</div>
