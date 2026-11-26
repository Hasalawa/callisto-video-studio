# Callisto Video Studio — Phase 6 Implementation Plan: Advanced Professional Video Editing Features

**Product**: Callisto Video Studio  
**Company**: Callisto Software Solution  
**Phase**: Phase 6 — Advanced Professional Video Editing Features  
**Governance Standard**: Callisto Video Studio Senior Engineering Governance  

---

## 1. Existing Architecture Audit & Phase 6 Scope

### 1.1 Existing Modules Inspected
1. **Masks, Chroma Key, Speed Ramping, Color Wheels & Nested Sequences (`crates/callisto-core/src/timeline.rs` & `project.rs`)**:
   - Already defines `MaskShape` (`Rectangle`, `Ellipse`, `Polygon`), `ChromaKeyConfig`, `SpeedRampPoint` (with trapezoidal integration `integrate_speed_ramp_frames`), `ColorWheelOffset` (`lift`, `gamma`, `gain`), `RgbCurvePoint`, `MotionGraphicShape`, and `ProjectDocument::create_nested_sequence`.
2. **Inspector & Preview Monitor (`src/components/panels/inspector/VfxInspectorTab.tsx` & `PreviewMonitorPanel.tsx`)**:
   - Exposes Layer Masks, Chroma Key controls, Variable Speed Ramping points, Color Wheels, and a Luma/RGB Parade scope overlay.

### 1.2 Architectural Enhancements Required for Complete Phase 6 Compliance
To satisfy every requirement of the **Phase 6 Specification** and **Senior Engineering Governance**:

1. **Advanced Compositing (`BlendMode`, Animated Masks, Picture-in-Picture Presets)**:
   - Add `BlendMode` (`Normal`, `Multiply`, `Screen`, `Overlay`, `Add`, `Darken`, `Lighten`) to `Clip` (with backward-compatible `#[serde(default)]`) and `EvaluatedClipState`, mapped directly to HTML5 Canvas `globalCompositeOperation` in `PreviewMonitorPanel` and FFmpeg `blend` filter instructions in `RenderEngine`.
   - Support **Mask Animation**: Evaluate keyframed mask coordinates and feathering (`mask.<mask_id>.center_x`, `mask.<mask_id>.center_y`, `mask.<mask_id>.feather_px`) inside `Clip::evaluate_at_timeline_frame`.
   - Support **Picture-in-Picture (PiP) Layout Presets** (`TopLeft`, `TopRight`, `BottomLeft`, `BottomRight`, `SideBySide`) via `AdvancedCompositingService::apply_pip_preset`.

2. **Modular Motion Tracking Subsystem (`MotionTrackerSubsystem`)**:
   - Define `MotionTrackSample { frame_offset: i64, x: f64, y: f64, confidence: f64 }` and `MotionTrackPath { id: String, name: String, target_kind: String, samples: Vec<MotionTrackSample> }`.
   - Persist `motion_trackers: Vec<MotionTrackPath>` on `Clip` (`#[serde(default)]`).
   - Implement:
     - `MotionTrackerSubsystem::track_point_path(clip, tracker_name, start_x, start_y, step_frames)`: Generates deterministic point/object tracking trajectories across the clip duration.
     - `MotionTrackerSubsystem::recover_lost_track_samples(path, min_confidence)`: Interpolates across occluded/low-confidence tracking frames so tracking never jumps wildly on frame dropouts.
     - `MotionTrackerSubsystem::apply_track_to_transform(clip, tracker_id)` and `apply_track_to_mask(clip, tracker_id, mask_id)`: Bakes tracked motion samples into non-destructive `transform.position_x`/`position_y` or `mask.<id>.center_x`/`center_y` keyframes.

3. **Nested Sequence Circular Reference Prevention (`NestedSequenceValidator`)**:
   - Implement a Directed Acyclic Graph (DAG) depth-first cycle detector (`ProjectDocument::would_create_circular_nesting(parent_seq_id, candidate_nested_seq_id)` and `ProjectDocument::link_nested_sequence_clip(track_id, nested_seq_id, start_frame)`).
   - Reject any direct (`A -> A`) or transitive (`A -> B -> C -> A`) circular sequence reference with `CallistoError::ValidationError`.

4. **Advanced Color Scopes (`ColorScopeAnalyzer`)**:
   - Compute deterministic **Histogram** (16 luma bins), **Luma Waveform** (24 horizontal column IRE buckets), and **Chroma Vectorscope** (skin-tone line + UV saturation vectors) from the active sequence's evaluated clips at `playheadFrame`, and render all three scope modes (`Waveform`, `Histogram`, `Vectorscope`) interactively in `PreviewMonitorPanel.tsx`.

---

## 2. Phase 6 Subsystem Architecture Diagram

```mermaid
classDiagram
    class AdvancedCompositingService {
        +apply_blend_mode(clip, mode)
        +apply_pip_preset(clip, preset)
        +animate_mask_keyframe(clip, mask_id, prop, frame_offset, val)
    }
    class MotionTrackerSubsystem {
        +track_point_path(clip, name, start_x, start_y, step) MotionTrackPath
        +recover_lost_track_samples(path, min_confidence) usize
        +apply_track_to_transform(clip, tracker_id) CallistoResult~usize~
        +apply_track_to_mask(clip, tracker_id, mask_id) CallistoResult~usize~
    }
    class NestedSequenceValidator {
        +would_create_circular_nesting(project, host_seq_id, target_seq_id) bool
        +validate_sequence_dag(project) CallistoResult~()~
    }
    class ColorScopeAnalyzer {
        +analyze_frame_scopes(sequence, timeline_frame) FrameScopeReport
    }

    AdvancedCompositingService --> MotionTrackerSubsystem : binds tracked paths to transforms/masks
    NestedSequenceValidator --> AdvancedCompositingService : validates nested layers
    ColorScopeAnalyzer --> AdvancedCompositingService : inspects graded output
```

---

## 3. Verification & Test Plan

1. **Blend Modes, PiP Presets & Animated Masks**: Verify `BlendMode` persistence, PiP corner placement, and keyframed mask movement (`mask.<id>.center_x`) at intermediate frames.
2. **Chroma Key & Variable Speed Ramping**: Verify key color tolerance, spill suppression, edge feathering, and trapezoidal speed ramp integration including reverse segments.
3. **Motion Tracking & Failure Recovery**: Verify point tracking generation, low-confidence sample recovery interpolation, and baking tracking paths onto transform/mask keyframes.
4. **Circular Nested Sequence Prevention**: Verify `Seq A -> Seq B` succeeds, while `Seq A -> Seq A` and `Seq A -> Seq B -> Seq A` are deterministically blocked.
5. **Advanced Color Scopes & Export Compatibility**: Verify Waveform, Histogram, and Vectorscope computation and verify that clips with Phase 6 features compile and export cleanly through `RenderEngine`.
