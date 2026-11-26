import React from 'react';
import {
  Film,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Diamond,
} from 'lucide-react';
import { Clip } from '../../../types/callisto';

const AVAILABLE_EFFECT_PRESETS = [
  { type: 'blur', name: 'Box Blur' },
  { type: 'gaussian_blur', name: 'Gaussian Blur' },
  { type: 'sharpen', name: 'Unsharp Mask / Sharpen' },
  { type: 'brightness', name: 'Brightness Boost' },
  { type: 'contrast', name: 'Dynamic Contrast' },
  { type: 'saturation', name: 'Color Saturation' },
  { type: 'hue', name: 'Hue Rotation' },
  { type: 'exposure', name: 'Exposure Offset' },
  { type: 'vignette_pro', name: 'Cinema Vignette' },
  { type: 'glow', name: 'Anamorphic Glow' },
  { type: 'film_grain', name: '35mm Film Grain / Noise' },
  { type: 'temperature', name: 'Color Temperature' },
  { type: 'lut_filter', name: '3D LUT Grade Filter' },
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

interface EffectsInspectorTabProps {
  selectedClip: Clip;
  onAddEffect: (effectType: string, name: string) => void;
  onUpdateEffectIntensity: (effectId: string, intensity: number) => void;
  onToggleEffect: (effectId: string) => void;
  onReorderEffect: (effectId: string, newIndex: number) => void;
  onRemoveEffect: (effectId: string) => void;
  onSetTransition: (
    edge: 'in' | 'out',
    transitionType: string | null,
    durationFrames: number
  ) => void;
  onAddKeyframe: (property: string, value: number) => void;
}

export const EffectsInspectorTab: React.FC<EffectsInspectorTabProps> = ({
  selectedClip,
  onAddEffect,
  onUpdateEffectIntensity,
  onToggleEffect,
  onReorderEffect,
  onRemoveEffect,
  onSetTransition,
  onAddKeyframe,
}) => {
  const maxTransitionFrames = Math.max(5, Math.floor(selectedClip.duration_frames / 2));

  return (
    <div className="space-y-4">
      {/* Transitions In / Out with Duration Controls */}
      <div className="space-y-2.5 p-2.5 rounded bg-callisto-surface border border-callisto-border">
        <div className="flex items-center space-x-1.5 text-cyan-400 font-semibold">
          <Film className="w-3.5 h-3.5" />
          <span className="uppercase tracking-wider text-[10px]">
            Clip Transitions (In / Out)
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="block space-y-1">
              <span className="text-callisto-muted text-[11px]">Entry Transition</span>
              <select
                aria-label="Transition In Type"
                value={selectedClip.transition_in?.transition_type ?? ''}
                onChange={(e) =>
                  onSetTransition(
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
            {selectedClip.transition_in && (
              <label className="block space-y-0.5 text-[10px]">
                <div className="flex justify-between text-callisto-muted">
                  <span>In Duration</span>
                  <span className="font-mono text-cyan-300">
                    {selectedClip.transition_in.duration_frames}f
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Transition In Duration"
                  min={5}
                  max={maxTransitionFrames}
                  value={selectedClip.transition_in.duration_frames}
                  onChange={(e) =>
                    onSetTransition(
                      'in',
                      selectedClip.transition_in!.transition_type,
                      parseInt(e.target.value, 10)
                    )
                  }
                  className="w-full accent-cyan-400"
                />
              </label>
            )}
          </div>

          <div className="space-y-1">
            <label className="block space-y-1">
              <span className="text-callisto-muted text-[11px]">Exit Transition</span>
              <select
                aria-label="Transition Out Type"
                value={selectedClip.transition_out?.transition_type ?? ''}
                onChange={(e) =>
                  onSetTransition(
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
            {selectedClip.transition_out && (
              <label className="block space-y-0.5 text-[10px]">
                <div className="flex justify-between text-callisto-muted">
                  <span>Out Duration</span>
                  <span className="font-mono text-cyan-300">
                    {selectedClip.transition_out.duration_frames}f
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Transition Out Duration"
                  min={5}
                  max={maxTransitionFrames}
                  value={selectedClip.transition_out.duration_frames}
                  onChange={(e) =>
                    onSetTransition(
                      'out',
                      selectedClip.transition_out!.transition_type,
                      parseInt(e.target.value, 10)
                    )
                  }
                  className="w-full accent-cyan-400"
                />
              </label>
            )}
          </div>
        </div>
      </div>

      {/* Add Visual Effect (13 Built-In Presets) */}
      <div className="space-y-2">
        <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
          Add Visual Effect ({AVAILABLE_EFFECT_PRESETS.length} Presets)
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {AVAILABLE_EFFECT_PRESETS.map((preset) => (
            <button
              key={preset.type}
              type="button"
              onClick={() => onAddEffect(preset.type, preset.name)}
              className="p-1.5 rounded bg-callisto-surface hover:bg-callisto-elevated border border-callisto-border text-left flex items-center gap-1.5 transition-colors text-[11px]"
            >
              <Plus className="w-3 h-3 text-callisto-accent shrink-0" />
              <span className="truncate">{preset.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Active Effects Stack with Reordering, Keyframes & Intensity Sliders */}
      <div className="pt-2 border-t border-callisto-border space-y-2">
        <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
          Active Effect Stack ({selectedClip.effects.length})
        </span>
        {selectedClip.effects.length === 0 ? (
          <p className="text-callisto-muted text-[11px]">
            No active effects stacked on this clip.
          </p>
        ) : (
          selectedClip.effects.map((fx, idx) => (
            <div
              key={fx.id}
              className="p-2.5 rounded bg-callisto-surface border border-callisto-border space-y-2"
            >
              <div className="flex items-center justify-between">
                <label className="flex items-center space-x-2 cursor-pointer min-w-0">
                  <input
                    type="checkbox"
                    checked={fx.enabled}
                    onChange={() => onToggleEffect(fx.id)}
                    className="accent-callisto-accent"
                  />
                  <span
                    className={`truncate ${
                      fx.enabled
                        ? 'text-white font-medium'
                        : 'line-through text-callisto-muted'
                    }`}
                  >
                    {fx.name}
                  </span>
                </label>

                <div className="flex items-center space-x-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onReorderEffect(fx.id, idx - 1)}
                    title="Move Effect Up in Stack"
                    className="p-0.5 text-callisto-muted hover:text-white disabled:opacity-30"
                  >
                    <ChevronUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx >= selectedClip.effects.length - 1}
                    onClick={() => onReorderEffect(fx.id, idx + 1)}
                    title="Move Effect Down in Stack"
                    className="p-0.5 text-callisto-muted hover:text-white disabled:opacity-30"
                  >
                    <ChevronDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onAddKeyframe(`effect.${fx.id}.intensity`, fx.intensity)
                    }
                    title={`Keyframe ${fx.name} Intensity`}
                    className="p-0.5 text-callisto-muted hover:text-amber-400"
                  >
                    <Diamond className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveEffect(fx.id)}
                    className="text-callisto-muted hover:text-rose-400"
                    aria-label={`Remove ${fx.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-[10px]">
                  <span className="text-callisto-muted">Effect Intensity</span>
                  <span className="font-mono text-callisto-accent">
                    {fx.intensity}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label={`${fx.name} Intensity`}
                  min={0}
                  max={100}
                  value={fx.intensity}
                  onChange={(e) =>
                    onUpdateEffectIntensity(fx.id, parseFloat(e.target.value))
                  }
                  className="w-full accent-callisto-accent"
                />
              </label>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
