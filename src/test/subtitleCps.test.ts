import { describe, it, expect } from 'vitest';
import {
  SUBTITLE_READABILITY_CPS_THRESHOLD,
  calculateSubtitleCps,
  getSubtitleReadabilityReport,
} from '../services/aiSubtitleAndVfxService';
import { buildInitialProjectDocument, createDefaultClip } from '../services/ipc';

describe('calculateSubtitleCps', () => {
  it('computes characters per second from text length and duration', () => {
    expect(calculateSubtitleCps('Hello world', 1)).toBeCloseTo(11);
    expect(calculateSubtitleCps('Hello world', 2)).toBeCloseTo(5.5);
  });

  it('returns 0 for empty text', () => {
    expect(calculateSubtitleCps('', 2)).toBe(0);
  });

  it('returns 0 for a zero or negative duration instead of Infinity', () => {
    expect(calculateSubtitleCps('Some caption text', 0)).toBe(0);
    expect(calculateSubtitleCps('Some caption text', -1)).toBe(0);
  });

  it('uses the 20 CPS broadcast threshold', () => {
    expect(SUBTITLE_READABILITY_CPS_THRESHOLD).toBe(20);
  });
});

describe('getSubtitleReadabilityReport', () => {
  function buildProjectWithSubtitles() {
    const project = buildInitialProjectDocument({
      name: 'CPS Test Project',
      width: 1920,
      height: 1080,
      fps_num: 30,
      fps_den: 1,
      aspect_num: 16,
      aspect_den: 9,
    });
    const textTrack = project.sequences[0].tracks.find((t) => t.kind === 'Text');
    if (!textTrack) throw new Error('expected a Text track in the initial project');

    // 10 chars over 2 s -> 5 CPS (readable)
    const slow = createDefaultClip('Subtitle: slow', 0, 60, null, '0123456789', '#a855f7');
    if (slow.text_style) slow.text_style.template_kind = 'Subtitle';
    // 42 chars over 1 s -> 42 CPS (too fast)
    const fast = createDefaultClip(
      'Subtitle: fast',
      60,
      30,
      null,
      '012345678901234567890123456789012345678901',
      '#a855f7'
    );
    if (fast.text_style) fast.text_style.template_kind = 'Subtitle';
    // exactly 20 chars over 1 s -> 20 CPS, at the threshold, not over it
    const boundary = createDefaultClip(
      'Subtitle: boundary',
      90,
      30,
      null,
      '01234567890123456789',
      '#a855f7'
    );
    if (boundary.text_style) boundary.text_style.template_kind = 'Subtitle';

    textTrack.clips.push(slow, fast, boundary);
    return { project, slow, fast, boundary };
  }

  it('reports one entry per subtitle cue, sorted by start frame', () => {
    const { project, slow, fast, boundary } = buildProjectWithSubtitles();
    const report = getSubtitleReadabilityReport(project);
    expect(report.map((r) => r.clip_id)).toEqual([slow.id, fast.id, boundary.id]);
    expect(report[0].cps).toBeCloseTo(5);
    expect(report[1].cps).toBeCloseTo(42);
    expect(report[2].cps).toBeCloseTo(20);
  });

  it('flags only cues above 20 CPS', () => {
    const { project } = buildProjectWithSubtitles();
    const report = getSubtitleReadabilityReport(project);
    expect(report[0].exceeds_threshold).toBe(false);
    expect(report[1].exceeds_threshold).toBe(true);
    // exactly at the threshold is readable, not a warning
    expect(report[2].exceeds_threshold).toBe(false);
  });

  it('ignores non-subtitle clips on the Text track', () => {
    const { project } = buildProjectWithSubtitles();
    const report = getSubtitleReadabilityReport(project);
    // the initial "Opening Title Overlay" title clip is not a subtitle cue
    expect(report).toHaveLength(3);
  });
});
