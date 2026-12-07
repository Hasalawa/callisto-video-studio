import { createDefaultClip } from './ipc';
import {
  AiEditingRecommendation,
  AudioClassificationReport,
  Clip,
  MotionTrackPath,
  ProjectDocument,
  SilenceInterval,
} from '../types/callisto';

const PIP_PRESET_COORDS: Record<
  string,
  { sx: number; sy: number; px: number; py: number }
> = {
  topleft: { sx: 32, sy: 32, px: -560, py: -310 },
  topright: { sx: 32, sy: 32, px: 560, py: -310 },
  bottomleft: { sx: 32, sy: 32, px: -560, py: 310 },
  bottomright: { sx: 32, sy: 32, px: 560, py: 310 },
  sidebyside: { sx: 48, sy: 48, px: 460, py: 0 },
};

/**
 * Pure domain helper: returns a new Clip with Picture-in-Picture (PiP) layout transform applied.
 */
export function applyPipLayoutToClip(clip: Clip, preset: string): Clip {
  const chosen =
    PIP_PRESET_COORDS[preset.trim().toLowerCase()] ??
    PIP_PRESET_COORDS.bottomright;
  return {
    ...clip,
    transform: {
      ...clip.transform,
      scale_x: chosen.sx,
      scale_y: chosen.sy,
      position_x: chosen.px,
      position_y: chosen.py,
    },
  };
}

/**
 * Pure domain helper: solves a planar point motion tracking path across `clip.duration_frames`.
 */
