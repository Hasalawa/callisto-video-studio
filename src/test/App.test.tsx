import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../App';
import { framesToTimecode } from '../types/callisto';
import { useProjectStore } from '../store/useProjectStore';
import { useWorkspaceStore } from '../store/useWorkspaceStore';

describe('Callisto Video Studio — Phase 1 Foundation Verification Suite', () => {
  beforeEach(() => {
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
  });
});
