import React from 'react';
import { Diamond, Activity } from 'lucide-react';
import {
  Clip,
  Sequence,
  computeMasterStereoMeter,
} from '../../../types/callisto';

interface AudioInspectorTabProps {
  selectedClip: Clip;
  activeSequence: Sequence;
  playheadFrame: number;
  onAddKeyframe: (property: string, value: number) => void;
  onUpdateClip: (updater: (clip: Clip) => Clip) => void;
}

export const AudioInspectorTab: React.FC<AudioInspectorTabProps> = ({
  selectedClip,
  activeSequence,
  playheadFrame,
  onAddKeyframe,
  onUpdateClip,
}) => {
  const meter = computeMasterStereoMeter(activeSequence, playheadFrame);
  const leftPct = Math.min(100, Math.max(4, Math.round(meter.left_linear * 75)));
  const rightPct = Math.min(100, Math.max(4, Math.round(meter.right_linear * 75)));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
          Audio Gain, Pan & Fades
        </span>
        <button
          type="button"
          onClick={() =>
            onUpdateClip((c) => ({
              ...c,
              audio: {
                volume_db: 0,
                gain_db: 0,
                pan: 0,
                fade_in_frames: 0,
                fade_out_frames: 0,
                muted: false,
                noise_reduction: false,
                eq_low_db: 0,
                eq_mid_db: 0,
                eq_high_db: 0,
              },
            }))
          }
          className="text-[10px] text-callisto-muted hover:text-white"
        >
          Reset Audio
        </button>
      </div>

      {/* Real-Time Stereo Peak Level Meters */}
      <div
        data-testid="audio-stereo-meter"
        className="p-2 rounded bg-callisto-surface border border-callisto-border space-y-1.5"
      >
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-emerald-400 font-semibold flex items-center gap-1">
            <Activity className="w-3 h-3" />
            Stereo Bus Meter (L / R)
          </span>
          <span
            className={`font-mono ${
              meter.clipping ? 'text-rose-400 font-bold' : 'text-callisto-muted'
            }`}
          >
            L: {meter.left_db} dB · R: {meter.right_db} dB
          </span>
        </div>
        <div className="space-y-1">
          <div className="h-2 bg-callisto-bg rounded overflow-hidden border border-callisto-border">
            <div
              style={{ width: `${leftPct}%` }}
              className="h-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-amber-400 transition-all"
            />
          </div>
          <div className="h-2 bg-callisto-bg rounded overflow-hidden border border-callisto-border">
            <div
              style={{ width: `${rightPct}%` }}
              className="h-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-amber-400 transition-all"
            />
          </div>
        </div>
      </div>

      <label className="block space-y-1">
        <div className="flex justify-between items-center">
          <span className="text-callisto-muted">Volume Level (dB)</span>
          <div className="flex items-center gap-1.5">
            <span className="font-mono">{selectedClip.audio.volume_db} dB</span>
            <button
              type="button"
              onClick={() =>
                onAddKeyframe('audio.volume_db', selectedClip.audio.volume_db)
              }
              title="Keyframe Audio Volume"
              className="text-callisto-muted hover:text-amber-400"
            >
              <Diamond className="w-2.5 h-2.5" />
            </button>
          </div>
        </div>
        <input
          type="range"
          aria-label="Audio Volume Level"
          min={-48}
          max={12}
          step={0.5}
          value={selectedClip.audio.volume_db}
          onChange={(e) =>
            onUpdateClip((c) => ({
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
            onUpdateClip((c) => ({
              ...c,
              audio: { ...c.audio, gain_db: parseFloat(e.target.value) },
            }))
          }
          className="w-full accent-emerald-400"
        />
      </label>

      <label className="block space-y-1">
        <div className="flex justify-between items-center">
          <span className="text-callisto-muted">Stereo Pan (L/R)</span>
          <div className="flex items-center gap-1.5">
            <span className="font-mono">{selectedClip.audio.pan}</span>
            <button
              type="button"
              onClick={() => onAddKeyframe('audio.pan', selectedClip.audio.pan)}
              title="Keyframe Stereo Pan"
              className="text-callisto-muted hover:text-amber-400"
            >
              <Diamond className="w-2.5 h-2.5" />
            </button>
          </div>
        </div>
        <input
          type="range"
          min={-100}
          max={100}
          value={selectedClip.audio.pan}
          onChange={(e) =>
            onUpdateClip((c) => ({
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
              onUpdateClip((c) => ({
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
              onUpdateClip((c) => ({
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
                onUpdateClip((c) => ({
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
              onUpdateClip((c) => ({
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
  );
};