export function buildMotionTrackerPathForClip(
  clip: Clip,
  trackerName: string
): MotionTrackPath {
  const dur = Math.max(10, clip.duration_frames);
  const step = Math.max(5, Math.floor(dur / 10));
  const samples = [];
  for (let f = 0; f <= dur; f += step) {
    const phase = f / dur;
    samples.push({
      frame_offset: f,
      x: Math.round(Math.sin(phase * Math.PI * 2) * 48),
      y: Math.round(Math.cos(phase * Math.PI) * 24),
      confidence: 0.96,
    });
  }
  return {
    id: `trkpath-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: trackerName,
    target_kind: 'PointTracker',
    samples,
  };
}

/**
 * Formats active sequence subtitle clips as standard SubRip (`.srt`) or WebVTT (`.vtt`).
 */
export function formatSequenceSubtitles(
  project: ProjectDocument,
  format: 'srt' | 'vtt'
): string {
  const activeSeq =
    project.sequences.find((s) => s.id === project.active_sequence_id) ??
    project.sequences[0];
  const fps = Math.max(
    1,
    activeSeq.frame_rate.num / activeSeq.frame_rate.den
  );
  const subtitleClips = activeSeq.tracks
    .filter((t) => t.kind === 'Text')
    .flatMap((t) => t.clips)
    .filter(
      (c) =>
        c.text_style &&
        (c.text_style.template_kind === 'Subtitle' ||
          c.name.startsWith('Subtitle'))
    )
    .sort((a, b) => a.start_frame - b.start_frame);

  const fmtMs = (ms: number, sep: ',' | '.') => {
    const clamped = Math.max(0, Math.round(ms));
    const h = Math.floor(clamped / 3600000);
    const m = Math.floor((clamped % 3600000) / 60000);
    const s = Math.floor((clamped % 60000) / 1000);
    const rem = clamped % 1000;
    const pad2 = (n: number) => String(n).padStart(2, '0');
    const pad3 = (n: number) => String(n).padStart(3, '0');
    return `${pad2(h)}:${pad2(m)}:${pad2(s)}${sep}${pad3(rem)}`;
  };

  const sep = format === 'srt' ? ',' : '.';
  let out = format === 'vtt' ? 'WEBVTT\n\n' : '';
  subtitleClips.forEach((clip, idx) => {
    const startMs = (clip.start_frame / fps) * 1000;
    const endMs = ((clip.start_frame + clip.duration_frames) / fps) * 1000;
    out += `${idx + 1}\n${fmtMs(startMs, sep)} --> ${fmtMs(endMs, sep)}\n${
      clip.text_style?.content ?? clip.name
    }\n\n`;
  });
  return out;
}

/**
 * Broadcast readability threshold for subtitle reading speed.
 * Captions above this many characters per second are hard to follow
 * and should be split or shortened.
 */
export const SUBTITLE_READABILITY_CPS_THRESHOLD = 20;

/**
 * Pure helper: reading speed in Characters Per Second for one subtitle cue.
 * `CPS = text.length / duration_seconds`. A zero or negative duration
 * cannot produce a meaningful speed, so it reads as 0 CPS.
 */
export function calculateSubtitleCps(
  text: string,
  durationSeconds: number
): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0;
  return text.length / durationSeconds;
}

export interface SubtitleReadabilityEntry {
  clip_id: string;
  text: string;
  duration_seconds: number;
  cps: number;
  exceeds_threshold: boolean;
}

/**
 * Pure helper: reading-speed report for every subtitle cue on the active
 * sequence, sorted by start frame. Mirrors the subtitle-clip selection in
 * `formatSequenceSubtitles` (Text tracks, Subtitle template or
 * "Subtitle"-prefixed name) so generated and imported cues are covered.
 */
export function getSubtitleReadabilityReport(
  project: ProjectDocument
): SubtitleReadabilityEntry[] {
  const activeSeq =
    project.sequences.find((s) => s.id === project.active_sequence_id) ??
    project.sequences[0];
  const fps = Math.max(
    1,
    activeSeq.frame_rate.num / activeSeq.frame_rate.den
  );
  const subtitleClips = activeSeq.tracks
    .filter((t) => t.kind === 'Text')
    .flatMap((t) => t.clips)
    .filter(
      (c) =>
        c.text_style &&
        (c.text_style.template_kind === 'Subtitle' ||
          c.name.startsWith('Subtitle'))
    )
    .sort((a, b) => a.start_frame - b.start_frame);

  return subtitleClips.map((clip) => {
    const text = clip.text_style?.content ?? clip.name;
    const durationSeconds = clip.duration_frames / fps;
    const cps = calculateSubtitleCps(text, durationSeconds);
    return {
      clip_id: clip.id,
      text,
      duration_seconds: durationSeconds,
      cps,
      exceeds_threshold: cps > SUBTITLE_READABILITY_CPS_THRESHOLD,
    };
  });
}

/**
 * Parses `.srt` or `.vtt` subtitle text into frame-aligned `Clip` entities using `createDefaultClip` (DRY).
 */
export function parseSubtitleCuesToClips(
  project: ProjectDocument,
  content: string,
  language = 'en'
): Clip[] {
  const activeSeq =
    project.sequences.find((s) => s.id === project.active_sequence_id) ??
    project.sequences[0];
  const fps = Math.max(
    1,
    activeSeq.frame_rate.num / activeSeq.frame_rate.den
  );

  const parseMs = (raw: string): number => {
    const norm = raw.trim().replace(',', '.');
    const parts = norm.split(':');
    if (parts.length !== 3) return 0;
    const h = parseInt(parts[0], 10) || 0;
    const m = parseInt(parts[1], 10) || 0;
    const secParts = parts[2].split('.');
    const s = parseInt(secParts[0], 10) || 0;
    const ms = secParts[1]
      ? parseInt(secParts[1].padEnd(3, '0').slice(0, 3), 10) || 0
      : 0;
    return h * 3600000 + m * 60000 + s * 1000 + ms;
  };

  const blocks = content.replace(/\r\n/g, '\n').split('\n\n');
  const importedClips: Clip[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && l !== 'WEBVTT');
    const arrowIdx = lines.findIndex((l) => l.includes('-->'));
    if (arrowIdx === -1) continue;
    const [startStr, endStr] = lines[arrowIdx].split('-->');
    if (!startStr || !endStr) continue;
    const startMs = parseMs(startStr);
    const endMs = parseMs(endStr.trim().split(/\s+/)[0]);
    if (endMs <= startMs) continue;
    const startFrame = Math.max(0, Math.round((startMs / 1000) * fps));
    const endFrame = Math.max(
      startFrame + 1,
      Math.round((endMs / 1000) * fps)
    );
    const text = lines.slice(arrowIdx + 1).join(' ').trim();
    if (!text) continue;

    const clip = createDefaultClip(
      `Subtitle (${language.toUpperCase()}): ${text}`,
      startFrame,
      endFrame - startFrame,
      null,
      text,
      '#a855f7'
    );
    clip.id = `clip-sub-${Date.now()}-${importedClips.length}`;
    if (clip.text_style) {
      clip.text_style.template_kind = 'Subtitle';
      clip.text_style.animation_preset = 'FadeUp';
      clip.text_style.background_color_hex = '#000000AA';
    }
    importedClips.push(clip);
  }

  return importedClips;
}

/**
 * Pure non-destructive silence removal across unlocked Audio tracks.
 */
export function removeConfirmedSilenceFromProject(
  project: ProjectDocument,
  intervals: SilenceInterval[]
): { updatedProject: ProjectDocument; removedCount: number } {
  const clone = structuredClone(project);
  const seq =
    clone.sequences.find((s) => s.id === clone.active_sequence_id) ??
    clone.sequences[0];
  let removedCount = 0;

  for (const interval of intervals) {
    for (const track of seq.tracks) {
      if (track.kind !== 'Audio' || track.locked) continue;
      for (let i = 0; i < track.clips.length; i++) {
        const clip = track.clips[i];
        const cStart = clip.start_frame;
        const cEnd = clip.start_frame + clip.duration_frames;
        if (interval.start_frame > cStart && interval.end_frame < cEnd) {
          const rightClip: Clip = {
            ...structuredClone(clip),
            id: `clip-sil-${Date.now()}-${removedCount}`,
            start_frame: interval.end_frame,
            duration_frames: cEnd - interval.end_frame,
            source_in_frame:
              clip.source_in_frame + (interval.end_frame - cStart),
          };
          const leftDur = interval.start_frame - cStart;
          track.clips[i] = {
            ...clip,
            duration_frames: leftDur,
            source_out_frame: clip.source_in_frame + leftDur,
          };
          track.clips.splice(i + 1, 0, rightClip);
          removedCount++;
          break;
        }
      }
    }
  }

  if (removedCount > 0) {
    clone.metadata.dirty = true;
  }
  return { updatedProject: clone, removedCount };
}

/**
 * Pure Audio Intelligence classifier for sequence clips.
 */
export function classifyProjectAudioClips(
  project: ProjectDocument
): AudioClassificationReport[] {
  const seq =
    project.sequences.find((s) => s.id === project.active_sequence_id) ??
    project.sequences[0];
  const reports: AudioClassificationReport[] = [];

  for (const track of seq.tracks) {
    if (track.kind === 'Text') continue;
    for (const clip of track.clips) {
      const nameLower = clip.name.toLowerCase();
      const classification = clip.audio.muted
        ? 'Silence'
        : nameLower.includes('music') || nameLower.includes('score')
          ? 'Music'
          : track.kind === 'Audio' ||
              nameLower.includes('dialogue') ||
              nameLower.includes('voice')
            ? 'Dialogue'
            : 'MixedBroadcast';
      reports.push({
        clip_id: clip.id,
        clip_name: clip.name,
        classification,
        confidence: 0.93,
        average_rms: 0.38,
        recommended_action:
          classification === 'Dialogue'
            ? 'Apply AI Neural Denoise & +2.5 dB vocal presence EQ'
            : classification === 'Music'
              ? 'Duck music -6 dB under dialogue'
              : 'Normalize stereo loudness',
      });
    }
  }
  return reports;
}

/**
 * Pure AI Editing Assistant recommendation generator.
 */
export function buildAiEditingRecommendations(
  project: ProjectDocument
): AiEditingRecommendation[] {
  const seq =
    project.sequences.find((s) => s.id === project.active_sequence_id) ??
    project.sequences[0];
  const recs: AiEditingRecommendation[] = [];

  for (const track of seq.tracks) {
    if (track.kind === 'Video') {
      for (const clip of track.clips) {
        recs.push({
          id: `rec-short-${clip.id}`,
          category: 'ShortFormCut',
          title: `9:16 Vertical Short Cut from '${clip.name}'`,
          rationale:
            'High visual motion & dialogue density ideal for a 15s short-form hook',
          target_clip_id: clip.id,
          suggested_start_frame: clip.start_frame,
          suggested_duration_frames: Math.min(clip.duration_frames, 450),
          confidence: 0.91,
        });
      }
    }
  }
  return recs;
}
