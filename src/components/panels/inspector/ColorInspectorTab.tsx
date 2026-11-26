import React from 'react';
import { Diamond } from 'lucide-react';
import { Clip } from '../../../types/callisto';

const LUT_PRESETS = [
  { id: '', label: 'None (Rec.709 Linear)' },
  { id: 'Teal_And_Orange_Cinema.cube', label: 'Teal & Orange Cinema (.cube)' },
  { id: 'Kodak_2383_Film_Print.cube', label: 'Kodak 2383 Print (.cube)' },
  { id: 'Bleach_Bypass_Noir.cube', label: 'Bleach Bypass Noir (.cube)' },
  { id: 'Cyberpunk_Neon.cube', label: 'Cyberpunk Neon (.cube)' },
];

interface ColorInspectorTabProps {
  selectedClip: Clip;
  onAddKeyframe: (property: string, value: number) => void;
  onUpdateClip: (updater: (clip: Clip) => Clip) => void;
}

export const ColorInspectorTab: React.FC<ColorInspectorTabProps> = ({
  selectedClip,
  onAddKeyframe,
  onUpdateClip,
}) => {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
          Color Correction & Tone
        </span>
        <button
          type="button"
          onClick={() =>
            onUpdateClip((c) => ({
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
            onUpdateClip((c) => ({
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
                  onAddKeyframe(`color.${field}`, selectedClip.color[field])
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
              onUpdateClip((c) => ({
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

      {/* 3-Way Color Wheels (Lift / Gamma / Gain) */}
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
                        onUpdateClip((c) => ({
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
  );
};
