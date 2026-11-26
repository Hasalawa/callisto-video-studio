import React, { useState } from 'react';
import { Diamond, Trash2, Link2, Unlink2 } from 'lucide-react';
import { Clip, EvaluatedClipState } from '../../../types/callisto';

const SPEED_PRESET_OPTIONS = [0.25, 0.5, 1.0, 1.5, 2.0, 4.0];

interface TransformInspectorTabProps {
  selectedClip: Clip;
  evaluatedNow: EvaluatedClipState | null;
  playheadFrame: number;
  keyframeInterp: 'Bezier' | 'Linear' | 'EaseIn' | 'EaseOut' | 'Hold';
  onSetKeyframeInterp: (
    interp: 'Bezier' | 'Linear' | 'EaseIn' | 'EaseOut' | 'Hold'
  ) => void;
  onAddKeyframe: (property: string, value: number) => void;
  onRemoveKeyframe: (keyframeId: string) => void;
  onUpdateClip: (updater: (clip: Clip) => Clip) => void;
}

export const TransformInspectorTab: React.FC<TransformInspectorTabProps> = ({
  selectedClip,
  evaluatedNow,
  playheadFrame,
  keyframeInterp,
  onSetKeyframeInterp,
  onAddKeyframe,
  onRemoveKeyframe,
  onUpdateClip,
}) => {
  const [uniformScale, setUniformScale] = useState(true);

  return (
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
                onSetKeyframeInterp(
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
                onAddKeyframe('transform.scale_x', selectedClip.transform.scale_x)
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
                  onAddKeyframe(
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
                onUpdateClip((c) => ({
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
                  onAddKeyframe(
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
                onUpdateClip((c) => ({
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

        {/* Scale X/Y with Uniform Scaling Lock & Aspect Ratio Presets */}
        <div className="space-y-1.5">
          <div className="flex justify-between items-center">
            <div className="flex items-center space-x-1.5">
              <span className="text-callisto-muted">Scale (%)</span>
              <button
                type="button"
                onClick={() => setUniformScale((u) => !u)}
                title={
                  uniformScale
                    ? 'Uniform Scaling Locked (click for independent X/Y)'
                    : 'Independent Scale X/Y (click to lock uniform)'
                }
                className={`px-1 py-0.2 rounded text-[9px] flex items-center gap-0.5 ${
                  uniformScale
                    ? 'bg-callisto-accent/20 text-callisto-accent'
                    : 'bg-callisto-bg text-callisto-muted'
                }`}
              >
                {uniformScale ? (
                  <Link2 className="w-2.5 h-2.5" />
                ) : (
                  <Unlink2 className="w-2.5 h-2.5" />
                )}
                <span>{uniformScale ? 'Uniform' : 'X/Y'}</span>
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-mono">
                {evaluatedNow
                  ? `${Math.round(evaluatedNow.transform.scale_x)}%`
                  : `${selectedClip.transform.scale_x}%`}
              </span>
              <button
                type="button"
                onClick={() =>
                  onAddKeyframe('transform.scale_x', selectedClip.transform.scale_x)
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
              onUpdateClip((c) => ({
                ...c,
                transform: {
                  ...c.transform,
                  scale_x: val,
                  scale_y: uniformScale ? val : c.transform.scale_y,
                },
              }));
            }}
            className="w-full accent-callisto-accent"
          />

          {!uniformScale && (
            <label className="block space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-callisto-muted">Scale Y (%)</span>
                <span className="font-mono">{selectedClip.transform.scale_y}%</span>
              </div>
              <input
                type="range"
                aria-label="Scale Y Percentage"
                min={10}
                max={300}
                value={selectedClip.transform.scale_y}
                onChange={(e) =>
                  onUpdateClip((c) => ({
                    ...c,
                    transform: {
                      ...c.transform,
                      scale_y: parseFloat(e.target.value),
                    },
                  }))
                }
                className="w-full accent-callisto-accent"
              />
            </label>
          )}
        </div>

        {/* Rotation */}
        <label className="block space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-callisto-muted">Rotation (deg)</span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono">{selectedClip.transform.rotation_deg}°</span>
              <button
                type="button"
                onClick={() =>
                  onAddKeyframe(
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
              onUpdateClip((c) => ({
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

        {/* Opacity */}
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
                  onAddKeyframe('transform.opacity', selectedClip.transform.opacity)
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
              onUpdateClip((c) => ({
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
        <div className="flex items-center justify-between">
          <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
            Edge Crop (%)
          </span>
          <button
            type="button"
            onClick={() =>
              onUpdateClip((c) => ({
                ...c,
                crop: { top: 0, bottom: 0, left: 0, right: 0 },
              }))
            }
            className="text-[10px] text-callisto-muted hover:text-white"
          >
            Reset Crop
          </button>
        </div>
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
                  onUpdateClip((c) => ({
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

      {/* Speed, Speed Presets, Reverse & Freeze Frame */}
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
              onUpdateClip((c) => ({
                ...c,
                speed: parseFloat(e.target.value),
              }))
            }
            className="w-full accent-callisto-accent"
          />
        </label>

        {/* Speed Presets Bar */}
        <div className="flex items-center justify-between gap-1">
          {SPEED_PRESET_OPTIONS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() =>
                onUpdateClip((c) => ({
                  ...c,
                  speed: preset,
                }))
              }
              className={`flex-1 py-0.5 rounded font-mono text-[10px] border transition-colors ${
                Math.abs(selectedClip.speed - preset) < 0.01
                  ? 'bg-callisto-accent border-callisto-accent text-white'
                  : 'bg-callisto-bg border-callisto-border text-callisto-muted hover:text-white'
              }`}
            >
              {preset}x
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center space-x-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={selectedClip.reverse}
              onChange={(e) =>
                onUpdateClip((c) => ({ ...c, reverse: e.target.checked }))
              }
              className="accent-callisto-accent"
            />
            <span>Reverse Playback</span>
          </label>

          <button
            type="button"
            onClick={() =>
              onUpdateClip((c) => ({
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
                  onClick={() => onRemoveKeyframe(kf.id)}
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
  );
};
