import React from 'react';
import { Clip, MotionGraphicShape } from '../../../types/callisto';

const FONT_FAMILIES = [
  'Inter',
  'Roboto',
  'Montserrat',
  'Playfair Display',
  'JetBrains Mono',
];

interface TextInspectorTabProps {
  selectedClip: Clip;
  onUpdateClip: (updater: (clip: Clip) => Clip) => void;
  onSetMotionShape: (shape: MotionGraphicShape | null) => void;
}

export const TextInspectorTab: React.FC<TextInspectorTabProps> = ({
  selectedClip,
  onUpdateClip,
  onSetMotionShape,
}) => {
  return (
    <div className="space-y-3">
      <span className="font-semibold text-callisto-text uppercase tracking-wider text-[10px]">
        Title, Subtitles & Motion Graphics
      </span>
      {!selectedClip.text_style ? (
        <button
          type="button"
          onClick={() =>
            onUpdateClip((c) => ({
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
                onUpdateClip((c) => ({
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
                  onUpdateClip((c) => ({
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
                  onUpdateClip((c) => ({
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

          {/* Font Family, Weight & Alignment */}
          <div className="grid grid-cols-3 gap-1.5">
            <label className="space-y-1">
              <span className="text-callisto-muted text-[10px]">Font Family</span>
              <select
                aria-label="Font Family"
                value={selectedClip.text_style.font_family}
                onChange={(e) =>
                  onUpdateClip((c) => ({
                    ...c,
                    text_style: c.text_style
                      ? { ...c.text_style, font_family: e.target.value }
                      : null,
                  }))
                }
                className="w-full bg-callisto-bg border border-callisto-border rounded px-1.5 py-1 text-white text-[10px]"
              >
                {FONT_FAMILIES.map((ff) => (
                  <option key={ff} value={ff}>
                    {ff}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-callisto-muted text-[10px]">Font Weight</span>
              <select
                aria-label="Font Weight"
                value={selectedClip.text_style.font_weight}
                onChange={(e) =>
                  onUpdateClip((c) => ({
                    ...c,
                    text_style: c.text_style
                      ? {
                          ...c.text_style,
                          font_weight: parseInt(e.target.value, 10),
                        }
                      : null,
                  }))
                }
                className="w-full bg-callisto-bg border border-callisto-border rounded px-1.5 py-1 text-white text-[10px]"
              >
                <option value={400}>Regular (400)</option>
                <option value={600}>SemiBold (600)</option>
                <option value={700}>Bold (700)</option>
                <option value={800}>ExtraBold (800)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-callisto-muted text-[10px]">Alignment</span>
              <select
                aria-label="Text Alignment"
                value={selectedClip.text_style.alignment}
                onChange={(e) =>
                  onUpdateClip((c) => ({
                    ...c,
                    text_style: c.text_style
                      ? { ...c.text_style, alignment: e.target.value }
                      : null,
                  }))
                }
                className="w-full bg-callisto-bg border border-callisto-border rounded px-1.5 py-1 text-white text-[10px]"
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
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
                onUpdateClip((c) => ({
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
                  onUpdateClip((c) => ({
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
                  onUpdateClip((c) => ({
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

      {/* Motion Graphics Vector Shape Overlay */}
      <div className="pt-3 border-t border-callisto-border space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-violet-300 uppercase tracking-wider text-[10px]">
            Motion Graphic Shape Overlay
          </span>
          <button
            type="button"
            onClick={() =>
              onSetMotionShape(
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
                  onSetMotionShape({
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
                  onSetMotionShape({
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
  );
};
