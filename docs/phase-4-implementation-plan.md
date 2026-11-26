# Callisto Video Studio — Phase 4 Implementation Plan: Professional Editing, Effects, Audio, Color Grading, Text, and Transitions

**Product**: Callisto Video Studio  
**Company**: Callisto Software Solution  
**Phase**: Phase 4 — Professional Editing, Effects, Audio, Color Grading, Text, and Transitions  
**Governance Standard**: Callisto Video Studio Senior Engineering Governance  

---

## 1. Existing Implementation Audit & Architectural Gaps

### 1.1 Existing Modules Inspected
1. **Core Timeline & Evaluation (`crates/callisto-core/src/timeline.rs`)**:
   - Contains `Transform2D`, `CropRect`, `ColorGrading`, `AudioProperties`, `TextOverlayStyle`, `EffectInstance`, `KeyframePoint`, `TransitionSpec`, and `Clip::evaluate_at_timeline_frame`.
2. **Inspector UI (`src/components/panels/InspectorPanel.tsx`)**:
   - Currently a single 1,504-line React component rendering Transform, Color, FX/Transitions, VFX/Masks, Audio, and Text/Graphics tabs.
3. **Preview Monitor (`src/components/panels/PreviewMonitorPanel.tsx`)**:
   - Evaluates active clips at `playheadFrame`, applies `Transform2D`, `CropRect`, `ColorGrading`, `gaussian_blur`, `TextOverlayStyle`, and `MotionGraphicShape` on the HTML5 2D canvas.

### 1.2 Architectural Refactoring & Enhancements Required for Phase 4
To satisfy every requirement of the **Phase 4 Specification** and **Senior Engineering Governance** (especially the prohibition against God Components and monolithic services):

1. **Dedicated Editing Subsystems (`crates/callisto-core/src/editing_subsystems.rs`)**:
   Separate all 10 editing domains into explicit, cohesive, testable subsystems:
   - **`TransformSubsystem`**: Position X/Y, Scale X/Y, uniform scaling lock (`apply_uniform_scale`), rotation (`-360..360` deg), opacity (`0..100%`), aspect ratio fit/fill calculation (`compute_aspect_fit_scale`), and reset to identity.
   - **`CropSubsystem`**: Edge crop (`top`, `bottom`, `left`, `right` `0..45%`), aspect-locked crop preset calculation (`16:9`, `9:16`, `1:1`, `4:3`, `21:9`), and effective visible rectangle validation.
   - **`SpeedSubsystem`**: Speed multiplier (`0.1x..8.0x`), speed presets (`0.25x`, `0.5x`, `1.0x`, `1.5x`, `2.0x`, `4.0x`), reverse playback, freeze-frame hold, frame blending/optical-flow interpolation mode (`Nearest`, `FrameBlending`, `OpticalFlow`), and synchronized duration recalculation.
   - **`EffectsSubsystem` (Strategy & Factory Patterns)**:
     - Supports all 13 required effect types: `Blur`, `GaussianBlur`, `Sharpen`, `Brightness`, `Contrast`, `Saturation`, `Hue`, `Exposure`, `Vignette`, `Glow`, `Noise`, `Temperature`, and `Lut`.
     - `EffectProcessorStrategy` trait + `EffectFactory::create_effect(effect_type, intensity)` + `EffectsSubsystem::reorder_effect(clip, effect_id, new_index)` + effect stacking evaluation (`evaluate_effect_stack`).
   - **`TransitionSubsystem`**:
     - Supports `FadeIn`, `FadeOut`, `CrossDissolve`, `WipeLeft`, `WipeRight`, `SlideLeft`, `SlideRight`, `ZoomIn`, `ZoomOut`, and `BlurTransition`.
     - Validates transition duration boundaries (`validate_transition_bounds`: ensures `transition_in.duration + transition_out.duration <= clip.duration_frames`) and adjacent clip overlap compatibility.
   - **`KeyframeSubsystem`**:
     - Supports keyframing `transform.position_x`, `transform.position_y`, `transform.scale_x`, `transform.scale_y`, `transform.rotation_deg`, `transform.opacity`, `audio.volume_db`, `color.*`, and `effect.<effect_id>.intensity`.
     - Supports `Linear`, `Bezier`, `EaseIn`, `EaseOut`, and `Hold` interpolation.
   - **`ColorGradingSubsystem`**:
     - 11-parameter primary grade (`exposure`, `contrast`, `highlights`, `shadows`, `whites`, `blacks`, `temperature`, `tint`, `saturation`, `hue`, `vignette`), `.cube` 3D LUT application, and Before/After bypass evaluation.
   - **`AudioEditingSubsystem`**:
     - Dedicated audio processor calculating dB-to-linear gain (`volume_db + gain_db`), fade-in/fade-out curves, 3-band EQ (`eq_low_db`, `eq_mid_db`, `eq_high_db`), constant-power stereo pan law (`left_gain`, `right_gain`), track mute/solo routing, and real-time stereo peak/RMS level metering (`AudioMeterReading { left_db, right_db, left_linear, right_linear, clipping }`).
   - **`TextGraphicsSubsystem`**:
     - Reusable title & motion graphic templates (`HeroTitle`, `BroadcastLowerThird`, `CinemaSubtitle`, `CalloutBadge`, `ChapterCard`) with font family, size, weight, alignment, fill/outline/shadow/background colors, and animations (`None`, `Typewriter`, `FadeUp`, `ScalePop`).
   - **`CompositingSubsystem`**:
     - Combines evaluated video/text/shape layers with caching of evaluated frame descriptors (`FrameEvaluationCache`) so small parameter tweaks update only the affected clip layer without re-rendering the entire timeline video.

