import React from 'react';
import {
  Move,
  Sparkles,
  Palette,
  Volume2,
  Type,
  RotateCcw,
  Plus,
  Trash2,
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { useWorkspaceStore } from '../../store/useWorkspaceStore';
import { Clip, InspectorTab } from '../../types/callisto';

const AVAILABLE_EFFECT_PRESETS = [
  { type: 'gaussian_blur', name: 'Gaussian Blur' },
  { type: 'sharpen', name: 'Unsharp Mask / Sharpen' },
  { type: 'glow', name: 'Anamorphic Glow' },
  { type: 'film_grain', name: '35mm Film Grain' },
  { type: 'chroma_key', name: 'Chroma Key (Green Screen)' },
  { type: 'vignette_pro', name: 'Cinema Vignette' },
];

export const InspectorPanel: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const selectedClipId = useProjectStore((s) => s.selectedClipId);
  const updateSelectedClip = useProjectStore((s) => s.updateSelectedClip);
  const addEffectToSelectedClip = useProjectStore((s) => s.addEffectToSelectedClip);
  const toggleEffectOnSelectedClip = useProjectStore((s) => s.toggleEffectOnSelectedClip);
  const removeEffectFromSelectedClip = useProjectStore((s) => s.removeEffectFromSelectedClip);

  const inspectorTab = useWorkspaceStore((s) => s.inspectorTab);
  const setInspectorTab = useWorkspaceStore((s) => s.setInspectorTab);
  const playheadFrame = useWorkspaceStore((s) => s.playheadFrame);

  const selectedClip: Clip | null =
    project.sequences[0]?.tracks
      .flatMap((t) => t.clips)
      .find((c) => c.id === selectedClipId) ?? null;

  const tabs: { id: InspectorTab; label: string; icon: React.ReactNode }[] = [
    { id: 'transform', label: 'Transform', icon: <Move className="w-3.5 h-3.5" /> },
    { id: 'color', label: 'Color', icon: <Palette className="w-3.5 h-3.5" /> },
    { id: 'effects', label: 'Effects', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'audio', label: 'Audio', icon: <Volume2 className="w-3.5 h-3.5" /> },
    { id: 'text', label: 'Text', icon: <Type className="w-3.5 h-3.5" /> },
  ];

  const handleAddKeyframe = (property: string, value: number) => {
    if (!selectedClip) return;
    const relativeFrame = Math.max(0, playheadFrame - selectedClip.start_frame);
    updateSelectedClip((clip) => ({
      ...clip,
      keyframes: [
        ...clip.keyframes.filter(
          (k) => !(k.property === property && k.frame_offset === relativeFrame)
        ),
        {
          id: `kf-${Date.now()}`,
          property,
          frame_offset: relativeFrame,
          value,
          interpolation: 'Bezier',
        },
      ],
    }));
  };

  return (
    <aside className="h-full bg-callisto-panel border-l border-callisto-border flex flex-col text-xs select-none">
      {/* Header Tabs */}
      <div className="p-2 bg-callisto-surface border-b border-callisto-border">
        <div className="grid grid-cols-5 gap-1 bg-callisto-bg p-1 rounded border border-callisto-border">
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
                Start: {selectedClip.start_frame}f · Duration: {selectedClip.duration_frames}f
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
                }))
              }
              title="Reset Clip Transform"
              className="p-1.5 rounded bg-callisto-elevated hover:bg-callisto-border text-callisto-muted hover:text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* TAB 1: TRANSFORM & CROP & SPEED */}
          {inspectorTab === 'transform' && (
            <div className="space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                    Transform 2D
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleAddKeyframe('transform.scale_x', selectedClip.transform.scale_x)
                    }
                    className="text-[10px] text-callisto-accent hover:underline"
                  >
                    + Add Keyframe
                  </button>
                </div>

                {/* Position X / Y */}
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-callisto-muted text-[11px]">Position X (px)</span>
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
                  </label>
                  <label className="space-y-1">
                    <span className="text-callisto-muted text-[11px]">Position Y (px)</span>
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
                  </label>
                </div>

                {/* Scale & Rotation */}
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span className="text-callisto-muted">Scale (%)</span>
                    <span className="font-mono">{selectedClip.transform.scale_x}%</span>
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
                  <div className="flex justify-between">
                    <span className="text-callisto-muted">Rotation (deg)</span>
                    <span className="font-mono">{selectedClip.transform.rotation_deg}°</span>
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
                  <div className="flex justify-between">
                    <span className="text-callisto-muted">Opacity (%)</span>
                    <span className="font-mono">{selectedClip.transform.opacity}%</span>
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

              {/* Crop Section */}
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

              {/* Speed & Direction */}
              <div className="pt-3 border-t border-callisto-border space-y-2">
                <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                  Speed & Time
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
              </div>

              {/* Active Keyframes List */}
              {selectedClip.keyframes.length > 0 && (
                <div className="pt-3 border-t border-callisto-border space-y-1.5">
                  <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                    Keyframes ({selectedClip.keyframes.length})
                  </span>
                  {selectedClip.keyframes.map((kf) => (
                    <div
                      key={kf.id}
                      className="px-2 py-1 rounded bg-callisto-surface border border-callisto-border flex justify-between font-mono text-[10px]"
                    >
                      <span>{kf.property}</span>
                      <span className="text-callisto-accent">
                        @{kf.frame_offset}f = {kf.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: COLOR GRADING */}
          {inspectorTab === 'color' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                  Primary Color Wheels & Tone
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

              {(
                [
                  ['exposure', 'Exposure (EV)', -3, 3, 0.1],
                  ['contrast', 'Contrast', -50, 50, 1],
                  ['saturation', 'Saturation (%)', 0, 200, 1],
                  ['temperature', 'Temperature', -100, 100, 1],
                  ['tint', 'Tint', -100, 100, 1],
                  ['highlights', 'Highlights', -100, 100, 1],
                  ['shadows', 'Shadows', -100, 100, 1],
                  ['vignette', 'Vignette Amount', 0, 100, 1],
                ] as const
              ).map(([field, label, min, max, step]) => (
                <label key={field} className="block space-y-1">
                  <div className="flex justify-between">
                    <span className="text-callisto-muted">{label}</span>
                    <span className="font-mono">{selectedClip.color[field]}</span>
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
            </div>
          )}

          {/* TAB 3: EFFECTS STACK */}
          {inspectorTab === 'effects' && (
            <div className="space-y-3">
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
                      className="p-2 rounded bg-callisto-surface border border-callisto-border flex items-center justify-between"
                    >
                      <label className="flex items-center space-x-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={fx.enabled}
                          onChange={() => toggleEffectOnSelectedClip(fx.id)}
                          className="accent-callisto-accent"
                        />
                        <span className={fx.enabled ? 'text-white' : 'line-through text-callisto-muted'}>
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
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 4: AUDIO PROPERTIES */}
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
            </div>
          )}

          {/* TAB 5: TEXT & TYPOGRAPHY */}
          {inspectorTab === 'text' && (
            <div className="space-y-3">
              <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
                Title & Motion Graphics Overlay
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
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
