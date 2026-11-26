# Callisto Video Studio — Phase 3 Implementation Plan: Professional Multi-Track Timeline Engine

**Product**: Callisto Video Studio  
**Company**: Callisto Software Solution  
**Phase**: Phase 3 — Professional Multi-Track Timeline Engine  
**Governance Standard**: Callisto Video Studio Senior Engineering Governance  

---

## 1. Existing Architecture Inspection & Phase 3 Scope

### 1.1 Existing Modules Inspected
1. **Rational Timing (`crates/callisto-core/src/time.rs`)**:
   - `FrameRate { num: u32, den: u32 }` with exact constants for `24`, `25`, `30`, `50`, `60`, `23.976` (`24000/1001`), and `29.97` (`30000/1001`) FPS.
   - `frames_to_timecode` and `timecode_to_frames` with integer-only SMPTE frame calculations.
2. **Timeline Domain (`crates/callisto-core/src/timeline.rs`)**:
   - `Sequence`, `Track`, `TrackKind` (`Video`, `Audio`, `Text`), `Clip`, `TransitionSpec`, `KeyframePoint`, `TimelineMarker`, `SnapResult`, `EvaluatedClipState`.
   - Implements `split_clip`, `move_clip`, `trim_clip`, `slip_clip`, `roll_edit_clips`, `ripple_delete_clip`, `group_clips`, `ungroup_clips`, `add_marker`, `compute_magnetic_snap`, and `evaluate_frame`.
3. **Command Pattern (`crates/callisto-core/src/command.rs`)**:
   - `TimelineCommand` and bounded `CommandHistory` (`execute_command`, `undo`, `redo`).
4. **Frontend UI (`src/components/panels/TimelinePanel.tsx`)**:
   - Renders sequence tabs, track headers, timecode ruler, clip blocks, trim handles, and red playhead.

### 1.2 Architectural Enhancements Required for Phase 3
To satisfy every requirement of the **Phase 3 Specification** and **Senior Engineering Governance**:
1. **Explicit Domain Entities (`Timeline`, `TimelinePosition`, `TimeRange`, `ClipSource`, `Transition`, `Keyframe`)**:
   - Add strongly typed integer frame-based value objects in `crates/callisto-core/src/time.rs` and `timeline.rs`:
     - `TimelinePosition(pub i64)`: Non-negative integer frame index with rational time conversion (`to_timecode(rate)`, `from_timecode(tc, rate)`, `offset(delta)`).
     - `TimeRange { start: TimelinePosition, duration_frames: i64 }`: Represents `[start..end)` on the timeline or within source media, with `end()`, `contains(pos)`, `overlaps(other)`, and `intersection(other)` using pure integer arithmetic (zero floating-point drift).
     - `ClipSource`: Explicit descriptor of a clip's underlying source (`MediaAsset { asset_id, source_range: TimeRange }`, `NestedSequence { sequence_id, source_range: TimeRange }`, or `GeneratedTitle { duration_frames }`).
     - `Timeline`: Domain aggregate root wrapping sequences, active sequence selection, and sequence-level operations.
     - Type aliases `Transition = TransitionSpec` and `Keyframe = KeyframePoint` for domain clarity while maintaining 100% `.cvsproj` v1 backward compatibility.
2. **Complete Track Management Operations**:
   - Extend `Sequence` and `TimelineCommand` with full track management:
     - `add_track(kind, name)`
     - `delete_track(track_id)` (prevents deleting the last remaining track in a sequence)
     - `rename_track(track_id, new_name)`
     - `reorder_track(track_id, new_index)` (re-indexes all tracks deterministically `0..N`)
     - `set_track_flags(track_id, locked, muted, solo, visible)`
3. **Complete Clip Operations (Insert Editing, Delete, Duplicate, Multi-Select, Copy/Paste)**:
   - Extend `Sequence` and `TimelineCommand` with:
     - `insert_clip_ripple(track_id, clip, insert_frame)`: **Insert Editing** — inserts a clip at `insert_frame` (splitting any overlapping clip at `insert_frame` if present) and ripples all downstream clips on that track right by `clip.duration_frames`.
     - `delete_clip(clip_id)`: Standard non-ripple lift delete.
     - `duplicate_clip(clip_id)`: Creates an exact deep clone of `clip_id` placed immediately after `clip.end_frame()`.
