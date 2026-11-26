# Callisto Video Studio — Phase 5 Implementation Plan: Professional Rendering and Export Engine

**Product**: Callisto Video Studio  
**Company**: Callisto Software Solution  
**Phase**: Phase 5 — Professional Rendering and Export Engine  
**Governance Standard**: Callisto Video Studio Senior Engineering Governance  

---

## 1. Existing Rendering Pipeline Audit & Phase 5 Architectural Separation

### 1.1 Existing Modules Inspected
1. **`crates/callisto-core/src/render.rs`**:
   - Defines `ExportJobState` (Finite State Machine), `ExportContainerFormat` (`Mp4`, `Mov`), `VideoEncoderCodec` (`H264`, `H265`), `HardwareEncodingCapabilities` (`detect()`), `ExportSettings`, `ExportSettingsBuilder`, `CompiledRenderPlan`, `ExportValidationReport`, and `RenderEngine`.
2. **`src-tauri/src/commands/render_cmds.rs`**:
   - Exposes `get_hardware_encoding_capabilities`, `compile_render_plan`, `enqueue_export_job`, `cancel_export_job`, and `list_export_jobs`.
3. **`src/components/modals/ExportModal.tsx`**:
   - Modal dialog for export configuration, hardware encoder banner, compiled render graph summary, and export queue history.

### 1.2 Architectural Enhancements Required for Phase 5
To satisfy every requirement of the **Phase 5 Specification** and **Senior Engineering Governance**:

1. **Separate the 10 Rendering Pipeline Subsystems (`crates/callisto-core/src/render.rs`)**:
   - **`ExportConfigurationValidator`**:
     - Supports resolution presets (`480p` `854x480`, `720p` `1280x720`, `1080p` `1920x1080`, `1440p` `2560x1440`, `4K` `3840x2160`), frame rates (`24`, `25`, `30`, `50`, `60`, `23.976`, `29.97` FPS), containers (`MP4`, `MOV`, `WAV`), video codecs (`H.264`, `H.265`, `None` for audio-only `WAV`), and audio codecs (`AAC`, `PCM_S16LE`).
     - Rejects unsupported or conflicting combinations (e.g., odd pixel dimensions for YUV420p H.264/H.265, zero/excessive bitrates, path traversal/null bytes, or overwriting existing files when `overwrite_existing == false`) before any rendering starts.
   - **`TimelineCompiler` & `RenderGraph`**:
     - Compiles the non-destructive editing `Sequence` into an immutable `RenderGraph` (`CompiledRenderPlan`) resolving all media sources, clip trims, transitions, effects stacks, keyframe curves, transforms, text/graphics overlays, and audio tracks with exact rational integer frame timestamps.
   - **`VideoFrameRenderer` & `RenderCompositor`**:
     - Evaluates each timeline frame `F` through `CompositingSubsystem::evaluate_composited_frame`, applying transforms, crops, masks, chroma key, transitions, color grading, and stacked visual effects identically to the interactive preview pipeline while keeping the two pipelines decoupled.
   - **`AudioRenderer`**:
     - Renders and mixes multi-track audio instructions into a synchronized 48 kHz stereo 16-bit PCM stream (`mix_audio_buffer`), applying volume/gain dB, constant-power stereo panning, fade-in/out envelopes, 3-band EQ, and soft-knee limiting.
   - **`EncoderSelectionStrategy` (Strategy Pattern)**:
     - Evaluates hardware encoding capabilities (`NVENC`, `Intel QSV`, `AMD AMF`) and software fallbacks (`libx264`, `libx265`, `pcm_s16le`), providing automatic runtime fallback if a GPU hardware encoder fails during invocation.
   - **`ContainerMuxer`**:
     - Invokes controlled `ffmpeg` via structured argument vectors (zero shell string interpolation) or writes atomic `.tmp`-then-rename ISO-BMFF (`.mp4`/`.mov`) or RIFF WAVE (`.wav`) containers on disk, ensuring interrupted exports never leave corrupted partial output files behind.
   - **`RenderProgressService` (Observer Pattern)**:
     - Computes percentage completion, active stage name (`ExportJobState`), elapsed milliseconds, and estimated remaining seconds (`estimated_remaining_secs`) based on measured frame/audio throughput.
   - **`ExportJobManager`**:
     - Coordinates job lifecycle transitions through the `ExportJobState` FSM, atomic cancellation (`AtomicBool`), temporary `.tmp` file cleanup on cancellation/failure, and post-export binary container verification (`validate_exported_file`).

2. **FFmpeg Licensing & Patent Compliance**:
   - Documented in `LICENSES.md` and `docs/phase-5-implementation-plan.md`:
     - Callisto Video Studio dynamically probes the host system's `ffmpeg` binary via `std::process::Command` without statically linking GPL-only libraries (`libx264`/`libx265`) into the application binary.
     - Supported container and codec matrix:
       - `MP4` (`H.264` / `H.265` video + `AAC` stereo audio)
       - `MOV` (`H.264` / `H.265` video + `AAC` stereo audio)
       - `WAV` (Uncompressed 48 kHz 16-bit stereo `PCM` master audio export)

---

## 2. Rendering Pipeline Architecture Diagram

```mermaid
flowchart TB
    Config["ExportSettingsBuilder & ExportConfigurationValidator"]
    Compiler["TimelineCompiler"]
    Graph["Immutable RenderGraph (CompiledRenderPlan)"]
    VRender["VideoFrameRenderer & RenderCompositor"]
    ARender["AudioRenderer (48kHz Stereo PCM Mixer + 3-Band EQ)"]
    Strategy["EncoderSelectionStrategy (NVENC / QSV / AMF -> Software Fallback)"]
    Muxer["ContainerMuxer (Controlled FFmpeg / Atomic .tmp ISO-BMFF & RIFF WAV)"]
    Validator["Output Container & Resolution Validator (probe_media_file)"]
    Progress["RenderProgressService (Stage, %, Elapsed, Reliable ETA)"]

    Config --> Compiler --> Graph
    Graph --> VRender & ARender & Strategy
    VRender & ARender & Strategy --> Muxer
    Muxer --> Validator
    VRender & ARender & Muxer --> Progress
```

---

## 3. Supported vs Unsupported Export Configurations

| Configuration | Status | Notes |
| --- | --- | --- |
| **MP4 + H.264 + AAC** (`480p`, `720p`, `1080p`, `1440p`, `4K` @ `24/25/30/50/60` FPS) | **Supported** | Hardware (`h264_nvenc`, `h264_qsv`, `h264_amf`) with automatic software fallback. |
| **MP4 / MOV + H.265 (HEVC) + AAC** | **Supported** | Uses host `hevc_nvenc`/`hevc_qsv`/`hevc_amf`/`libx265` where available on host FFmpeg. |
| **MOV + H.264 + AAC** | **Supported** | QuickTime-compatible ISO-BMFF container with `+faststart`. |
| **WAV (Audio-Only Master Export)** | **Supported** | Uncompressed 48 kHz 16-bit stereo RIFF WAVE master mixdown. |
| **Odd Pixel Width/Height with YUV420p H.264/H.265** | **Rejected by Validator** | H.264/H.265 4:2:0 chroma subsampling requires even pixel dimensions (`width % 2 == 0`, `height % 2 == 0`). |
| **Mid-Encode Pause/Resume** | **Not Simulated** | Single-pass FFmpeg/container muxing cannot deterministically pause/resume mid-GOP without stream corruption; atomic Cancel + Re-queue is provided instead. |
