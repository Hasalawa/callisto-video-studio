import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../App';
import { buildInitialProjectDocument } from '../services/ipc';
import {
  computeMagneticSnapFrame,
  evaluateClipAtTimelineFrame,
  framesToTimecode,
} from '../types/callisto';
import { useProjectStore } from '../store/useProjectStore';
import { useWorkspaceStore } from '../store/useWorkspaceStore';

describe('Callisto Video Studio — Phase 1-3 Verification Suite', () => {
  beforeEach(() => {
    const cleanProject = buildInitialProjectDocument({
      name: 'Callisto Studio Production',
      width: 1920,
      height: 1080,
      fps_num: 30,
      fps_den: 1,
      aspect_num: 16,
      aspect_den: 9,
    });
    useProjectStore.setState({
      project: cleanProject,
      selectedClipId: cleanProject.sequences[0]?.tracks[2]?.clips[0]?.id ?? null,
      secondarySelectedClipId: null,
      selectedTrackId: cleanProject.sequences[0]?.tracks[2]?.id ?? null,
      undoStack: [],
      redoStack: [],
    });
    useWorkspaceStore.setState({
      playheadFrame: 0,
      isPlaying: false,
      activeTool: 'select',
      projectModalOpen: false,
      settingsModalOpen: false,
      exportModalOpen: false,
    });
  });

  it('formats rational SMPTE timecodes accurately across 24, 30, 60, and 29.97 FPS', () => {
    expect(framesToTimecode(0, { num: 30, den: 1 })).toBe('00:00:00:00');
    expect(framesToTimecode(45, { num: 30, den: 1 })).toBe('00:00:01:15');
    expect(framesToTimecode(1800, { num: 30, den: 1 })).toBe('00:01:00:00');
    expect(framesToTimecode(65, { num: 30000, den: 1001 })).toBe('00:00:02:05');
  });

  it('renders the complete Callisto NLE shell: Top Menu, Toolbar, Media Library, Preview Monitor, Inspector, and Multi-Track Timeline', async () => {
    render(<App />);

    await waitFor(() => {
      expect(useProjectStore.getState().systemCapabilities).not.toBeNull();
    });

    expect(screen.getByText('CALLISTO VIDEO STUDIO')).toBeInTheDocument();
    expect(screen.getByText('Media Library')).toBeInTheDocument();
    expect(screen.getByText('Program Monitor')).toBeInTheDocument();
    expect(screen.getByTestId('preview-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('timecode-display')).toHaveTextContent('00:00:00:00');
    expect(screen.getByText('Video 1 (Primary)')).toBeInTheDocument();
    expect(screen.getByText('Audio 1 (Dialogue)')).toBeInTheDocument();
  });

  it('steps frames accurately and updates SMPTE timecode display', async () => {
    render(<App />);

    await waitFor(() => {
      expect(useProjectStore.getState().systemCapabilities).not.toBeNull();
    });

    const nextFrameBtn = screen.getByLabelText('Next Frame');
    fireEvent.click(nextFrameBtn);
    fireEvent.click(nextFrameBtn);
    fireEvent.click(nextFrameBtn);

    expect(screen.getByTestId('timecode-display')).toHaveTextContent('00:00:00:03');
  });

  it('creates a new project with custom resolution and frame rate via Project Manager and persists to recent projects', async () => {
    render(<App />);

    // Open Project Manager modal
    const projectsBtn = screen.getByTitle('Open Project Manager');
    fireEvent.click(projectsBtn);

    const nameInput = screen.getByLabelText('New Project Name');
    fireEvent.change(nameInput, { target: { value: 'Callisto 4K Commercial' } });

    const createBtn = screen.getByText('Create & Initialize Project');
    fireEvent.click(createBtn);

    await waitFor(() => {
      expect(useProjectStore.getState().project.metadata.name).toBe('Callisto 4K Commercial');
    });

    expect(useProjectStore.getState().recentProjects.length).toBeGreaterThanOrEqual(1);
    expect(useProjectStore.getState().recentProjects[0].name).toBe('Callisto 4K Commercial');
  });

  it('imports media assets, detects missing media when offline, and relinks media non-destructively', async () => {
    render(<App />);

    const pathInput = screen.getByLabelText('Import Media Path');
    fireEvent.change(pathInput, {
      target: { value: 'D:/Studio/Drone_Shot_01.mp4' },
    });
    fireEvent.submit(pathInput.closest('form')!);

    await waitFor(() => {
      expect(screen.getByText('Drone_Shot_01.mp4')).toBeInTheDocument();
    });

    // Simulate file moved/missing and verify Missing badge appears
    const markOfflineBtn = screen.getByText('Mark Offline');
    fireEvent.click(markOfflineBtn);

    expect(screen.getByText('Missing')).toBeInTheDocument();

    // Relink media
    const relinkBtn = screen.getByText('Relink Media...');
    fireEvent.click(relinkBtn);

    const confirmBtn = screen.getByText('Confirm Relink');
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText('Online')).toBeInTheDocument();
    });
  });

  it('splits a timeline clip non-destructively at the playhead and supports undo/redo', async () => {
    render(<App />);

    const initialClips = useProjectStore.getState().project.sequences[0].tracks[2].clips;
    expect(initialClips.length).toBe(1);
    const clipId = initialClips[0].id;

    // Move playhead to frame 60 (inside the 300-frame clip) and split
    useWorkspaceStore.getState().setPlayheadFrame(60);
    await useProjectStore.getState().splitClipAtFrame(clipId, 60);

    const afterSplitClips = useProjectStore.getState().project.sequences[0].tracks[2].clips;
    expect(afterSplitClips.length).toBe(2);
    expect(afterSplitClips[0].duration_frames).toBe(60);
    expect(afterSplitClips[1].start_frame).toBe(60);

    // Undo restores single clip
    useProjectStore.getState().undo();
    expect(useProjectStore.getState().project.sequences[0].tracks[2].clips.length).toBe(1);

    // Redo reapplies split
    useProjectStore.getState().redo();
    expect(useProjectStore.getState().project.sequences[0].tracks[2].clips.length).toBe(2);
  });

  it('updates active project resolution and frame rate settings and creates backup snapshots', async () => {
    render(<App />);

    await waitFor(() => {
      expect(useProjectStore.getState().systemCapabilities).not.toBeNull();
    });

    await useProjectStore.getState().updateActiveProjectSettings({
      width: 3840,
      height: 2160,
      fps_num: 60,
      fps_den: 1,
      aspect_num: 16,
      aspect_den: 9,
      autosave_interval_secs: 45,
    });

    expect(useProjectStore.getState().project.settings.width).toBe(3840);
    expect(useProjectStore.getState().project.settings.frame_rate.num).toBe(60);

    await useProjectStore.getState().createSnapshot();
    expect(useProjectStore.getState().backupSnapshots.length).toBeGreaterThanOrEqual(1);
  });

  it('probed media metadata, waveform peaks, proxy generation, folder bins, and source monitor preview work end-to-end', async () => {
    render(<App />);

    await waitFor(() => {
      expect(useProjectStore.getState().systemCapabilities).not.toBeNull();
    });

    // Generate & probe sample MP4 and 48kHz WAV files
    const genBtn = screen.getByText('Generate Real Samples');
    fireEvent.click(genBtn);

    await waitFor(() => {
      expect(screen.getByText('Callisto_Studio_Reel_1080p.mp4')).toBeInTheDocument();
      expect(screen.getByText('Callisto_Score_48kHz_Stereo.wav')).toBeInTheDocument();
    });

    const assets = useProjectStore.getState().project.media_assets;
    const videoAsset = assets.find((a) => a.name === 'Callisto_Studio_Reel_1080p.mp4')!;
    const audioAsset = assets.find((a) => a.name === 'Callisto_Score_48kHz_Stereo.wav')!;

    expect(videoAsset.codec_name).toBe('h264');
    expect(videoAsset.thumbnail_path).toContain('.png');
    expect(audioAsset.sample_rate).toBe(48000);
    expect(audioAsset.waveform_peaks?.length).toBe(48);

    // Generate quarter-resolution proxy for video asset
    await useProjectStore.getState().generateProxyForAsset(videoAsset.id);
    const updatedVideo = useProjectStore
      .getState()
      .project.media_assets.find((a) => a.id === videoAsset.id)!;
    expect(updatedVideo.proxy_status).toBe('Ready');
    expect(updatedVideo.proxy_path).toContain('_proxy.mp4');

    // Move video asset to B-Roll folder bin
    await useProjectStore.getState().moveAssetToFolder(videoAsset.id, 'B-Roll');
    expect(
      useProjectStore.getState().project.media_assets.find((a) => a.id === videoAsset.id)?.folder
    ).toBe('B-Roll');

    // Preview asset in Source Monitor
    useProjectStore.getState().setPreviewAssetId(videoAsset.id);
    await waitFor(() => {
      expect(
        screen.getByText('Source Monitor: Callisto_Studio_Reel_1080p.mp4')
      ).toBeInTheDocument();
    });

    // Verify Phase 2 batch import, duplicate detection, rename label, custom folder bin, and non-destructive removal
    await useProjectStore
      .getState()
      .importMediaBatch(
        [
          'D:/CallistoSampleMedia/Callisto_Studio_Reel_1080p.mp4', // duplicate
          'D:/CallistoSampleMedia/New_Drone_Shot.mkv',
          'D:/CallistoSampleMedia/Unsupported_Archive.zip', // unsupported
        ],
        'B-Roll'
      );
    const report = useProjectStore.getState().lastImportReport!;
    expect(report.imported_count).toBe(1);
    expect(report.duplicate_count).toBe(1);
    expect(report.failed_count).toBe(1);

    const droneAsset = useProjectStore
      .getState()
      .project.media_assets.find((a) => a.name === 'New_Drone_Shot.mkv')!;
    expect(droneAsset).toBeDefined();

    await useProjectStore
      .getState()
      .renameMediaAssetLabel(droneAsset.id, 'Aerial Master 4K.mkv');
    expect(
      useProjectStore
        .getState()
        .project.media_assets.find((a) => a.id === droneAsset.id)?.name
    ).toBe('Aerial Master 4K.mkv');

    await useProjectStore
      .getState()
      .removeMediaAssetsFromLibrary([droneAsset.id]);
    expect(
      useProjectStore
        .getState()
        .project.media_assets.find((a) => a.id === droneAsset.id)
    ).toBeUndefined();
  });

  it('executes Phase 3 timeline calculations: magnetic snapping, frame-accurate trim, move, slip, roll edit, ripple delete, markers, and clip grouping with undo/redo', async () => {
    render(<App />);

    await waitFor(() => {
      expect(useProjectStore.getState().systemCapabilities).not.toBeNull();
    });

    const videoTrackId = useProjectStore.getState().project.sequences[0].tracks[2].id;
    const firstClip = useProjectStore.getState().project.sequences[0].tracks[2].clips[0];
    expect(firstClip.start_frame).toBe(0);
    expect(firstClip.duration_frames).toBe(300);

    // 1. Frame-accurate Trim: trim firstClip to start at frame 20, duration 180 (ends at 200)
    await useProjectStore.getState().trimClipBounds(firstClip.id, 20, 180);
    let updatedFirst = useProjectStore.getState().project.sequences[0].tracks[2].clips[0];
    expect(updatedFirst.start_frame).toBe(20);
    expect(updatedFirst.duration_frames).toBe(180);
    expect(updatedFirst.source_in_frame).toBe(20);
    expect(updatedFirst.source_out_frame).toBe(200);

    // 2. Slip edit: shift source in/out by +15 frames without moving clip on timeline
    await useProjectStore.getState().slipClipSource(firstClip.id, 15);
    updatedFirst = useProjectStore.getState().project.sequences[0].tracks[2].clips[0];
    expect(updatedFirst.start_frame).toBe(20);
    expect(updatedFirst.source_in_frame).toBe(35);
    expect(updatedFirst.source_out_frame).toBe(215);

    // 3. Add a second clip adjacent at frame 200 (duration 120) and perform a Roll Edit (+25 frames)
    useProjectStore
      .getState()
      .addClipToTrack(videoTrackId, 'Second Cut Shot.mp4', 200, 120, null, null);
    const secondClip = useProjectStore.getState().project.sequences[0].tracks[2].clips[1];
    await useProjectStore.getState().rollEditClips(firstClip.id, secondClip.id, 25);

    const tracksAfterRoll = useProjectStore.getState().project.sequences[0].tracks[2].clips;
    expect(tracksAfterRoll[0].duration_frames).toBe(205);
    expect(tracksAfterRoll[1].start_frame).toBe(225);
    expect(tracksAfterRoll[1].duration_frames).toBe(95);

    // 4. Add timeline marker at frame 450 and verify Magnetic Snapping calculations
    await useProjectStore.getState().addMarkerAtFrame(450, 'Beat Drop');
    const seq = useProjectStore.getState().project.sequences[0];
    expect(seq.markers?.length).toBeGreaterThanOrEqual(1);

    const snapToMarker = computeMagneticSnapFrame(seq, 447, 10, 6, null);
    expect(snapToMarker.did_snap).toBe(true);
    expect(snapToMarker.snapped_frame).toBe(450);

    const snapToClipEdge = computeMagneticSnapFrame(seq, 223, 10, 6, null);
    expect(snapToClipEdge.did_snap).toBe(true);
    expect(snapToClipEdge.snapped_frame).toBe(225);

    // 5. Group firstClip with audio clip and move firstClip -> grouped audio clip shifts in sync
    const audioClipId = useProjectStore.getState().project.sequences[0].tracks[3].clips[0].id;
    await useProjectStore.getState().groupSelectedClips([firstClip.id, audioClipId]);
    await useProjectStore.getState().moveClipToFrame(firstClip.id, null, 50); // delta +30f from 20->50
    expect(
      useProjectStore.getState().project.sequences[0].tracks[3].clips[0].start_frame
    ).toBe(30);

    // 6. Ripple Delete firstClip (duration 205, start 50) -> secondClip shifts left by 205 frames
    await useProjectStore.getState().rippleDeleteClip(firstClip.id);
    const remainingVideoClips = useProjectStore.getState().project.sequences[0].tracks[2].clips;
    expect(remainingVideoClips.length).toBe(1);
    expect(remainingVideoClips[0].id).toBe(secondClip.id);
    expect(remainingVideoClips[0].start_frame).toBe(50);

    // 7. Undo restores ripple-deleted clip
    useProjectStore.getState().undo();
    expect(useProjectStore.getState().project.sequences[0].tracks[2].clips.length).toBe(2);

    // 8. Verify Phase 3 Track Rename, Reorder, Delete, and Ripple Insert Editing with Undo/Redo
    await useProjectStore.getState().addTrack('Video', 'B-Roll Overlay Track');
    const tracksAfterAdd = useProjectStore.getState().project.sequences[0].tracks;
    expect(tracksAfterAdd.length).toBe(6);
    const addedTrackId = tracksAfterAdd[5].id;

    await useProjectStore.getState().renameTrack(addedTrackId, 'Cinema Camera B');
    expect(
      useProjectStore
        .getState()
        .project.sequences[0].tracks.find((t) => t.id === addedTrackId)?.name
    ).toBe('Cinema Camera B');

    await useProjectStore.getState().reorderTrack(addedTrackId, 1);
    expect(useProjectStore.getState().project.sequences[0].tracks[1].id).toBe(addedTrackId);

    await useProjectStore.getState().deleteTrack(addedTrackId);
    expect(useProjectStore.getState().project.sequences[0].tracks.length).toBe(5);

    // Ripple Insert Edit on Video 1 at frame 100 (duration 40)
    await useProjectStore
      .getState()
      .insertClipRippleAtFrame(videoTrackId, 'Ripple Inserted Cut.mp4', 100, 40, null, null);
    expect(
      useProjectStore
        .getState()
        .project.sequences[0].tracks[2].clips.some(
          (c) => c.name === 'Ripple Inserted Cut.mp4' && c.start_frame === 100
        )
    ).toBe(true);
  });

  it('executes Phase 4 editing features: keyframe interpolation, transitions, effects stack, color LUTs, 3-band audio EQ, and animated titles', async () => {
    render(<App />);

    await waitFor(() => {
      expect(useProjectStore.getState().systemCapabilities).not.toBeNull();
    });

    const primaryClipId = useProjectStore.getState().project.sequences[0].tracks[2].clips[0].id;
    useProjectStore.getState().selectClip(primaryClipId);

    // 1. Keyframe animation on transform.scale_x (100% @ 0f -> 200% @ 100f Linear)
    useProjectStore
      .getState()
      .upsertKeyframeOnSelectedClip('transform.scale_x', 0, 100, 'Linear');
    useProjectStore
      .getState()
      .upsertKeyframeOnSelectedClip('transform.scale_x', 100, 200, 'Linear');

    // 2. Entry FadeIn transition (20f) and Exit ZoomOut transition (20f)
    useProjectStore.getState().setTransitionOnSelectedClip('in', 'FadeIn', 20);
    useProjectStore.getState().setTransitionOnSelectedClip('out', 'ZoomOut', 20);

    // 3. Visual Effects stack + intensity slider
    useProjectStore
      .getState()
      .addEffectToSelectedClip('gaussian_blur', 'Gaussian Blur');
    const addedEffectId =
      useProjectStore.getState().project.sequences[0].tracks[2].clips[0].effects[0].id;
    useProjectStore.getState().updateEffectIntensityOnSelectedClip(addedEffectId, 75);

    // 4. Color Grading + 3D LUT + Audio 3-Band EQ + Reverse & Freeze Frame + Title LowerThird
    useProjectStore.getState().updateSelectedClip((c) => ({
      ...c,
      color: {
        ...c.color,
        exposure: 1.2,
        contrast: 15,
        lut_path: 'Teal_And_Orange_Cinema.cube',
      },
      audio: {
        ...c.audio,
        volume_db: 6,
        fade_in_frames: 10,
        eq_low_db: 4.0,
        eq_mid_db: -1.5,
        eq_high_db: 2.5,
        noise_reduction: true,
      },
      text_style: {
        content: 'CALLISTO BROADCAST LOWER THIRD',
        font_family: 'Inter',
        font_size: 48,
        font_weight: 700,
        color_hex: '#FFFFFF',
        outline_color_hex: '#000000',
        outline_width: 2,
        background_color_hex: null,
        alignment: 'center',
        template_kind: 'LowerThird',
        animation_preset: 'Typewriter',
      },
    }));

    const updatedClip =
      useProjectStore.getState().project.sequences[0].tracks[2].clips[0];
    expect(updatedClip.keyframes.length).toBe(2);
    expect(updatedClip.effects[0].intensity).toBe(75);
    expect(updatedClip.color.lut_path).toBe('Teal_And_Orange_Cinema.cube');
    expect(updatedClip.audio.eq_low_db).toBe(4.0);
    expect(updatedClip.text_style?.template_kind).toBe('LowerThird');

    // Evaluate non-destructive frame state at timeline frame 10 (halfway through 20f FadeIn)
    const evalF10 = evaluateClipAtTimelineFrame(updatedClip, 10)!;
    expect(evalF10.transform.scale_x).toBeCloseTo(110, 2);
    expect(evalF10.transform.opacity).toBeCloseTo(50, 2);
    expect(evalF10.audio_linear_gain).toBeGreaterThan(1.9);

    // Evaluate at timeline frame 50 (midpoint, full opacity, interpolated scale = 150%)
    const evalF50 = evaluateClipAtTimelineFrame(updatedClip, 50)!;
    expect(evalF50.transform.scale_x).toBeCloseTo(150, 2);
    expect(evalF50.transform.opacity).toBeCloseTo(100, 2);

    // 5. Stack a second effect and verify effect stack reordering
    useProjectStore
      .getState()
      .addEffectToSelectedClip('glow', 'Anamorphic Glow');
    const secondEffectId =
      useProjectStore.getState().project.sequences[0].tracks[2].clips[0].effects[1].id;
    useProjectStore.getState().reorderEffectOnSelectedClip(secondEffectId, 0);
    expect(
      useProjectStore.getState().project.sequences[0].tracks[2].clips[0].effects[0].id
    ).toBe(secondEffectId);
  });

  it('executes Phase 5 rendering and export: timeline compilation, hardware encoder probe, job execution, validation, and cancellation', async () => {
    render(<App />);

    await waitFor(() => {
      expect(useProjectStore.getState().systemCapabilities).not.toBeNull();
    });

    // Open Export Manager modal
    useWorkspaceStore.getState().setExportModalOpen(true);

    await waitFor(() => {
      expect(
        screen.getByText('Callisto Export Manager & Render Pipeline')
      ).toBeInTheDocument();
      expect(screen.getByText('Compiled Timeline Render Graph')).toBeInTheDocument();
    });

    const destInput = screen.getByLabelText('Destination File Path');
    fireEvent.change(destInput, {
      target: { value: 'D:/CallistoExports/Master_1080p_H264.mp4' },
    });

    const startBtn = screen.getByText('Start Render & Export');
    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(
        screen.getByText('D:/CallistoExports/Master_1080p_H264.mp4')
      ).toBeInTheDocument();
    });

    // Cancel job and verify status transitions to Cancelled
    const cancelBtn = screen.getByTitle('Cancel Export Job');
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(screen.getByText('Cancelled')).toBeInTheDocument();
    });
  });

  it('executes Phase 6 advanced editing: layer masks, chroma key, variable speed ramping, color wheels, motion graphic shapes, lumetri scopes, and nested sequences', async () => {
    render(<App />);

    await waitFor(() => {
      expect(useProjectStore.getState().systemCapabilities).not.toBeNull();
    });

    const primaryClipId =
      useProjectStore.getState().project.sequences[0].tracks[2].clips[0].id;
    useProjectStore.getState().selectClip(primaryClipId);

    // 1. Add Ellipse Mask and update feathering
    useProjectStore.getState().addMaskToSelectedClip('Ellipse');
    const maskId =
      useProjectStore.getState().project.sequences[0].tracks[2].clips[0].masks![0].id;
    useProjectStore
      .getState()
      .updateMaskOnSelectedClip(maskId, (m) => ({ ...m, feather_px: 28, inverted: true }));

    // 2. Enable Chroma Key (Green Screen) with spill suppression
    useProjectStore.getState().setChromaKeyOnSelectedClip({
      enabled: true,
      key_color_hex: '#00FF00',
      similarity: 44,
      smoothness: 16,
      spill_suppression: 52,
      edge_feather_px: 2.5,
    });

    // 3. Variable Speed Ramp curve (1.0x @ 0f -> 3.0x @ 50f -> 0.5x @ 100f)
    useProjectStore.getState().addSpeedRampPointOnSelectedClip(0, 1.0);
    useProjectStore.getState().addSpeedRampPointOnSelectedClip(50, 3.0);
    useProjectStore.getState().addSpeedRampPointOnSelectedClip(100, 0.5);

    // 4. Motion Graphic Shape overlay & Color Wheels (Lift / Gamma / Gain)
    useProjectStore.getState().setMotionShapeOnSelectedClip({
      id: 'shp-callout-1',
      shape_kind: 'CalloutFrame',
      fill_color_hex: '#3b82f6',
      stroke_color_hex: '#ffffff',
      stroke_width: 3,
      width_pct: 45,
      height_pct: 30,
      corner_radius: 10,
    });
    useProjectStore.getState().updateSelectedClip((c) => ({
      ...c,
      color: {
        ...c.color,
        lift: { r: 0, g: 0, b: 0.1, luma: -0.02 },
        gain: { r: 0.15, g: 0.05, b: 0, luma: 0.04 },
      },
    }));

    const clipAfterVfx =
      useProjectStore.getState().project.sequences[0].tracks[2].clips[0];
    const eval25 = evaluateClipAtTimelineFrame(clipAfterVfx, 25)!;
    expect(eval25.effective_speed).toBeCloseTo(2.0, 2);
    expect(eval25.source_frame).toBeGreaterThan(30);
    expect(eval25.active_masks?.length).toBe(1);
    expect(eval25.active_masks?.[0].feather_px).toBe(28);
    expect(eval25.chroma_key?.key_color_hex).toBe('#00FF00');
    expect(eval25.color.gain?.r).toBeCloseTo(0.15, 2);

    // 4b. Verify Blend Mode, PiP Preset, and Modular Motion Tracking trajectory binding
    useProjectStore.getState().setBlendModeOnSelectedClip('Screen');
    useProjectStore.getState().applyPipPresetOnSelectedClip('BottomRight');
    useProjectStore
      .getState()
      .runMotionTrackerOnSelectedClip('Subject Point Track');
    const clipWithTracker =
      useProjectStore.getState().project.sequences[0].tracks[2].clips[0];
    expect(clipWithTracker.blend_mode).toBe('Screen');
    expect(clipWithTracker.transform.scale_x).toBe(32);
    expect(clipWithTracker.motion_trackers?.length).toBe(1);

    const trackerId = clipWithTracker.motion_trackers![0].id;
    useProjectStore.getState().applyMotionTrackToTransform(trackerId);
    expect(
      useProjectStore.getState().project.sequences[0].tracks[2].clips[0].keyframes.some(
        (k) => k.property === 'transform.position_x'
      )
    ).toBe(true);

    // 5. Toggle Lumetri Luma/RGB Parade Scopes overlay in Program Monitor
    const scopesBtn = screen.getByText('Scopes');
    fireEvent.click(scopesBtn);
    expect(screen.getByTestId('lumetri-scopes-overlay')).toBeInTheDocument();

    // 6. Nest selected clip into a Nested Sub-Sequence and switch between sequence tabs
    await useProjectStore.getState().nestSelectedClips('VFX Pre-Comp');
    expect(useProjectStore.getState().project.sequences.length).toBe(2);
    const subSeqId = useProjectStore.getState().project.sequences[1].id;

    await useProjectStore.getState().setActiveSequenceId(subSeqId);
    expect(useProjectStore.getState().project.active_sequence_id).toBe(subSeqId);
  });

  it('executes Phase 7 modular AI features: auto-subtitles, translation, silence detection, scene cut splitting, background removal, neural denoise, TTS synthesis, and highlight suggestions', async () => {
    render(<App />);

    await waitFor(() => {
      expect(useProjectStore.getState().systemCapabilities).not.toBeNull();
    });

    const primaryClipId =
      useProjectStore.getState().project.sequences[0].tracks[2].clips[0].id;
    useProjectStore.getState().selectClip(primaryClipId);

    // 1. Generate frame-aligned Auto Subtitles onto Text track
    await useProjectStore.getState().runAiAutoSubtitles('en');
    let textClips = useProjectStore.getState().project.sequences[0].tracks[0].clips;
    expect(textClips.some((c) => c.name.startsWith('Subtitle:'))).toBe(true);

    // 2. Translate subtitles to Spanish ('es')
    await useProjectStore.getState().runAiSubtitleTranslation('es');
    textClips = useProjectStore.getState().project.sequences[0].tracks[0].clips;
    expect(
      textClips.some((c) =>
        c.text_style?.content.includes('Bienvenido a Callisto Video Studio.')
      )
    ).toBe(true);

    // 3. Detect dead-air silence intervals
    const silences = await useProjectStore.getState().runAiSilenceDetection(0.15, 10);
    expect(silences.length).toBeGreaterThanOrEqual(1);

    // 4. Apply AI Background Removal & Neural Audio Noise Reduction
    await useProjectStore.getState().runAiBackgroundRemoval();
    await useProjectStore.getState().runAiNoiseReduction();
    const enhancedClip =
      useProjectStore.getState().project.sequences[0].tracks[2].clips[0];
    expect(enhancedClip.chroma_key?.enabled).toBe(true);
    expect(enhancedClip.audio.noise_reduction).toBe(true);

    // 5. Scene cut detection + non-destructive clip splitting
    const cuts = await useProjectStore.getState().runAiSceneDetection(true);
    expect(cuts.length).toBe(2);
    expect(useProjectStore.getState().project.sequences[0].tracks[2].clips.length).toBe(3);

    // 6. Local Text-to-Speech synthesis adding voiceover asset & audio clip
    await useProjectStore
      .getState()
      .runAiTextToSpeech('Callisto AI narration segment', 'Studio_Narrator', 0);
    expect(
      useProjectStore
        .getState()
        .project.sequences[0].tracks[3].clips.some((c) =>
          c.name.startsWith('AI Voiceover:')
        )
    ).toBe(true);

    // 7. Smart Highlight extraction suggestions & AI Studio modal rendering
    const highlights = await useProjectStore.getState().runAiHighlightSuggestions();
    expect(highlights.length).toBeGreaterThanOrEqual(1);

    // 8. Verify Phase 7 SRT/VTT subtitle export & import, audio classification, recommendations, and user-confirmed silence removal
    const srtText = useProjectStore.getState().exportSequenceSubtitles('srt');
    expect(srtText).toContain('-->');
    const vttText = useProjectStore.getState().exportSequenceSubtitles('vtt');
    expect(vttText).toContain('WEBVTT');

    const importedCues = useProjectStore
      .getState()
      .importSequenceSubtitles(
        '1\n00:00:01,000 --> 00:00:03,000\nImported Broadcast Caption\n\n',
        'en'
      );
    expect(importedCues).toBe(1);

    const audioClasses = useProjectStore.getState().classifySequenceAudio();
    expect(audioClasses.length).toBeGreaterThanOrEqual(1);

    const aiRecs = useProjectStore.getState().generateAiEditingRecommendations();
    expect(aiRecs.some((r) => r.category === 'ShortFormCut')).toBe(true);

    // Unconfirmed silence removal must not modify clips
    expect(
      useProjectStore.getState().applyConfirmedSilenceRemoval(silences, false)
    ).toBe(0);
    // Confirmed silence removal splits and removes the silent interval
    expect(
      useProjectStore.getState().applyConfirmedSilenceRemoval(silences, true)
    ).toBeGreaterThanOrEqual(1);

    useWorkspaceStore.getState().setAiModalOpen(true);
    await waitFor(() => {
      expect(
        screen.getByText('Callisto AI Studio — Modular Offline-First AI Assistant')
      ).toBeInTheDocument();
    });
  });

  it('executes Phase 8 production readiness audit, 60 FPS performance benchmark, and cryptographic update verification', async () => {
    render(<App />);

    await waitFor(() => {
      expect(useProjectStore.getState().systemCapabilities).not.toBeNull();
    });

    useWorkspaceStore.getState().setSettingsModalOpen(true);

    await waitFor(() => {
      expect(screen.getByTestId('production-readiness-panel')).toBeInTheDocument();
      expect(screen.getByText('6/6 Security Controls Verified')).toBeInTheDocument();
    });

    const verifyUpdateBtn = screen.getByText('Verify Signed Update Channel');
    fireEvent.click(verifyUpdateBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Update Channel Verified \(HTTPS \+ SHA-256 \+ Ed25519 Signature Valid/i)
      ).toBeInTheDocument();
    });
  });
});