2. **Decompose `InspectorPanel.tsx` into Single-Responsibility Tab Components (`src/components/panels/inspector/`)**:
   - `TransformInspectorTab.tsx`: Position X/Y, uniform/independent Scale X/Y toggle, Rotation, Opacity, Aspect Ratio Fit presets, Edge Crop, Speed presets, Reverse, Freeze Frame, and active Keyframe curve points.
   - `EffectsInspectorTab.tsx`: Entry/Exit Transitions with duration sliders & boundary validation, all 13 Visual Effect presets, stack reordering (Up/Down), enable/disable toggle, keyframable effect intensity, and removal.
   - `ColorInspectorTab.tsx`: 3D LUT selector, 11 primary color sliders with keyframe buttons, and Lift/Gamma/Gain 3-way color wheels.
   - `AudioInspectorTab.tsx`: Volume, Gain, Stereo Pan, Fade In/Out frame controls, 3-Band Parametric EQ, Voice Isolation toggle, and live Left/Right Stereo dB Peak Meter bars.
   - `TextInspectorTab.tsx`: Reusable Title & Lower-Third template gallery, typography controls (Font Family, Size, Weight, Alignment), Fill/Stroke/Shadow/Background color pickers, Text Animation selector, and Basic Vector Shapes.
   - `VfxInspectorTab.tsx`: Layer Masks (`Rectangle`, `Ellipse`, `Polygon`), Chroma Key compositor, and Variable Speed Ramping curve editor.

---

## 2. Subsystem Architecture Diagram

```mermaid
classDiagram
    class CompositingSubsystem {
        +evaluate_composited_frame(sequence, frame, bypass_grade) CompositedFrameDescriptor
    }
    class TransformSubsystem {
        +apply_uniform_scale(clip, scale_pct)
        +compute_aspect_fit_scale(src_w, src_h, dst_w, dst_h) (f64, f64)
        +reset_transform(clip)
    }
    class CropSubsystem {
        +apply_crop(clip, top, bottom, left, right) CallistoResult~()~
    }
    class SpeedSubsystem {
        +apply_speed_preset(clip, multiplier, preserve_pitch) CallistoResult~()~
    }
    class EffectsSubsystem {
        +create_effect(kind, intensity) EffectInstance
        +reorder_effect(clip, effect_id, new_index) CallistoResult~()~
        +evaluate_effect_stack(clip, local_frame) EvaluatedEffectSummary
    }
    class TransitionSubsystem {
        +validate_and_apply(clip, edge, spec) CallistoResult~()~
    }
    class KeyframeSubsystem {
        +evaluate_property(keyframes, property, local_frame, base_val) f64
    }
    class ColorGradingSubsystem {
        +evaluate_color(clip, local_frame, bypass) ColorGrading
    }
    class AudioEditingSubsystem {
        +compute_stereo_meter(sequence, timeline_frame) AudioMeterReading
    }
    class TextGraphicsSubsystem {
        +apply_template(clip, template_name, text)
    }

    CompositingSubsystem --> TransformSubsystem
    CompositingSubsystem --> CropSubsystem
    CompositingSubsystem --> SpeedSubsystem
    CompositingSubsystem --> EffectsSubsystem
    CompositingSubsystem --> TransitionSubsystem
    CompositingSubsystem --> KeyframeSubsystem
    CompositingSubsystem --> ColorGradingSubsystem
    CompositingSubsystem --> AudioEditingSubsystem
    CompositingSubsystem --> TextGraphicsSubsystem
```

---

## 3. Verification & Test Plan

1. **Transform & Crop Calculations**: Uniform vs non-uniform scaling, aspect ratio fit calculation, edge crop bounds validation (`0..45%`), and reset to identity.
2. **Speed Controls**: Speed presets (`0.25x..4.0x`), duration rescaling, reverse frame mapping, and freeze-frame hold.
3. **Effects Engine (13 Effects + Stacking & Reordering)**: Factory creation of all 13 effects (`blur`, `gaussian_blur`, `sharpen`, `brightness`, `contrast`, `saturation`, `hue`, `exposure`, `vignette`, `glow`, `noise`, `temperature`, `lut`), stacking, enable/disable, reordering, and keyframed effect parameter evaluation.
4. **Transition Boundary Validation**: Reject transitions whose combined In + Out duration exceeds clip duration, and verify Fade, Cross Dissolve, Wipe, Slide, Zoom, and Blur transitions.
5. **Keyframe Interpolation**: Verify `Linear`, `Bezier`, `EaseIn`, `EaseOut`, and `Hold` across transform, color, audio volume, and effect intensity properties.
6. **Audio Editing & Stereo Metering**: Verify constant-power stereo panning (`L/R`), 3-band EQ, fade-in/out gain curves, mute/solo routing, and stereo peak dB meter output.
7. **Text Templates & Persistence**: Verify reusable templates (`HeroTitle`, `BroadcastLowerThird`, `CinemaSubtitle`, `CalloutBadge`), animations, and full `.cvsproj` save/reopen persistence.
