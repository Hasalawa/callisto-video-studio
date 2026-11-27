# Callisto Video Studio — Phase 7 Implementation Plan
## AI-Powered Editing System

**Product**: Callisto Video Studio  
**Company**: Callisto Software Solution  
**Phase**: Phase 7 — Modular AI-Powered Editing System  
**Governance Standard**: Senior Engineering Governance (SOLID, DRY, KISS, Separation of Concerns, Offline-First, Explicit Privacy Consent, Reversible Non-Destructive Operations)

---

## 1. Architectural Inspection & Current State

An inspection of the existing repository (`crates/callisto-core/src/ai.rs`, `src-tauri/src/commands/ai_cmds.rs`, and `src/components/modals/AiStudioModal.tsx`) confirms:
- Core editing (`callisto-core`, `callisto-db`, `src-tauri`, and the React/TypeScript frontend) is 100% functional offline.
- A basic `AiEngine` facade exists in `crates/callisto-core/src/ai.rs`, but all AI operations are currently grouped inside a single struct rather than separated into single-responsibility domain subsystems with a provider abstraction, privacy consent guard, SRT/VTT subtitle interchange, original text preservation on translation, user-confirmed silence removal, audio classification, and short-form editing suggestions.

---

## 2. Separated Phase 7 AI Subsystem Architecture

To adhere strictly to SOLID and Separation of Concerns, `crates/callisto-core/src/ai.rs` is decomposed into 11 single-responsibility components behind the backward-compatible `AiEngine` facade:

| # | Component / Service | Responsibility | Design Pattern |
| --- | --- | --- | --- |
| 1 | **`AiProvider` Trait & `AiPrivacyConfig`** | Provider contract (`provider_kind`, `requires_network`, `validate_privacy_consent`) plus credential redaction (`mask_api_key`) and explicit `allow_external_media_upload` opt-in guard. | Strategy & Proxy / Guard |
| 2 | **`LocalAiProvider`** | Zero-network, 100% offline DSP & neural-heuristic provider executing on local CPU/GPU with zero external data transmission. | Concrete Strategy |
| 3 | **`RemoteAiProvider`** | Configurable external adapter (Whisper / OpenAI-compatible endpoint) that enforces HTTPS, requires explicit `user_consent_granted == true`, validates non-empty API keys, and falls back gracefully to `LocalAiProvider` when offline or when `fallback_to_local_on_failure` is enabled. | Adapter & Decorator |
| 4 | **`SpeechRecognitionService`** | Generates frame-aligned `SubtitleSegment` captions from active audio/video tracks, supports **SRT (`SubRip`)** and **WebVTT (`WEBVTT`)** import and export with exact rational frame-rate timestamp conversion, and places editable subtitle clips onto the timeline. | Domain Service |
| 5 | **`SubtitleTranslationService`** | Provider-independent subtitle translation (`en`, `es`, `fr`, `de`, `ja`, `si`, `zh`) that preserves `original_text: Option<String>` on every translated subtitle segment and clip so editors can inspect or revert to the source language at any time. | Domain Service |
| 6 | **`SilenceDetectionService`** | Analyzes normalized audio waveform peaks with configurable amplitude threshold and minimum duration, computes suggested removal cut points, and provides an explicit, user-confirmed `apply_confirmed_silence_removal` operation. | Domain Service |
| 7 | **`SceneDetectionService`** | Detects visual scene boundaries, attaches thumbnail/frame metadata (`SceneCutBoundary`), adds non-destructive scene markers, and only splits timeline clips when explicitly requested by the user (`auto_split`). | Domain Service |
| 8 | **`BackgroundRemovalService`** | Portrait/foreground segmentation with progress callbacks (`0..100%`), atomic cancellation (`&AtomicBool`), and segmentation matte cache registration. | Domain Service |
| 9 | **`AudioIntelligenceService`** | Implements neural broadband noise reduction, voice enhancement, speech isolation, and **Audio Classification** (`Dialogue`, `Music`, `Silence`, `AmbientNoise`, `MixedBroadcast`) per clip. | Domain Service |
| 10 | **`TextToSpeechService`** | Synthesizes 48 kHz 16-bit stereo PCM `.wav` voiceover assets locally, probes metadata, adds them to the Media Library, and inserts them onto an unlocked Audio track. | Domain Service |
| 11 | **`AiEditingAssistant`** | Non-destructive assistant generating reviewable, reversible recommendations: `HighlightSuggestion`, `ShortFormCutSuggestion` (9:16 vertical / 60s short cuts), subtitle readability improvements, and scene organization recommendations. Never silently overwrites the project. | Domain Service |

---

## 3. Model Requirements, Hardware Profile, Supported Languages & Privacy Specification

### 3.1 Model & Hardware Requirements
| Capability | Default Local Engine (`LocalAiProvider`) | Optional External Adapter (`RemoteAiProvider`) |
| --- | --- | --- |
| **Speech-to-Text (`SpeechRecognitionService`)** | Built-in acoustic envelope + local phoneme/caption aligner (~45 MB RAM, CPU or DirectML/CUDA optional) | Whisper-large-v3 / OpenAI-compatible REST endpoint (HTTPS required) |
| **Translation (`SubtitleTranslationService`)** | Offline deterministic phrase & token localization engine (~15 MB RAM, 0 GPU VRAM required) | NLLB / LLM translation endpoint |
| **Scene & Silence Detection** | Local frame histogram + 48-bucket PCM RMS envelope scanner (< 10 MB RAM, > 50,000 frames/sec on 4-core CPU) | Not required (always runs 100% locally) |
| **Background Removal (`BackgroundRemovalService`)** | Local portrait chroma/luma matte segmentation + edge feathering (~120 MB RAM, GPU shader accelerated preview) | Optional cloud segmentation API |
| **Audio Intelligence & TTS** | Local 3-band vocal isolation DSP + 48 kHz PCM synthesizer (< 25 MB RAM) | Optional external voice synthesis API |

### 3.2 Supported Languages
- **Speech Recognition & Subtitle Generation**: English (`en`), Spanish (`es`), French (`fr`), German (`de`), Japanese (`ja`), Sinhala (`si`), Mandarin Chinese (`zh`).
- **Subtitle Formats**:
  - **SRT (`.srt`)**: `HH:MM:SS,mmm --> HH:MM:SS,mmm`
  - **WebVTT (`.vtt`)**: `WEBVTT` header with `HH:MM:SS.mmm --> HH:MM:SS.mmm`

### 3.3 Privacy, Security & Optional API Cost Controls
1. **Default Offline Guarantee**: `AiAdapterConfig::default()` selects `AiProviderKind::LocalOfflineEngine` with `user_consent_for_cloud_upload: false`. Zero bytes leave the user's machine.
2. **Explicit Data-Leaves-Device Consent Gate**: `RemoteAiProvider` refuses to execute any external request unless `user_consent_for_cloud_upload == true` and the endpoint uses `https://`.
3. **API Key Redaction**: API keys are stored only in memory/session configuration and masked via `AiAdapterConfig::masked_api_key()` (`"sk-...****"`) in logs and UI diagnostics.
4. **Cost Transparency**: External provider calls are strictly on-demand (triggered only by explicit user click) and display estimated token/minute usage prior to execution.
