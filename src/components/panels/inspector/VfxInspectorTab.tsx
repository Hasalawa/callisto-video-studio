import React from 'react';
import { Trash2, Gauge, Layers, Crosshair, Diamond } from 'lucide-react';
import {
  BlendMode,
  ChromaKeyConfig,
  Clip,
  EvaluatedClipState,
  MaskShape,
  MaskShapeKind,
} from '../../../types/callisto';

interface VfxInspectorTabProps {
  selectedClip: Clip;
  evaluatedNow: EvaluatedClipState | null;
  playheadFrame: number;
  onSetBlendMode: (mode: BlendMode) => void;
  onApplyPipPreset: (
    preset: 'TopLeft' | 'TopRight' | 'BottomLeft' | 'BottomRight' | 'SideBySide'
  ) => void;
  onAddMask: (kind: MaskShapeKind) => void;
  onUpdateMask: (maskId: string, updater: (m: MaskShape) => MaskShape) => void;
  onRemoveMask: (maskId: string) => void;
  onSetChromaKey: (config: ChromaKeyConfig | null) => void;
  onAddSpeedRampPoint: (frameOffset: number, speedMultiplier: number) => void;
  onRemoveSpeedRampPoint: (pointId: string) => void;
  onRunMotionTracker: (trackerName?: string) => void;
  onApplyMotionTrackToTransform: (trackerId: string) => void;
  onAddKeyframe: (property: string, value: number) => void;
}