4. **Centralized Command Pattern & History**:
   - Expand `TimelineCommand` in `crates/callisto-core/src/command.rs` to cover all track and clip operations (`AddTrack`, `DeleteTrack`, `RenameTrack`, `ReorderTrack`, `SetTrackFlags`, `AddClip`, `InsertClipRipple`, `DeleteClip`, `DuplicateClip`, `SplitClip`, `MoveClip`, `TrimClip`, `SlipClip`, `RollEdit`, `RippleDeleteClip`, `GroupClips`, `UngroupClips`, `AddMarker`).
5. **Modular Timeline UI Components & Viewport Virtualization**:
   - Instead of keeping all timeline rendering in one `TimelinePanel.tsx` file, decompose `src/components/panels/timeline/` into focused, single-responsibility subcomponents:
     - `TimelineRuler.tsx`: Virtualized timecode tick ruler, sequence markers, and click/drag playhead scrubbing.
     - `TimelineTrackHeader.tsx`: Track name inline rename, reorder up/down buttons, delete track button, track selection, and Lock/Mute/Solo/Visibility toggles.
     - `TimelineClipBlock.tsx`: Clip block with thumbnail badge, probed audio waveform or source in/out range, left/right trim drag handles, group badge, and right-click context menu trigger.
     - `TimelineContextMenu.tsx`: Context menu for `Split at Playhead`, `Insert / Ripple Duplicate`, `Duplicate`, `Copy`, `Paste`, `Ripple Delete`, `Lift Delete`, `Group Selected`, `Ungroup`, and `Nest Sequence`.
   - Implement **Horizontal Viewport Windowing / Virtualization**: Only render ruler ticks and clip blocks overlapping the visible horizontal scroll viewport `[scrollLeftPx - overscanPx .. scrollLeftPx + viewportWidthPx + overscanPx]`, keeping 1,000+ clip timelines smooth at 60 FPS.
6. **Separated Playback Synchronization Engine (`src/services/playbackEngine.ts`)**:
   - Separate timeline editing state from playback transport synchronization: deterministic `PlaybackSyncController` computing exact integer frame advancement from wall-clock elapsed time and rational `FrameRate { num, den }` without floating-point accumulation drift.

---

## 2. Subsystem Architecture Diagram

```mermaid
flowchart LR
    subgraph UI["Modular Timeline Presentation Layer"]
        Panel["TimelinePanel (Layout & Viewport Scroll)"]
        Ruler["TimelineRuler (Virtualized Ticks & Markers)"]
        Header["TimelineTrackHeader (Rename, Reorder, Delete, Flags)"]
        ClipUI["TimelineClipBlock (Handles, Waveform, Thumbnail)"]
        CtxMenu["TimelineContextMenu (Clip & Track Actions)"]
    end

    subgraph Sync["Playback Synchronization"]
        PlaybackCtrl["PlaybackSyncController (Rational Frame Clock)"]
    end

    subgraph Core["Rust Domain & Command Subsystem (callisto-core)"]
        Time["TimelinePosition, TimeRange, FrameRate"]
        Domain["Timeline, Sequence, Track, Clip, ClipSource"]
        Cmd["TimelineCommand & CommandHistory (Execute / Undo / Redo)"]
        Snap["Magnetic Snapping Engine"]
    end

    Panel --> Ruler & Header & ClipUI & CtxMenu
    PlaybackCtrl --> Panel
    Header & ClipUI & CtxMenu --> Cmd
    Cmd --> Domain
    Domain --> Time & Snap
```

---

## 3. Verification & Test Plan

1. **Rational Frame & TimeRange Calculations**: Verify `TimelinePosition` and `TimeRange` across all 7 required frame rates (`24`, `25`, `30`, `50`, `60`, `23.976`, `29.97` FPS).
2. **Track Lifecycle**: Create, rename, reorder, lock/mute/solo/hide, and delete tracks via `TimelineCommand` with full Undo/Redo verification.
3. **Clip Operations**: Insert edit (ripple insert with automatic split at insertion point), move, trim start/end, split at playhead, lift delete, ripple delete, duplicate, group/ungroup, and magnetic snapping.
4. **Large Timeline Performance Benchmark**: Populate a multi-track timeline with 500+ clips and verify magnetic snap + frame evaluation executes well within real-time 60 FPS (`< 16.6 ms`) budgets.
5. **End-to-End Workflow Persistence**: Create project → Import media → Add multiple clips → Create multiple tracks → Move clips → Split → Trim → Undo → Redo → Save `.cvsproj` + SQLite → Reopen → Verify exact timeline state.
