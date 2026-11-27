# Callisto Video Studio — User Guide, Installation, Keyboard Shortcuts & Troubleshooting

**Product**: Callisto Video Studio (`v1.0.0-beta.1`)  
**Organization**: Callisto Software Solution  
**Target Platform**: Windows 10 / 11 x64

---

## 1. Installation & Uninstallation Guide

### 1.1 System Requirements
- **Operating System**: Windows 10 (64-bit, build 1903+) or Windows 11 (64-bit)
- **Processor**: 4-core x86_64 CPU (Intel Core i5-8400 / AMD Ryzen 5 2600 or newer; 8-core recommended for 4K editing)
- **Memory**: 8 GB RAM minimum (16 GB+ recommended for 4K and multi-layer VFX)
- **Graphics**: DirectX 11 / WebView2 compatible GPU (NVIDIA GeForce GTX 1050+, AMD Radeon RX 560+, Intel Iris Xe)
- **Disk Space**: 500 MB for application installation + 10 GB SSD free space for thumbnails, waveforms, and proxy cache
- **Optional External Runtime**: `ffmpeg.exe` and `ffprobe.exe` on `PATH` for hardware-accelerated NVENC/QSV/AMF transcoding

### 1.2 Installing on Windows
1. Run the NSIS Setup installer (`Callisto Video Studio_1.0.0_x64-setup.exe`) or the Windows Installer package (`Callisto Video Studio_1.0.0_x64_en-US.msi`).
2. **Code Signing Note**: If running a locally compiled or unsigned beta installer (where `certificateThumbprint` is `null`), Windows SmartScreen may show a *"Windows protected your PC"* prompt. Click **More info -> Run anyway** only if you verified the SHA-256 checksum of the installer from Callisto Software Solution.
3. The installer registers the `.cvsproj` file association so double-clicking any `.cvsproj` file launches Callisto Video Studio directly.
4. Application data, SQLite database (`callisto.db`), crash recovery journals, and proxy caches are stored under `%APPDATA%\com.callistosoftware.videostudio\`.

### 1.3 Upgrading & Uninstallation
- **Upgrades**: Running a newer installer upgrades the application binary in place while preserving your SQLite database, preferences, and `.cvsproj` project files.
- **Uninstallation**: Open **Windows Settings -> Apps -> Installed Apps -> Callisto Video Studio -> Uninstall**. Your `.cvsproj` files and original media files on disk are never deleted by the uninstaller.

---

## 2. User Guide & Editing Workflow

1. **Create or Open a Project**:
   - Click **Projects** in the top menu bar or press `Ctrl+N` to select a resolution (`1080p`, `1440p`, `4K`, `9:16 Vertical`), rational frame rate (`23.976`, `24`, `25`, `29.97`, `30`, `50`, `60` FPS), and aspect ratio.
2. **Import & Organize Media**:
   - Drag and drop Video, Audio, or Image files into the **Media Library**, import an entire folder, or click **Generate Real Samples** to create verified 1080p MP4 and 48 kHz WAV test assets.
   - Switch between **Grid** and **List** views, sort by Name/Duration/Size/Type, organize assets into custom Folder Bins, or generate `1/4`, `1/2`, or `720p` proxies for smooth playback.
3. **Multi-Track Timeline Editing**:
   - Drag assets onto Video, Audio, or Text tracks.
   - Use **Split (`C`)**, **Trim Handles**, **Ripple Insert**, **Ripple Delete (`Shift+Delete`)**, **Slip Edit**, **Roll Edit**, **Clip Grouping (`Shift+Click`)**, and **Timeline Markers (`M`)**.
4. **Effects, Color Grading, VFX & Audio**:
   - Use the **Inspector** tabs (**Transform**, **Color**, **FX / Trans**, **VFX / Mask**, **Audio**, **Text / GFX**) to keyframe properties, apply 3-way color wheels (`Lift`, `Gamma`, `Gain`), RGB curves, `.cube` LUTs, layer blend modes, Picture-in-Picture presets, feathered shape masks, green-screen chroma key, point motion tracking, variable speed ramps, and 3-band audio EQ.
5. **AI Studio (100% Offline-First)**:
   - Open **AI Studio** from the main toolbar to generate frame-aligned subtitles, export/import `.srt` and `.vtt` caption files, translate subtitles across languages (`ES`, `FR`, `DE`, `JA`, `SI`, `ZH`), detect and confirm removal of dead-air silence, detect scene cuts, apply portrait background removal, classify audio tracks, or synthesize 48 kHz TTS voiceovers.
6. **Render & Export**:
   - Click **Export (`Ctrl+E`)** to choose container (`MP4`, `MOV`, `WAV`), codec (`H.264`, `H.265`, `PCM`), resolution (`480p` to `4K`), frame rate, bitrate, and hardware encoding (`NVENC`, `QSV`, `AMF` with automatic software fallback).

---

## 3. Keyboard Shortcuts Reference

| Shortcut | Action |
| --- | --- |
| `Space` | Play / Pause Timeline Transport |
| `Left Arrow` / `Right Arrow` | Step Backward / Forward 1 Frame |
| `Home` / `End` | Jump Playhead to Start (`00:00:00:00`) / End of Sequence |
| `V` | Selection Tool |
| `C` | Razor / Split Tool |
| `T` | Trim / Slip Tool |
| `K` | Crop Tool |
| `X` | Text Title Tool |
| `S` | Motion Shape Tool |
| `H` | Hand / Pan Tool |
| `Ctrl+S` | Save Active Project (`.cvsproj`) |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo Timeline Command |
| `Ctrl+C` / `Ctrl+V` | Copy / Paste Selected Clip at Playhead |
| `Delete` | Lift Delete Selected Clip |
| `Shift+Delete` | Ripple Delete Selected Clip |

---

## 4. Supported Media & Project Formats

| Category | Supported Formats & Extensions |
| --- | --- |
| **Project Manifest** | Callisto Video Studio Project (`.cvsproj` JSON schema v1) |
| **Video Import** | `.mp4`, `.mov`, `.mkv`, `.webm`, `.avi` |
| **Audio Import** | `.wav`, `.mp3`, `.aac`, `.flac`, `.ogg` |
| **Image Import** | `.png`, `.jpg`, `.jpeg`, `.webp`, `.bmp` |
| **Subtitles Import / Export** | SubRip (`.srt`), WebVTT (`.vtt`) |
| **Color LUTs** | 3D LUT (`.cube`) |
| **Master Export** | `.mp4` (`H.264` / `H.265` + `AAC`), `.mov` (`H.264` / `H.265` + `AAC`), `.wav` (`48 kHz 16-bit Stereo PCM`) |

---

## 5. Troubleshooting & Known Limitations

### 5.1 Troubleshooting
- **Missing / Offline Media Badge**: If a source file was moved or renamed on disk, click **Relink Media...** on the asset card in the Media Library and select its new file path.
- **Interrupted Project or Crash Recovery**: On startup, Callisto automatically checks `.callisto/recovery/autosave_recovery.cvsproj`. Click **Restore Unsaved Session** in the recovery banner to recover your work.
- **Hardware Encoding Fallback**: If `NVENC`, `QSV`, or `AMF` fails due to an outdated GPU driver, Callisto automatically retries using the CPU software encoder so your export still succeeds.

### 5.2 Honest Known Limitations (`v1.0.0-beta.1`)
1. **Unsigned Local / Beta Installers**: Unless built in CI with an organizational OV/EV Authenticode hardware certificate (`CALLISTO_WINDOWS_CERT_THUMBPRINT`), Windows installers are unsigned and show a SmartScreen warning on first run.
2. **H.265 / HEVC Patent Licensing**: Commercial distribution of H.265/HEVC encoders carries patent pool royalties (MPEG LA / Access Advance); Callisto relies on the user's system FFmpeg / OS Media Foundation codecs for HEVC encoding rather than bundling proprietary HEVC binaries.
3. **Local AI Acoustic Heuristics vs. Full Large-Model Weights**: To keep the desktop installer lightweight and 100% offline out-of-the-box without a multi-gigabyte model download, the built-in `LocalAiProvider` uses deterministic acoustic envelope alignment and an embedded multi-language phrase dictionary; users requiring open-vocabulary neural transcription can connect a local or remote Whisper-compatible endpoint in **AI Studio -> External API Adapter**.