export const VfxInspectorTab: React.FC<VfxInspectorTabProps> = ({
  selectedClip,
  evaluatedNow,
  playheadFrame,
  onSetBlendMode,
  onApplyPipPreset,
  onAddMask,
  onUpdateMask,
  onRemoveMask,
  onSetChromaKey,
  onAddSpeedRampPoint,
  onRemoveSpeedRampPoint,
  onRunMotionTracker,
  onApplyMotionTrackToTransform,
  onAddKeyframe,
}) => {
  return (
    <div className="space-y-4">
      {/* 0. Advanced Compositing: Blend Mode & Picture-in-Picture (PiP) Presets */}
      <div className="space-y-2 p-2.5 rounded bg-callisto-surface border border-callisto-border">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px] flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-callisto-accent" />
            Layer Blend Mode & PiP
          </span>
          <select
            aria-label="Clip Blend Mode"
            value={selectedClip.blend_mode ?? 'Normal'}
            onChange={(e) => onSetBlendMode(e.target.value as BlendMode)}
            className="bg-callisto-bg border border-callisto-border rounded px-2 py-0.5 text-[11px] text-callisto-text"
          >
            {(
              [
                'Normal',
                'Multiply',
                'Screen',
                'Overlay',
                'Add',
                'Darken',
                'Lighten',
              ] as const
            ).map((mode) => (
              <option key={mode} value={mode}>
                {mode}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-5 gap-1 pt-1">
          {(
            [
              ['TopLeft', 'PiP TL'],
              ['TopRight', 'PiP TR'],
              ['BottomLeft', 'PiP BL'],
              ['BottomRight', 'PiP BR'],
              ['SideBySide', '50/50'],
            ] as const
          ).map(([preset, label]) => (
            <button
              key={preset}
              type="button"
              onClick={() => onApplyPipPreset(preset)}
              className="py-1 rounded bg-callisto-elevated hover:bg-callisto-accent text-[10px] text-callisto-muted hover:text-white transition-colors"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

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
                onClick={() => onAddMask(kind)}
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
                      onUpdateMask(mask.id, (m) => ({
                        ...m,
                        enabled: e.target.checked,
                      }))
                    }
                    className="accent-callisto-accent"
                  />
                  <span className="font-medium text-white">{mask.name}</span>
                </label>
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    title="Keyframe Mask Center & Feather at Playhead"
                    onClick={() => {
                      onAddKeyframe(`mask.${mask.id}.center_x`, mask.center_x);
                      onAddKeyframe(`mask.${mask.id}.feather_px`, mask.feather_px);
                    }}
                    className="text-amber-400 hover:text-amber-300"
                  >
                    <Diamond className="w-3 h-3" />
                  </button>
                  <label className="flex items-center space-x-1 text-[10px] text-amber-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mask.inverted}
                      onChange={(e) =>
                        onUpdateMask(mask.id, (m) => ({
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
                    onClick={() => onRemoveMask(mask.id)}
                    className="text-callisto-muted hover:text-rose-400"
                    aria-label={`Remove ${mask.name}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <label className="space-y-0.5">
                  <span className="text-callisto-muted">
                    Feather ({mask.feather_px}px)
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    value={mask.feather_px}
                    onChange={(e) =>
                      onUpdateMask(mask.id, (m) => ({
                        ...m,
                        feather_px: parseFloat(e.target.value),
                      }))
                    }
                    className="w-full accent-callisto-accent"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-callisto-muted">
                    Size ({mask.width_pct}%)
                  </span>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={mask.width_pct}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      onUpdateMask(mask.id, (m) => ({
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
              onSetChromaKey(
                e.target.checked
                  ? {
                      enabled: true,
                      key_color_hex:
                        selectedClip.chroma_key?.key_color_hex ?? '#00FF00',
                      similarity: selectedClip.chroma_key?.similarity ?? 40,
                      smoothness: selectedClip.chroma_key?.smoothness ?? 15,
                      spill_suppression:
                        selectedClip.chroma_key?.spill_suppression ?? 45,
                      edge_feather_px:
                        selectedClip.chroma_key?.edge_feather_px ?? 2,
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
                  onSetChromaKey({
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
                  <span className="font-mono">
                    {selectedClip.chroma_key![field]}%
                  </span>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  value={selectedClip.chroma_key![field]}
                  onChange={(e) =>
                    onSetChromaKey({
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

      {/* 3. Modular Motion Tracking Subsystem */}
      <div className="space-y-2.5 p-2.5 rounded bg-callisto-surface border border-callisto-border">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-violet-400 uppercase tracking-wider text-[10px] flex items-center gap-1">
            <Crosshair className="w-3.5 h-3.5" />
            Motion Tracking ({(selectedClip.motion_trackers ?? []).length})
          </span>
          <button
            type="button"
            onClick={() => onRunMotionTracker('Subject Point Track')}
            className="px-2 py-0.5 rounded bg-violet-600/30 hover:bg-violet-600 text-violet-200 hover:text-white text-[10px]"
          >
            + Track Point
          </button>
        </div>

        {(selectedClip.motion_trackers ?? []).length === 0 ? (
          <p className="text-[11px] text-callisto-muted">
            Solve a planar point trajectory and bind it to Transform X/Y or Mask paths.
          </p>
        ) : (
          (selectedClip.motion_trackers ?? []).map((tracker) => (
            <div
              key={tracker.id}
              className="p-2 rounded bg-callisto-bg border border-callisto-border flex items-center justify-between text-[10px]"
            >
              <div>
                <p className="font-semibold text-white">{tracker.name}</p>
                <p className="font-mono text-callisto-muted">
                  {tracker.samples.length} samples · Kind: {tracker.target_kind}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onApplyMotionTrackToTransform(tracker.id)}
                className="px-2 py-1 rounded bg-callisto-elevated hover:bg-violet-600 text-violet-300 hover:text-white"
              >
                Apply to Transform
              </button>
            </div>
          ))
        )}
      </div>

      {/* 4. Variable Speed Ramping Curve */}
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
                  onAddSpeedRampPoint(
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
              <span className="text-cyan-300">
                {pt.speed_multiplier.toFixed(2)}x
              </span>
              <button
                type="button"
                onClick={() => onRemoveSpeedRampPoint(pt.id)}
                className="text-callisto-muted hover:text-rose-400"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
