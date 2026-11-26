import React, { useState } from 'react';
import {
  Move,
  Sparkles,
  Palette,
  Volume2,
  Type,
  RotateCcw,
  Plus,
  Trash2,
  Diamond,
  Film,
  Layers,
  Gauge,
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import {
  Clip,
  evaluateClipAtTimelineFrame,
  InspectorTab,
} from '../../types/callisto';

const AVAILABLE_EFFECT_PRESETS = [
  { type: 'gaussian_blur', name: 'Gaussian Blur' },
  { type: 'sharpen', name: 'Unsharp Mask / Sharpen' },
  { type: 'glow', name: 'Anamorphic Glow' },
  { type: 'film_grain', name: '35mm Film Grain' },
  { type: 'chroma_key', name: 'Chroma Key (Green Screen)' },
  { type: 'vignette_pro', name: 'Cinema Vignette' },
];

const TRANSITION_TYPES = [
  { id: '', label: 'None' },
  { id: 'FadeIn', label: 'Fade In' },
  { id: 'FadeOut', label: 'Fade Out' },
  { id: 'CrossDissolve', label: 'Cross Dissolve' },
  { id: 'ZoomIn', label: 'Zoom In' },
  { id: 'ZoomOut', label: 'Zoom Out' },
  { id: 'SlideLeft', label: 'Slide Left' },
  { id: 'SlideRight', label: 'Slide Right' },
  { id: 'WipeLeft', label: 'Wipe Left' },
  { id: 'WipeRight', label: 'Wipe Right' },
  { id: 'SpinIn', label: '3D Spin In' },
  { id: 'SpinOut', label: '3D Spin Out' },
  { id: 'BlurTransition', label: 'Blur Dissolve' },
];

const LUT_PRESETS = [
  { id: '', label: 'None (Rec.709 Linear)' },
  { id: 'Teal_And_Orange_Cinema.cube', label: 'Teal & Orange Cinema (.cube)' },
  { id: 'Kodak_2383_Film_Print.cube', label: 'Kodak 2383 Print (.cube)' },
  { id: 'Bleach_Bypass_Noir.cube', label: 'Bleach Bypass Noir (.cube)' },
  { id: 'Cyberpunk_Neon.cube', label: 'Cyberpunk Neon (.cube)' },
];

export const InspectorPanel: React.FC = () => {
  const [keyframeInterp, setKeyframeInterp] = useState<'Bezier' | 'Linear' | 'EaseIn' | 'EaseOut' | 'Hold'>('Bezier');

  const project = useProjectStore((s) => s.project);
  const selectedClipId = useProjectStore((s) => s.selectedClipId);
  const updateSelectedClip = useProjectStore((s) => s.updateSelectedClip);
  const addEffectToSelectedClip = useProjectStore((s) => s.addEffectToSelectedClip);
  const updateEffectIntensityOnSelectedClip = useProjectStore(
    (s) => s.updateEffectIntensityOnSelectedClip
  );
  const toggleEffectOnSelectedClip = useProjectStore((s) => s.toggleEffectOnSelectedClip);
  const removeEffectFromSelectedClip = useProjectStore((s) => s.removeEffectFromSelectedClip);
  const upsertKeyframeOnSelectedClip = useProjectStore((s) => s.upsertKeyframeOnSelectedClip);
  const removeKeyframeFromSelectedClip = useProjectStore(
    (s) => s.removeKeyframeFromSelectedClip
  );
  const setTransitionOnSelectedClip = useProjectStore((s) => s.setTransitionOnSelectedClip);
  const addMaskToSelectedClip = useProjectStore((s) => s.addMaskToSelectedClip);
  const updateMaskOnSelectedClip = useProjectStore((s) => s.updateMaskOnSelectedClip);
  const removeMaskFromSelectedClip = useProjectStore((s) => s.removeMaskFromSelectedClip);
  const setChromaKeyOnSelectedClip = useProjectStore((s) => s.setChromaKeyOnSelectedClip);
  const addSpeedRampPointOnSelectedClip = useProjectStore(
    (s) => s.addSpeedRampPointOnSelectedClip
  );
  const removeSpeedRampPointFromSelectedClip = useProjectStore(
    (s) => s.removeSpeedRampPointFromSelectedClip
  );
  const setMotionShapeOnSelectedClip = useProjectStore((s) => s.setMotionShapeOnSelectedClip);

  const inspectorTab = useWorkspaceStore((s) => s.inspectorTab);
  const setInspectorTab = useWorkspaceStore((s) => s.setInspectorTab);
  const playheadFrame = useWorkspaceStore((s) => s.playheadFrame);

  const activeSequence =
    project.sequences.find((s) => s.id === project.active_sequence_id) ??
    project.sequences[0];
  const selectedClip: Clip | null =
    activeSequence?.tracks
      .flatMap((t) => t.clips)
      .find((c) => c.id === selectedClipId) ?? null;

  const evaluatedNow = selectedClip
    ? evaluateClipAtTimelineFrame(selectedClip, playheadFrame)
    : null;

  const tabs: { id: InspectorTab; label: string; icon: React.ReactNode }[] = [
    { id: 'transform', label: 'Transform', icon: <Move className="w-3.5 h-3.5" /> },
    { id: 'color', label: 'Color', icon: <Palette className="w-3.5 h-3.5" /> },
    { id: 'effects', label: 'FX / Trans', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'vfx', label: 'VFX / Mask', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'audio', label: 'Audio', icon: <Volume2 className="w-3.5 h-3.5" /> },
    { id: 'text', label: 'Text / GFX', icon: <Type className="w-3.5 h-3.5" /> },
  ];

  const handleAddKeyframe = (property: string, value: number) => {
    if (!selectedClip) return;
    const relativeFrame = Math.max(
      0,
      Math.min(selectedClip.duration_frames, playheadFrame - selectedClip.start_frame)
    );
    upsertKeyframeOnSelectedClip(property, relativeFrame, value, keyframeInterp);
  };

  return (
    <aside className="h-full bg-callisto-panel border-l border-callisto-border flex flex-col text-xs select-none">
      {/* Header Tabs */}
      <div className="p-2 bg-callisto-surface border-b border-callisto-border">
        <div className="grid grid-cols-6 gap-1 bg-callisto-bg p-1 rounded border border-callisto-border">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setInspectorTab(tab.id)}
              className={`py-1.5 rounded flex flex-col items-center justify-center gap-0.5 transition-colors ${
                inspectorTab === tab.id
                  ? 'bg-callisto-accent text-white'
                  : 'text-callisto-muted hover:text-white'
              }`}
            >
              {tab.icon}
              <span className="text-[10px] font-medium">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      {!selectedClip ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-callisto-muted">
          <Move className="w-8 h-8 mb-2 text-callisto-accent/50" />
          <p className="font-medium text-callisto-text mb-1">No Clip Selected</p>
          <p className="text-[11px]">
            Select any Video, Audio, or Text clip on the timeline to inspect and keyframe its non-destructive properties.
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* Selected Clip Summary Header */}
          <div className="p-2.5 rounded bg-callisto-surface border border-callisto-border flex items-center justify-between">
            <div className="min-w-0">
              <p className="font-semibold text-callisto-text truncate">
                {selectedClip.name}
              </p>
              <p className="text-[10px] font-mono text-callisto-muted">
                Start: {selectedClip.start_frame}f · Dur: {selectedClip.duration_frames}f
                {evaluatedNow ? ` · Local: ${evaluatedNow.local_frame}f` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                updateSelectedClip((c) => ({
                  ...c,
                  transform: {
                    position_x: 0,
                    position_y: 0,
                    scale_x: 100,
                    scale_y: 100,
                    rotation_deg: 0,
                    anchor_x: 0.5,
                    anchor_y: 0.5,
                    opacity: 100,
                  },
                  crop: { top: 0, bottom: 0, left: 0, right: 0 },
                  speed: 1.0,
                  reverse: false,
                  freeze_frame: null,
                }))
              }
              title="Reset Clip Transform & Time"
              className="p-1.5 rounded bg-callisto-elevated hover:bg-callisto-border text-callisto-muted hover:text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* TAB 1: TRANSFORM & CROP & SPEED & KEYFRAMES */}
          {inspectorTab === 'transform' && (
            <div className="space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                    Transform 2D
                  </span>
                  <div className="flex items-center space-x-1">
                    <select
                      aria-label="Keyframe Interpolation Curve"
                      value={keyframeInterp}
                      onChange={(e) =>
                        setKeyframeInterp(
                          e.target.value as 'Bezier' | 'Linear' | 'EaseIn' | 'EaseOut' | 'Hold'
                        )
                      }
                      className="bg-callisto-bg border border-callisto-border rounded px-1.5 py-0.5 text-[10px] text-callisto-muted"
                    >
                      <option value="Bezier">Bezier</option>
                      <option value="Linear">Linear</option>
                      <option value="EaseIn">Ease In</option>
                      <option value="EaseOut">Ease Out</option>
                      <option value="Hold">Hold</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        handleAddKeyframe('transform.scale_x', selectedClip.transform.scale_x)
                      }
                      className="px-1.5 py-0.5 rounded bg-callisto-accent/20 text-callisto-accent hover:bg-callisto-accent hover:text-white text-[10px] flex items-center gap-0.5"
                    >
                      <Diamond className="w-2.5 h-2.5" />
                      <span>+ Keyframe</span>
                    </button>
                  </div>
                </div>

                {/* Position X / Y */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-callisto-muted text-[11px]">Position X</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleAddKeyframe(
                            'transform.position_x',
                            selectedClip.transform.position_x
                          )
                        }
                        title="Keyframe Position X"
                        className="text-callisto-muted hover:text-amber-400"
                      >
                        <Diamond className="w-2.5 h-2.5" />
                      </button>
                    </div>
                    <input
                      type="number"
                      aria-label="Position X"
                      value={selectedClip.transform.position_x}
                      onChange={(e) =>
                        updateSelectedClip((c) => ({
                          ...c,
                          transform: {
                            ...c.transform,
                            position_x: parseFloat(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full bg-callisto-bg border border-callisto-border rounded px-2 py-1 font-mono text-callisto-text"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-callisto-muted text-[11px]">Position Y</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleAddKeyframe(
                            'transform.position_y',
                            selectedClip.transform.position_y
                          )
                        }
                        title="Keyframe Position Y"
                        className="text-callisto-muted hover:text-amber-400"
                      >
                        <Diamond className="w-2.5 h-2.5" />
                      </button>
                    </div>
                    <input
                      type="number"
                      aria-label="Position Y"
                      value={selectedClip.transform.position_y}
                      onChange={(e) =>
                        updateSelectedClip((c) => ({
                          ...c,
                          transform: {
                            ...c.transform,
                            position_y: parseFloat(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full bg-callisto-bg border border-callisto-border rounded px-2 py-1 font-mono text-callisto-text"
                    />
                  </div>
                </div>

                {/* Scale & Rotation */}
                <label className="block space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-callisto-muted">Scale (%)</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono">
                        {evaluatedNow
                          ? `${Math.round(evaluatedNow.transform.scale_x)}%`
                          : `${selectedClip.transform.scale_x}%`}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleAddKeyframe('transform.scale_x', selectedClip.transform.scale_x)
                        }
                        title="Keyframe Scale"
                        className="text-callisto-muted hover:text-amber-400"
                      >
                        <Diamond className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    aria-label="Scale Percentage"
                    min={10}
                    max={300}
                    value={selectedClip.transform.scale_x}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      updateSelectedClip((c) => ({
                        ...c,
                        transform: { ...c.transform, scale_x: val, scale_y: val },
                      }));
                    }}
                    className="w-full accent-callisto-accent"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-callisto-muted">Rotation (deg)</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono">{selectedClip.transform.rotation_deg}°</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleAddKeyframe(
                            'transform.rotation_deg',
                            selectedClip.transform.rotation_deg
                          )
                        }
                        title="Keyframe Rotation"
                        className="text-callisto-muted hover:text-amber-400"
                      >
                        <Diamond className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    aria-label="Rotation Degrees"
                    min={-180}
                    max={180}
                    value={selectedClip.transform.rotation_deg}
                    onChange={(e) =>
                      updateSelectedClip((c) => ({
                        ...c,
                        transform: {
                          ...c.transform,
                          rotation_deg: parseFloat(e.target.value),
                        },
                      }))
                    }
                    className="w-full accent-callisto-accent"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-callisto-muted">Opacity (%)</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono">
                        {evaluatedNow
                          ? `${Math.round(evaluatedNow.transform.opacity)}%`
                          : `${selectedClip.transform.opacity}%`}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleAddKeyframe('transform.opacity', selectedClip.transform.opacity)
                        }
                        title="Keyframe Opacity"
                        className="text-callisto-muted hover:text-amber-400"
                      >
                        <Diamond className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    aria-label="Opacity Percentage"
                    min={0}
                    max={100}
                    value={selectedClip.transform.opacity}
                    onChange={(e) =>
                      updateSelectedClip((c) => ({
                        ...c,
                        transform: {
                          ...c.transform,
                          opacity: parseFloat(e.target.value),
                        },
                      }))
                    }
                    className="w-full accent-callisto-accent"
                  />
                </label>
              </div>

              {/* Edge Crop */}
              <div className="pt-3 border-t border-callisto-border space-y-2">
                <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                  Edge Crop (%)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(['top', 'bottom', 'left', 'right'] as const).map((edge) => (
                    <label key={edge} className="space-y-1">
                      <span className="text-callisto-muted capitalize">{edge}</span>
                      <input
                        type="number"
                        min={0}
                        max={45}
                        value={selectedClip.crop[edge]}
                        onChange={(e) =>
                          updateSelectedClip((c) => ({
                            ...c,
                            crop: {
                              ...c.crop,
                              [edge]: Math.min(45, Math.max(0, parseFloat(e.target.value) || 0)),
                            },
                          }))
                        }
                        className="w-full bg-callisto-bg border border-callisto-border rounded px-2 py-1 font-mono text-callisto-text"
                      />
                    </label>
                  ))}
                </div>
              </div>

              {/* Speed, Reverse & Freeze Frame */}
              <div className="pt-3 border-t border-callisto-border space-y-2.5">
                <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                  Speed, Reverse & Freeze Frame
                </span>
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span className="text-callisto-muted">Playback Speed</span>
                    <span className="font-mono">{selectedClip.speed.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={4.0}
                    step={0.05}
                    value={selectedClip.speed}
                    onChange={(e) =>
                      updateSelectedClip((c) => ({
                        ...c,
                        speed: parseFloat(e.target.value),
                      }))
                    }
                    className="w-full accent-callisto-accent"
                  />
                </label>

                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center space-x-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedClip.reverse}
                      onChange={(e) =>
                        updateSelectedClip((c) => ({ ...c, reverse: e.target.checked }))
                      }
                      className="accent-callisto-accent"
                    />
                    <span>Reverse Playback</span>
                  </label>

                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedClip((c) => ({
                        ...c,
                        freeze_frame:
                          c.freeze_frame !== null && c.freeze_frame !== undefined
                            ? null
                            : Math.max(0, playheadFrame - c.start_frame),
                      }))
                    }
                    className={`px-2 py-1 rounded text-[10px] font-medium border ${
                      selectedClip.freeze_frame !== null &&
                      selectedClip.freeze_frame !== undefined
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                        : 'bg-callisto-elevated border-callisto-border text-callisto-muted hover:text-white'
                    }`}
                  >
                    {selectedClip.freeze_frame !== null &&
                    selectedClip.freeze_frame !== undefined
                      ? `Frozen @ ${selectedClip.freeze_frame}f`
                      : 'Freeze Frame Here'}
                  </button>
                </div>
              </div>

              {/* Active Keyframes List */}
              {selectedClip.keyframes.length > 0 && (
                <div className="pt-3 border-t border-callisto-border space-y-1.5">
                  <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                    Keyframe Curve Points ({selectedClip.keyframes.length})
                  </span>
                  {selectedClip.keyframes.map((kf) => (
                    <div
                      key={kf.id}
                      className="px-2 py-1 rounded bg-callisto-surface border border-callisto-border flex items-center justify-between font-mono text-[10px]"
                    >
                      <span className="truncate">{kf.property}</span>
                      <div className="flex items-center space-x-2 shrink-0">
                        <span className="text-amber-300">
                          @{kf.frame_offset}f = {kf.value} ({kf.interpolation})
                        </span>
                        <button
                          type="button"
                          onClick={() => removeKeyframeFromSelectedClip(kf.id)}
                          aria-label={`Remove keyframe ${kf.id}`}
                          className="text-callisto-muted hover:text-rose-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: COLOR GRADING & LUTS */}
          {inspectorTab === 'color' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                  Color Correction & Tone
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateSelectedClip((c) => ({
                      ...c,
                      color: {
                        exposure: 0,
                        contrast: 0,
                        highlights: 0,
                        shadows: 0,
                        whites: 0,
                        blacks: 0,
                        temperature: 0,
                        tint: 0,
                        saturation: 100,
                        hue: 0,
                        vignette: 0,
                        lut_path: null,
                      },
                    }))
                  }
                  className="text-[10px] text-callisto-muted hover:text-white"
                >
                  Reset Grade
                </button>
              </div>

              {/* 3D LUT Selector */}
              <label className="block space-y-1">
                <span className="text-callisto-muted">3D Color Look-Up Table (LUT)</span>
                <select
                  aria-label="Color LUT Preset"
                  value={selectedClip.color.lut_path ?? ''}
                  onChange={(e) =>
                    updateSelectedClip((c) => ({
                      ...c,
                      color: {
                        ...c.color,
                        lut_path: e.target.value ? e.target.value : null,
                      },
                    }))
                  }
                  className="w-full bg-callisto-bg border border-callisto-border rounded px-2.5 py-1.5 text-white"
                >
                  {LUT_PRESETS.map((lut) => (
                    <option key={lut.id} value={lut.id}>
                      {lut.label}
                    </option>
                  ))}
                </select>
              </label>

              {(
                [
                  ['exposure', 'Exposure (EV)', -3, 3, 0.1],
                  ['contrast', 'Contrast', -50, 50, 1],
                  ['saturation', 'Saturation (%)', 0, 200, 1],
                  ['temperature', 'Temperature', -100, 100, 1],
                  ['tint', 'Tint', -100, 100, 1],
                  ['highlights', 'Highlights', -100, 100, 1],
                  ['shadows', 'Shadows', -100, 100, 1],
                  ['whites', 'Whites', -100, 100, 1],
                  ['blacks', 'Blacks', -100, 100, 1],
                  ['hue', 'Hue Shift (deg)', -180, 180, 1],
                  ['vignette', 'Vignette Amount', 0, 100, 1],
                ] as const
              ).map(([field, label, min, max, step]) => (
                <label key={field} className="block space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-callisto-muted">{label}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono">{selectedClip.color[field]}</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleAddKeyframe(`color.${field}`, selectedClip.color[field])
                        }
                        title={`Keyframe ${label}`}
                        className="text-callisto-muted hover:text-amber-400"
                      >
                        <Diamond className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={selectedClip.color[field]}
                    onChange={(e) =>
                      updateSelectedClip((c) => ({
                        ...c,
                        color: {
                          ...c.color,
                          [field]: parseFloat(e.target.value),
                        },
                      }))
                    }
                    className="w-full accent-callisto-violet"
                  />
                </label>
              ))}

              {/* Phase 6: Color Wheels (Lift / Gamma / Gain) & RGB Luma Curve */}
              <div className="pt-3 border-t border-callisto-border space-y-2.5">
                <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                  Color Wheels (Lift · Gamma · Gain)
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['lift', 'gamma', 'gain'] as const).map((wheel) => {
                    const wheelVal = selectedClip.color[wheel] ?? {
                      r: 0,
                      g: 0,
                      b: 0,
                      luma: 0,
                    };
                    return (
                      <div
                        key={wheel}
                        className="p-2 rounded bg-callisto-surface border border-callisto-border space-y-1"
                      >
                        <p className="text-[10px] font-semibold uppercase text-center text-violet-300">
                          {wheel}
                        </p>
                        {(['r', 'g', 'b', 'luma'] as const).map((ch) => (
                          <label key={ch} className="flex items-center justify-between text-[10px]">
                            <span className="uppercase text-callisto-muted">{ch}</span>
                            <input
                              type="number"
                              step={0.05}
                              min={-1}
                              max={1}
                              aria-label={`${wheel} ${ch}`}
                              value={wheelVal[ch]}
                              onChange={(e) =>
                                updateSelectedClip((c) => ({
                                  ...c,
                                  color: {
                                    ...c.color,
                                    [wheel]: {
                                      ...(c.color[wheel] ?? { r: 0, g: 0, b: 0, luma: 0 }),
                                      [ch]: parseFloat(e.target.value) || 0,
                                    },
                                  },
                                }))
                              }
                              className="w-12 bg-callisto-bg border border-callisto-border rounded px-1 py-0.5 font-mono text-right text-white"
                            />
                          </label>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: EFFECTS STACK & TRANSITIONS */}
          {inspectorTab === 'effects' && (
            <div className="space-y-4">
              {/* Transitions In / Out */}
              <div className="space-y-2.5 p-2.5 rounded bg-callisto-surface border border-callisto-border">
                <div className="flex items-center space-x-1.5 text-cyan-400 font-semibold">
                  <Film className="w-3.5 h-3.5" />
                  <span className="uppercase tracking-wider text-[10px]">
                    Clip Transitions (In / Out)
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-callisto-muted text-[11px]">Entry Transition</span>
                    <select
                      aria-label="Transition In Type"
                      value={selectedClip.transition_in?.transition_type ?? ''}
                      onChange={(e) =>
                        setTransitionOnSelectedClip(
                          'in',
                          e.target.value || null,
                          selectedClip.transition_in?.duration_frames ?? 24
                        )
                      }
                      className="w-full bg-callisto-bg border border-callisto-border rounded px-2 py-1 text-white"
                    >
                      {TRANSITION_TYPES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-callisto-muted text-[11px]">Exit Transition</span>
                    <select
                      aria-label="Transition Out Type"
                      value={selectedClip.transition_out?.transition_type ?? ''}
                      onChange={(e) =>
                        setTransitionOnSelectedClip(
                          'out',
                          e.target.value || null,
                          selectedClip.transition_out?.duration_frames ?? 24
                        )
                      }
                      className="w-full bg-callisto-bg border border-callisto-border rounded px-2 py-1 text-white"
                    >
                      {TRANSITION_TYPES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {/* Add Visual Effect */}
              <div className="space-y-2">
                <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                  Add Visual Effect
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {AVAILABLE_EFFECT_PRESETS.map((preset) => (
                    <button
                      key={preset.type}
                      type="button"
                      onClick={() => addEffectToSelectedClip(preset.type, preset.name)}
                      className="p-2 rounded bg-callisto-surface hover:bg-callisto-elevated border border-callisto-border text-left flex items-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3 h-3 text-callisto-accent shrink-0" />
                      <span className="truncate">{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Effects Stack with Intensity Sliders */}
              <div className="pt-2 border-t border-callisto-border space-y-2">
                <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                  Active Effect Stack ({selectedClip.effects.length})
                </span>
                {selectedClip.effects.length === 0 ? (
                  <p className="text-callisto-muted text-[11px]">
                    No active effects stacked on this clip.
                  </p>
                ) : (
                  selectedClip.effects.map((fx) => (
                    <div
                      key={fx.id}
                      className="p-2.5 rounded bg-callisto-surface border border-callisto-border space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <label className="flex items-center space-x-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={fx.enabled}
                            onChange={() => toggleEffectOnSelectedClip(fx.id)}
                            className="accent-callisto-accent"
                          />
                          <span
                            className={
                              fx.enabled ? 'text-white font-medium' : 'line-through text-callisto-muted'
                            }
                          >
                            {fx.name}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => removeEffectFromSelectedClip(fx.id)}
                          className="text-callisto-muted hover:text-rose-400"
                          aria-label={`Remove ${fx.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <label className="block space-y-1">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-callisto-muted">Effect Intensity</span>
                          <span className="font-mono text-callisto-accent">{fx.intensity}%</span>
                        </div>
                        <input
                          type="range"
                          aria-label={`${fx.name} Intensity`}
                          min={0}
                          max={100}
                          value={fx.intensity}
                          onChange={(e) =>
                            updateEffectIntensityOnSelectedClip(fx.id, parseFloat(e.target.value))
                          }
                          className="w-full accent-callisto-accent"
                        />
                      </label>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 4: VFX, MASKS, CHROMA KEY & SPEED RAMPING */}
          {inspectorTab === 'vfx' && (
            <div className="space-y-4">
              {/* 1. Masking Engine (Rectangle / Ellipse / Polygon) */}
              <div className="space-y-2 p-2.5 rounded bg-callisto-surface border border-callisto-border">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                    Layer Masks ({(selectedClip.masks ?? []).length})
                  </span>
                  <div className="flex items-center space-x-1">
                    {(['Rectangle', 'Ellipse', 'Polygon'] as const).map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => addMaskToSelectedClip(kind)}
                        className="px-1.5 py-0.5 rounded bg-callisto-elevated hover:bg-callisto-accent text-[10px] text-callisto-text hover:text-white"
                      >
                        + {kind}
                      </button>
                    ))}
                  </div>
                </div>

                {(selectedClip.masks ?? []).length === 0 ? (
                  <p className="text-[11px] text-callisto-muted">
                    Add a Rectangle, Ellipse, or Polygon mask to isolate or feather regions.
                  </p>
                ) : (
                  (selectedClip.masks ?? []).map((mask) => (
                    <div
                      key={mask.id}
                      className="p-2 rounded bg-callisto-bg border border-callisto-border space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <label className="flex items-center space-x-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={mask.enabled}
                            onChange={(e) =>
                              updateMaskOnSelectedClip(mask.id, (m) => ({
                                ...m,
                                enabled: e.target.checked,
                              }))
                            }
                            className="accent-callisto-accent"
                          />
                          <span className="font-medium text-white">{mask.name}</span>
                        </label>
                        <div className="flex items-center space-x-2">
                          <label className="flex items-center space-x-1 text-[10px] text-amber-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={mask.inverted}
                              onChange={(e) =>
                                updateMaskOnSelectedClip(mask.id, (m) => ({
                                  ...m,
                                  inverted: e.target.checked,
                                }))
                              }
                              className="accent-amber-400"
                            />
                            <span>Invert</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => removeMaskFromSelectedClip(mask.id)}
                            className="text-callisto-muted hover:text-rose-400"
                            aria-label={`Remove ${mask.name}`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[10px]">
                        <label className="space-y-0.5">
                          <span className="text-callisto-muted">Feather ({mask.feather_px}px)</span>
                          <input
                            type="range"
                            min={0}
                            max={80}
                            value={mask.feather_px}
                            onChange={(e) =>
                              updateMaskOnSelectedClip(mask.id, (m) => ({
                                ...m,
                                feather_px: parseFloat(e.target.value),
                              }))
                            }
                            className="w-full accent-callisto-accent"
                          />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-callisto-muted">Size ({mask.width_pct}%)</span>
                          <input
                            type="range"
                            min={10}
                            max={100}
                            value={mask.width_pct}
                            onChange={(e) => {
                              const v = parseFloat(e.target.value);
                              updateMaskOnSelectedClip(mask.id, (m) => ({
                                ...m,
                                width_pct: v,
                                height_pct: v,
                              }));
                            }}
                            className="w-full accent-callisto-accent"
                          />
                        </label>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* 2. Chroma Key / Green Screen */}
              <div className="space-y-2.5 p-2.5 rounded bg-callisto-surface border border-callisto-border">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-emerald-400 uppercase tracking-wider text-[10px]">
                    Chroma Key / Green Screen Compositor
                  </span>
                  <input
                    type="checkbox"
                    aria-label="Enable Chroma Key"
                    checked={Boolean(selectedClip.chroma_key?.enabled)}
                    onChange={(e) =>
                      setChromaKeyOnSelectedClip(
                        e.target.checked
                          ? {
                              enabled: true,
                              key_color_hex: selectedClip.chroma_key?.key_color_hex ?? '#00FF00',
                              similarity: selectedClip.chroma_key?.similarity ?? 40,
                              smoothness: selectedClip.chroma_key?.smoothness ?? 15,
                              spill_suppression: selectedClip.chroma_key?.spill_suppression ?? 45,
                              edge_feather_px: selectedClip.chroma_key?.edge_feather_px ?? 2,
                            }
                          : null
                      )
                    }
                    className="accent-emerald-400"
                  />
                </div>

                {selectedClip.chroma_key?.enabled && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-callisto-muted">Key Screen Color</span>
                      <input
                        type="color"
                        aria-label="Chroma Key Color"
                        value={selectedClip.chroma_key.key_color_hex}
                        onChange={(e) =>
                          setChromaKeyOnSelectedClip({
                            ...selectedClip.chroma_key!,
                            key_color_hex: e.target.value,
                          })
                        }
                        className="w-12 h-6 bg-callisto-bg border border-callisto-border rounded cursor-pointer"
                      />
                    </div>

                    {(
                      [
                        ['similarity', 'Color Similarity (%)', 1, 100],
                        ['smoothness', 'Edge Smoothness (%)', 0, 100],
                        ['spill_suppression', 'Green Spill Suppression (%)', 0, 100],
                      ] as const
                    ).map(([field, label, min, max]) => (
                      <label key={field} className="block space-y-0.5 text-[11px]">
                        <div className="flex justify-between">
                          <span className="text-callisto-muted">{label}</span>
                          <span className="font-mono">{selectedClip.chroma_key![field]}%</span>
                        </div>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          value={selectedClip.chroma_key![field]}
                          onChange={(e) =>
                            setChromaKeyOnSelectedClip({
                              ...selectedClip.chroma_key!,
                              [field]: parseFloat(e.target.value),
                            })
                          }
                          className="w-full accent-emerald-400"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Variable Speed Ramping Curve */}
              <div className="space-y-2.5 p-2.5 rounded bg-callisto-surface border border-callisto-border">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-cyan-400 uppercase tracking-wider text-[10px] flex items-center gap-1">
                    <Gauge className="w-3.5 h-3.5" />
                    Variable Speed Ramping ({(selectedClip.speed_ramp ?? []).length} pts)
                  </span>
                  <div className="flex items-center space-x-1">
                    {[0.5, 2.0, 4.0].map((mult) => (
                      <button
                        key={mult}
                        type="button"
                        onClick={() =>
                          addSpeedRampPointOnSelectedClip(
                            Math.max(0, playheadFrame - selectedClip.start_frame),
                            mult
                          )
                        }
                        className="px-1.5 py-0.5 rounded bg-callisto-elevated hover:bg-cyan-500 text-[10px] font-mono text-cyan-300 hover:text-black"
                      >
                        +{mult}x
                      </button>
                    ))}
                  </div>
                </div>

                {evaluatedNow?.effective_speed !== undefined && (
                  <p className="text-[11px] font-mono text-callisto-muted">
                    Instantaneous Speed @ Playhead:{' '}
                    <span className="text-cyan-300 font-bold">
                      {evaluatedNow.effective_speed.toFixed(2)}x
                    </span>
                  </p>
                )}

                {(selectedClip.speed_ramp ?? []).map((pt) => (
                  <div
                    key={pt.id}
                    className="px-2 py-1 rounded bg-callisto-bg border border-callisto-border flex items-center justify-between font-mono text-[10px]"
                  >
                    <span>Frame @{pt.frame_offset}f</span>
                    <div className="flex items-center space-x-2">
                      <span className="text-cyan-300">{pt.speed_multiplier.toFixed(2)}x</span>
                      <button
                        type="button"
                        onClick={() => removeSpeedRampPointFromSelectedClip(pt.id)}
                        className="text-callisto-muted hover:text-rose-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: AUDIO PROPERTIES & 3-BAND EQ */}
          {inspectorTab === 'audio' && (
            <div className="space-y-3">
              <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                Audio Gain, Pan & Fades
              </span>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-callisto-muted">Volume Level (dB)</span>
                  <span className="font-mono">{selectedClip.audio.volume_db} dB</span>
                </div>
                <input
                  type="range"
                  aria-label="Audio Volume Level"
                  min={-48}
                  max={12}
                  step={0.5}
                  value={selectedClip.audio.volume_db}
                  onChange={(e) =>
                    updateSelectedClip((c) => ({
                      ...c,
                      audio: { ...c.audio, volume_db: parseFloat(e.target.value) },
                    }))
                  }
                  className="w-full accent-emerald-400"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-callisto-muted">Input Trim Gain (dB)</span>
                  <span className="font-mono">{selectedClip.audio.gain_db} dB</span>
                </div>
                <input
                  type="range"
                  min={-24}
                  max={24}
                  step={0.5}
                  value={selectedClip.audio.gain_db}
                  onChange={(e) =>
                    updateSelectedClip((c) => ({
                      ...c,
                      audio: { ...c.audio, gain_db: parseFloat(e.target.value) },
                    }))
                  }
                  className="w-full accent-emerald-400"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-callisto-muted">Stereo Pan (L/R)</span>
                  <span className="font-mono">{selectedClip.audio.pan}</span>
                </div>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={selectedClip.audio.pan}
                  onChange={(e) =>
                    updateSelectedClip((c) => ({
                      ...c,
                      audio: { ...c.audio, pan: parseFloat(e.target.value) },
                    }))
                  }
                  className="w-full accent-emerald-400"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-callisto-muted">Fade In (frames)</span>
                  <input
                    type="number"
                    min={0}
                    value={selectedClip.audio.fade_in_frames}
                    onChange={(e) =>
                      updateSelectedClip((c) => ({
                        ...c,
                        audio: {
                          ...c.audio,
                          fade_in_frames: Math.max(0, parseInt(e.target.value, 10) || 0),
                        },
                      }))
                    }
                    className="w-full bg-callisto-bg border border-callisto-border rounded px-2 py-1 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-callisto-muted">Fade Out (frames)</span>
                  <input
                    type="number"
                    min={0}
                    value={selectedClip.audio.fade_out_frames}
                    onChange={(e) =>
                      updateSelectedClip((c) => ({
                        ...c,
                        audio: {
                          ...c.audio,
                          fade_out_frames: Math.max(0, parseInt(e.target.value, 10) || 0),
                        },
                      }))
                    }
                    className="w-full bg-callisto-bg border border-callisto-border rounded px-2 py-1 font-mono"
                  />
                </label>
              </div>

              {/* 3-Band Parametric Equalizer */}
              <div className="pt-3 border-t border-callisto-border space-y-2">
                <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                  3-Band Equalizer (Low / Mid / High)
                </span>
                {(
                  [
                    ['eq_low_db', 'Low Shelf (100 Hz)'],
                    ['eq_mid_db', 'Mid Peak (1.2 kHz)'],
                    ['eq_high_db', 'High Shelf (8 kHz)'],
                  ] as const
                ).map(([band, label]) => (
                  <label key={band} className="block space-y-1">
                    <div className="flex justify-between">
                      <span className="text-callisto-muted">{label}</span>
                      <span className="font-mono">{selectedClip.audio[band] ?? 0} dB</span>
                    </div>
                    <input
                      type="range"
                      aria-label={label}
                      min={-18}
                      max={18}
                      step={0.5}
                      value={selectedClip.audio[band] ?? 0}
                      onChange={(e) =>
                        updateSelectedClip((c) => ({
                          ...c,
                          audio: {
                            ...c.audio,
                            [band]: parseFloat(e.target.value),
                          },
                        }))
                      }
                      className="w-full accent-emerald-400"
                    />
                  </label>
                ))}

                <label className="flex items-center space-x-2 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedClip.audio.noise_reduction}
                    onChange={(e) =>
                      updateSelectedClip((c) => ({
                        ...c,
                        audio: { ...c.audio, noise_reduction: e.target.checked },
                      }))
                    }
                    className="accent-emerald-400"
                  />
                  <span>Enable Voice Isolation / Broadband Noise Reduction</span>
                </label>
              </div>
            </div>
          )}

          {/* TAB 5: TEXT, LOWER THIRDS & MOTION GRAPHICS */}
          {inspectorTab === 'text' && (
            <div className="space-y-3">
              <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                Title, Subtitles & Motion Graphics
              </span>
              {!selectedClip.text_style ? (
                <button
                  type="button"
                  onClick={() =>
                    updateSelectedClip((c) => ({
                      ...c,
                      text_style: {
                        content: c.name,
                        font_family: 'Inter',
                        font_size: 56,
                        font_weight: 700,
                        color_hex: '#FFFFFF',
                        outline_color_hex: '#000000',
                        outline_width: 2,
                        background_color_hex: null,
                        alignment: 'center',
                        shadow_color_hex: '#000000',
                        shadow_blur: 6,
                        letter_spacing: 0,
                        animation_preset: 'None',
                        template_kind: 'Title',
                      },
                    }))
                  }
                  className="w-full py-2 rounded bg-callisto-accent text-white font-medium"
                >
                  Enable Title Overlay on Clip
                </button>
              ) : (
                <div className="space-y-2.5">
                  <label className="block space-y-1">
                    <span className="text-callisto-muted">Title Text Content</span>
                    <input
                      type="text"
                      aria-label="Title Text Content"
                      value={selectedClip.text_style.content}
                      onChange={(e) =>
                        updateSelectedClip((c) => ({
                          ...c,
                          text_style: c.text_style
                            ? { ...c.text_style, content: e.target.value }
                            : null,
                        }))
                      }
                      className="w-full bg-callisto-bg border border-callisto-border rounded px-2.5 py-1.5 text-callisto-text"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-callisto-muted">Template Style</span>
                      <select
                        aria-label="Text Template Style"
                        value={selectedClip.text_style.template_kind ?? 'Title'}
                        onChange={(e) =>
                          updateSelectedClip((c) => ({
                            ...c,
                            text_style: c.text_style
                              ? { ...c.text_style, template_kind: e.target.value }
                              : null,
                          }))
                        }
                        className="w-full bg-callisto-bg border border-callisto-border rounded px-2 py-1 text-white"
                      >
                        <option value="Title">Center Hero Title</option>
                        <option value="LowerThird">Broadcast Lower Third</option>
                        <option value="Subtitle">Cinema Subtitle Caption</option>
                        <option value="CalloutBadge">Callout Pill Badge</option>
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-callisto-muted">Text Animation</span>
                      <select
                        aria-label="Text Animation Preset"
                        value={selectedClip.text_style.animation_preset ?? 'None'}
                        onChange={(e) =>
                          updateSelectedClip((c) => ({
                            ...c,
                            text_style: c.text_style
                              ? { ...c.text_style, animation_preset: e.target.value }
                              : null,
                          }))
                        }
                        className="w-full bg-callisto-bg border border-callisto-border rounded px-2 py-1 text-white"
                      >
                        <option value="None">Static (No Animation)</option>
                        <option value="Typewriter">Typewriter Reveal</option>
                        <option value="FadeUp">Fade Up Rise</option>
                        <option value="ScalePop">Elastic Scale Pop</option>
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span className="text-callisto-muted">Font Size (px)</span>
                      <span className="font-mono">{selectedClip.text_style.font_size}px</span>
                    </div>
                    <input
                      type="range"
                      min={18}
                      max={140}
                      value={selectedClip.text_style.font_size}
                      onChange={(e) =>
                        updateSelectedClip((c) => ({
                          ...c,
                          text_style: c.text_style
                            ? { ...c.text_style, font_size: parseFloat(e.target.value) }
                            : null,
                        }))
                      }
                      className="w-full accent-callisto-accent"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-callisto-muted">Fill Color</span>
                      <input
                        type="color"
                        value={selectedClip.text_style.color_hex}
                        onChange={(e) =>
                          updateSelectedClip((c) => ({
                            ...c,
                            text_style: c.text_style
                              ? { ...c.text_style, color_hex: e.target.value }
                              : null,
                          }))
                        }
                        className="w-full h-8 bg-callisto-bg border border-callisto-border rounded cursor-pointer"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-callisto-muted">Stroke Color</span>
                      <input
                        type="color"
                        value={selectedClip.text_style.outline_color_hex}
                        onChange={(e) =>
                          updateSelectedClip((c) => ({
                            ...c,
                            text_style: c.text_style
                              ? { ...c.text_style, outline_color_hex: e.target.value }
                              : null,
                          }))
                        }
                        className="w-full h-8 bg-callisto-bg border border-callisto-border rounded cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Phase 6: Motion Graphics Vector Shape Overlay */}
              <div className="pt-3 border-t border-callisto-border space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-violet-300 uppercase tracking-wider text-[10px]">
                    Motion Graphic Shape Overlay
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setMotionShapeOnSelectedClip(
                        selectedClip.motion_shape
                          ? null
                          : {
                              id: `shp-${Date.now()}`,
                              shape_kind: 'CalloutFrame',
                              fill_color_hex: '#3b82f6',
                              stroke_color_hex: '#ffffff',
                              stroke_width: 3,
                              width_pct: 40,
                              height_pct: 25,
                              corner_radius: 12,
                            }
                      )
                    }
                    className="px-2 py-0.5 rounded bg-callisto-elevated hover:bg-violet-500 text-[10px] text-violet-300 hover:text-white"
                  >
                    {selectedClip.motion_shape ? 'Remove Shape' : '+ Add Shape Graphic'}
                  </button>
                </div>

                {selectedClip.motion_shape && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-callisto-muted">Graphic Type</span>
                      <select
                        aria-label="Motion Graphic Type"
                        value={selectedClip.motion_shape.shape_kind}
                        onChange={(e) =>
                          setMotionShapeOnSelectedClip({
                            ...selectedClip.motion_shape!,
                            shape_kind: e.target.value,
                          })
                        }
                        className="w-full bg-callisto-bg border border-callisto-border rounded px-2 py-1 text-white"
                      >
                        <option value="CalloutFrame">Rounded Callout Frame</option>
                        <option value="CinemaLetterbox">2.39:1 Cinema Matte Bars</option>
                        <option value="LowerThirdBanner">Animated Vector Banner</option>
                        <option value="HighlightRing">Target Highlight Ring</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-callisto-muted">Accent Color</span>
                      <input
                        type="color"
                        value={selectedClip.motion_shape.fill_color_hex}
                        onChange={(e) =>
                          setMotionShapeOnSelectedClip({
                            ...selectedClip.motion_shape!,
                            fill_color_hex: e.target.value,
                          })
                        }
                        className="w-full h-7 bg-callisto-bg border border-callisto-border rounded cursor-pointer"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
