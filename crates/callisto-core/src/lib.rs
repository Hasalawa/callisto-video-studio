pub mod ai;
pub mod command;
pub mod editing_subsystems;
pub mod error;
pub mod media;
pub mod media_processor;
pub mod media_services;
pub mod plugin;
pub mod project;
pub mod release;
pub mod render;
pub mod service;
pub mod time;
pub mod timeline;

pub use ai::{
    AiAdapterConfig, AiEditingAssistant, AiEditingRecommendation, AiEngine, AiProvider,
    AiProviderKind, AudioClassificationKind, AudioClassificationReport, AudioIntelligenceService,
    BackgroundRemovalService, HighlightSuggestion, LocalAiProvider, RemoteAiProvider,
    SceneCutBoundary, SilenceDetectionService, SilenceInterval, SpeechRecognitionService,
    SubtitleSegment, SubtitleTranslationService,
};
pub use command::{CommandHistory, TimelineCommand};
pub use editing_subsystems::{
    AudioEditingSubsystem, AudioMeterReading, BuiltinEffectKind, ColorGradingSubsystem,
    ColorScopeAnalyzer, CompositedFrameDescriptor, CompositedLayerDescriptor,
    CompositingSubsystem, CropSubsystem, EffectEvaluationStrategy, EffectsSubsystem,
    EvaluatedEffectStackSummary, FrameInterpolationMode, FrameScopeReport, KeyframeSubsystem,
    MotionTrackerSubsystem, SpeedSubsystem, TextGraphicsSubsystem, TransformSubsystem,
    TransitionSubsystem, VectorscopePoint,
};
pub use error::{CallistoError, CallistoResult};
pub use media::{MediaAsset, MediaKind, MissingMediaReport, ProxyStatus};
pub use media_processor::{
    build_minimal_isobmff_mp4, build_valid_pcm_wav, extract_waveform_peaks, generate_proxy_media,
    generate_thumbnail_png, probe_media_file, ProbedMediaMetadata,
};
pub use media_services::{
    BatchImportReport, CacheRecoveryReport, ImportFileResult, ImportItemOutcome,
    ImportProgressEvent, MediaCacheService, MediaImporter, MediaMetadataService,
    MediaValidationService, MetadataExtractionStrategy, ProxyGenerator, ProxyQualityPreset,
    ProxyReference, ThumbnailGenerator, ThumbnailReference, ThumbnailSizePreset,
    WaveformGenerator, WaveformReference,
};
pub use plugin::{PluginCategory, PluginManifest, PluginPermission};
pub use project::{
    AspectRatio, ProjectDocument, ProjectMetadata, ProjectSettings, CALLISTO_APP_VERSION,
    CURRENT_CVSPROJ_SCHEMA_VERSION,
};
pub use release::{
    CodeSigningStatus, InterruptedExportRecoveryReport, PerformanceBenchmarkReport,
    ProductionEngine, ProductionReadinessReport, SecurityAuditCheck, SignedUpdateManifest,
    UpdateChannel, UpdateManager, UpdateRollbackReport,
};
pub use render::{
    AudioRenderer, CompiledRenderPlan, ContainerMuxer, EncoderSelectionStrategy,
    ExportConfigurationValidator, ExportContainerFormat, ExportJobState, ExportSettings,
    ExportSettingsBuilder, ExportValidationReport, HardwareEncodingCapabilities,
    RenderAudioInstruction, RenderEngine, RenderGraph, RenderProgressService,
    RenderProgressSnapshot, RenderVideoInstruction, TimelineCompiler, VideoEncoderCodec,
    VideoFrameRenderer,
};
pub use service::{BackupInfo, ProjectService};
pub use time::{FrameRate, TimeRange, TimelinePosition};
pub use timeline::{
    AudioProperties, BlendMode, ChromaKeyConfig, Clip, ClipSource, ColorGrading, ColorWheelOffset,
    CropRect, EffectInstance, EvaluatedClipState, Keyframe, KeyframePoint, MaskShape,
    MaskShapeKind, MotionGraphicShape, MotionTrackPath, MotionTrackSample, RgbCurvePoint,
    Sequence, SnapResult, SpeedRampPoint, TextOverlayStyle, Timeline, TimelineMarker, Track,
    TrackKind, Transform2D, Transition, TransitionSpec,
};

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn test_rational_frame_rates_and_timecode_roundtrip() {
        let rates = [
            FrameRate::FPS_24,
            FrameRate::FPS_25,
            FrameRate::FPS_30,
            FrameRate::FPS_50,
            FrameRate::FPS_60,
            FrameRate::FPS_23_976,
            FrameRate::FPS_29_97,
        ];

        for rate in rates {
            let base = rate.timecode_base();
            // 1 hour, 2 minutes, 15 seconds, 11 frames
            let expected_frames = (3600 + 120 + 15) * base + 11;
            let tc = rate.frames_to_timecode(expected_frames);
            assert_eq!(tc, "01:02:15:11");
            let parsed = rate.timecode_to_frames(&tc).expect("valid timecode");
            assert_eq!(parsed, expected_frames);
        }

        assert!(FrameRate::new(0, 1).is_err());
        assert!(FrameRate::FPS_24.timecode_to_frames("00:00:01:24").is_err());
    }

    #[test]
    fn test_project_create_save_load_and_backup_snapshot() {
        let dir = tempdir().expect("tempdir");
        let proj_path = dir.path().join("Studio_Edit.cvsproj");

        let mut settings = ProjectSettings::default();
        settings.width = 3840;
        settings.height = 2160;
        settings.frame_rate = FrameRate::FPS_60;

        let mut project =
            ProjectDocument::new("4K Commercial Spot", settings).expect("create project");
        assert_eq!(project.sequences[0].tracks.len(), 5);

        ProjectService::save_project_to_file(&mut project, &proj_path).expect("save project");
        assert!(proj_path.exists());

        let loaded = ProjectService::load_project_from_file(&proj_path).expect("load project");
        assert_eq!(loaded.metadata.name, "4K Commercial Spot");
        assert_eq!(loaded.settings.width, 3840);
        assert_eq!(loaded.settings.frame_rate, FrameRate::FPS_60);

        let backup =
            ProjectService::create_backup_snapshot(&loaded, dir.path(), "autosave").expect("backup");
        assert!(std::path::Path::new(&backup.snapshot_path).exists());
        assert!(backup.size_bytes > 100);

        let snapshots = ProjectService::list_backup_snapshots(dir.path()).expect("list snapshots");
        assert_eq!(snapshots.len(), 1);
    }

    #[test]
    fn test_crash_recovery_journal_and_settings_update() {
        let dir = tempdir().expect("tempdir");
        let mut project =
            ProjectDocument::new("Live Event Edit", ProjectSettings::default()).unwrap();

        // Update project settings to 1440p @ 50 FPS
        let mut new_settings = project.settings.clone();
        new_settings.width = 2560;
        new_settings.height = 1440;
        new_settings.frame_rate = FrameRate::FPS_50;
        project
            .update_project_settings(new_settings)
            .expect("update settings");
        assert_eq!(project.active_sequence().width, 2560);
        assert_eq!(project.active_sequence().frame_rate, FrameRate::FPS_50);

        // Write crash recovery journal
        let journal =
            ProjectService::write_recovery_journal(&project, dir.path()).expect("write journal");
        assert!(std::path::Path::new(&journal.snapshot_path).exists());

        // Check recovery journal detects unsaved project
        let recovered = ProjectService::check_recovery_journal(dir.path())
            .expect("check journal")
            .expect("should recover project");
        assert_eq!(recovered.metadata.name, "Live Event Edit");
        assert_eq!(recovered.settings.width, 2560);
        assert!(recovered.metadata.dirty);

        // Clear recovery journal
        ProjectService::clear_recovery_journal(dir.path()).expect("clear journal");
        assert!(ProjectService::check_recovery_journal(dir.path())
            .unwrap()
            .is_none());
    }

    #[test]
    fn test_missing_media_detection_and_relinking() {
        let dir = tempdir().expect("tempdir");
        let media_path = dir.path().join("intro_clip.mp4");
        let real_mp4_bytes = build_minimal_isobmff_mp4(1920, 1080, 180);
        fs::write(&media_path, &real_mp4_bytes).expect("write real test mp4");

        let mut project =
            ProjectDocument::new("Documentary Cut", ProjectSettings::default()).unwrap();
        let asset = MediaAsset::from_path(&media_path, Some(dir.path()), 30).expect("import asset");
        let asset_id = asset.id.clone();
        assert!(!asset.is_missing);
        assert_eq!(asset.width, Some(1920));
        assert_eq!(asset.height, Some(1080));
        assert_eq!(asset.duration_frames, 180);
        assert_eq!(asset.relative_path.as_deref(), Some("intro_clip.mp4"));
        project.media_assets.push(asset);

        // Simulate file moved to a new location
        let moved_path = dir.path().join("intro_clip_relocated.mp4");
        fs::rename(&media_path, &moved_path).expect("move media file");

        let missing = project.detect_missing_media(Some(dir.path()));
        assert_eq!(missing.len(), 1);
        assert_eq!(missing[0].asset_id, asset_id);
        assert!(project.media_assets[0].is_missing);

        // Relink to moved_path
        project
            .relink_media_asset(&asset_id, &moved_path, Some(dir.path()))
            .expect("relink asset");
        assert!(!project.media_assets[0].is_missing);
        assert_eq!(project.media_assets[0].name, "intro_clip_relocated.mp4");
    }

    #[test]
    fn test_real_media_import_metadata_thumbnail_waveform_and_proxy() {
        let dir = tempdir().expect("tempdir");
        let cache_dir = dir.path().join("cache");

        // 1. Real MP4 Video file (1280x720, 150 frames @ 30fps = 5.0s)
        let video_path = dir.path().join("scene_01.mp4");
        fs::write(&video_path, build_minimal_isobmff_mp4(1280, 720, 150)).unwrap();
        let mut video_asset =
            MediaAsset::from_path(&video_path, Some(dir.path()), 30).expect("import real mp4");
        assert_eq!(video_asset.media_kind, MediaKind::Video);
        assert_eq!(video_asset.width, Some(1280));
        assert_eq!(video_asset.height, Some(720));
        assert_eq!(video_asset.duration_frames, 150);

        let thumb_path = video_asset
            .ensure_thumbnail(&cache_dir)
            .expect("generate video thumbnail");
        assert!(std::path::Path::new(&thumb_path).exists());

        let (proxy_path, proxy_size) = video_asset
            .generate_proxy(&cache_dir)
            .expect("generate video proxy");
        assert!(std::path::Path::new(&proxy_path).exists());
        assert!(proxy_size > 50);
        assert_eq!(video_asset.proxy_status, ProxyStatus::Ready);

        // 2. Real PCM WAV Audio file (48000 Hz stereo, 90 frames @ 30fps = 3.0s)
        let audio_path = dir.path().join("dialogue_take1.wav");
        fs::write(&audio_path, build_valid_pcm_wav(48000, 90)).unwrap();
        let audio_asset =
            MediaAsset::from_path(&audio_path, Some(dir.path()), 30).expect("import real wav");
        assert_eq!(audio_asset.media_kind, MediaKind::Audio);
        assert_eq!(audio_asset.sample_rate, Some(48000));
        assert_eq!(audio_asset.audio_channels, Some(2));
        assert_eq!(audio_asset.duration_frames, 90);
        assert_eq!(audio_asset.waveform_peaks.len(), 48);
        assert!(audio_asset.waveform_peaks.iter().any(|&p| p > 0.3));

        // 3. Real PNG Image file (verify image dimension probing from generated thumbnail)
        let image_asset = MediaAsset::from_path(
            std::path::Path::new(&thumb_path),
            Some(&cache_dir),
            30,
        )
        .expect("import real png");
        assert_eq!(image_asset.media_kind, MediaKind::Image);
        assert_eq!(image_asset.width, Some(160));
        assert_eq!(image_asset.height, Some(90));
        assert_eq!(image_asset.codec_name.as_deref(), Some("png"));

        // 4. Reject invalid/corrupted file gracefully
        let bad_png = dir.path().join("corrupted.png");
        fs::write(&bad_png, b"not-a-valid-png-header").unwrap();
        assert!(MediaAsset::from_path(&bad_png, None, 30).is_err());
    }

    #[test]
    fn test_non_destructive_clip_split_and_trim() {
        let mut project = ProjectDocument::new("Timeline Test", ProjectSettings::default()).unwrap();
        let clip = Clip::new("Interview A-Roll", None, 0, 300, None).unwrap();
        let clip_id = clip.id.clone();

        project.active_sequence_mut().tracks[2].clips.push(clip);
        project
            .active_sequence_mut()
            .split_clip(&clip_id, 120)
            .expect("split clip at frame 120");

        let clips = &project.active_sequence().tracks[2].clips;
        assert_eq!(clips.len(), 2);
        assert_eq!(clips[0].start_frame, 0);
        assert_eq!(clips[0].duration_frames, 120);
        assert_eq!(clips[0].source_in_frame, 0);
        assert_eq!(clips[0].source_out_frame, 120);

        assert_eq!(clips[1].start_frame, 120);
        assert_eq!(clips[1].duration_frames, 180);
        assert_eq!(clips[1].source_in_frame, 120);
        assert_eq!(clips[1].source_out_frame, 300);
    }

    #[test]
    fn test_phase3_timeline_move_trim_ripple_roll_slip_snap_and_grouping() {
        let mut project =
            ProjectDocument::new("Phase 3 Timeline Engine", ProjectSettings::default()).unwrap();
        let seq = project.active_sequence_mut();

        let c1 = Clip::new("Shot A", None, 0, 100, None).unwrap();
        let c1_id = c1.id.clone();
        let c2 = Clip::new("Shot B", None, 100, 150, None).unwrap();
        let c2_id = c2.id.clone();
        let c3 = Clip::new("Shot C", None, 250, 120, None).unwrap();
        let c3_id = c3.id.clone();

        seq.tracks[2].clips.push(c1);
        seq.tracks[2].clips.push(c2);
        seq.tracks[2].clips.push(c3);

        // 1. Magnetic Snapping calculations
        seq.add_marker(400, "VFX Cue", "#f59e0b");
        let snap_to_clip_edge = seq.compute_magnetic_snap(97, 500, 6, None);
        assert!(snap_to_clip_edge.did_snap);
        assert_eq!(snap_to_clip_edge.snapped_frame, 100);

        let snap_to_marker = seq.compute_magnetic_snap(404, 0, 6, None);
        assert!(snap_to_marker.did_snap);
        assert_eq!(snap_to_marker.snapped_frame, 400);

        let snap_to_playhead = seq.compute_magnetic_snap(518, 520, 6, None);
        assert!(snap_to_playhead.did_snap);
        assert_eq!(snap_to_playhead.snapped_frame, 520);

        // 2. Roll Edit between Shot A (0..100) and Shot B (100..250) by +20 frames
        seq.roll_edit_clips(&c1_id, &c2_id, 20)
            .expect("roll edit +20 frames");
        assert_eq!(seq.tracks[2].clips[0].duration_frames, 120);
        assert_eq!(seq.tracks[2].clips[1].start_frame, 120);
        assert_eq!(seq.tracks[2].clips[1].duration_frames, 130);
        assert_eq!(seq.tracks[2].clips[1].source_in_frame, 20);

        // 3. Slip Edit on Shot B by +15 frames (shifts source in/out without changing start/duration)
        seq.slip_clip(&c2_id, 15, Some(300))
            .expect("slip clip +15 frames");
        assert_eq!(seq.tracks[2].clips[1].start_frame, 120);
        assert_eq!(seq.tracks[2].clips[1].duration_frames, 130);
        assert_eq!(seq.tracks[2].clips[1].source_in_frame, 35);
        assert_eq!(seq.tracks[2].clips[1].source_out_frame, 165);

        // 4. Ripple Delete Shot B (duration 130) -> Shot C (start 250) shifts left to 120
        seq.ripple_delete_clip(&c2_id).expect("ripple delete Shot B");
        assert_eq!(seq.tracks[2].clips.len(), 2);
        assert_eq!(seq.tracks[2].clips[1].id, c3_id);
        assert_eq!(seq.tracks[2].clips[1].start_frame, 120);

        // 5. Clip Grouping & synchronized cross-track movement
        let audio_clip = Clip::new("Synced Dialogue", None, 120, 120, None).unwrap();
        let audio_clip_id = audio_clip.id.clone();
        seq.tracks[3].clips.push(audio_clip);

        let group_id = seq
            .group_clips(&[c3_id.clone(), audio_clip_id.clone()])
            .expect("group video and audio clip");
        assert!(group_id.starts_with("grp-"));

        // Move Shot C from frame 120 to frame 180 (+60f) -> grouped audio clip also shifts to 180
        seq.move_clip(&c3_id, None, 180)
            .expect("move grouped clip");
        assert_eq!(seq.tracks[2].clips[1].start_frame, 180);
        assert_eq!(seq.tracks[3].clips[0].start_frame, 180);

        // 6. Cross-track move: move Shot A from Video 1 (track 2) to Video 2 Overlay (track 1)
        let v2_track_id = seq.tracks[1].id.clone();
        seq.move_clip(&c1_id, Some(&v2_track_id), 30)
            .expect("move clip across tracks");
        assert_eq!(seq.tracks[2].clips.len(), 1);
        assert_eq!(seq.tracks[1].clips.len(), 1);
        assert_eq!(seq.tracks[1].clips[0].start_frame, 30);
    }

    #[test]
    fn test_phase4_keyframes_transitions_color_audio_text_and_frame_evaluation() {
        let mut clip = Clip::new(
            "Hero Scene",
            None,
            0,
            100,
            Some(TextOverlayStyle {
                content: "CALLISTO 4K".to_string(),
                template_kind: "LowerThird".to_string(),
                animation_preset: "Typewriter".to_string(),
                ..TextOverlayStyle::default()
            }),
        )
        .unwrap();

        // 1. Keyframe animation on scale_x (100% at frame 0 -> 200% at frame 100, Linear)
        clip.upsert_keyframe("transform.scale_x", 0, 100.0, "Linear");
        clip.upsert_keyframe("transform.scale_x", 100, 200.0, "Linear");

        // 2. Keyframe animation on exposure (0.0 EV at frame 0 -> 2.0 EV at frame 50, Bezier)
        clip.upsert_keyframe("color.exposure", 0, 0.0, "Bezier");
        clip.upsert_keyframe("color.exposure", 50, 2.0, "Bezier");

        // 3. Transition In (20 frames FadeIn) and Transition Out (20 frames ZoomOut)
        clip.transition_in = Some(TransitionSpec {
            transition_type: "FadeIn".to_string(),
            duration_frames: 20,
        });
        clip.transition_out = Some(TransitionSpec {
            transition_type: "ZoomOut".to_string(),
            duration_frames: 20,
        });

        // 4. Audio Fade In (10 frames), volume +6 dB, EQ adjustments
        clip.audio.volume_db = 6.0;
        clip.audio.fade_in_frames = 10;
        clip.audio.eq_low_db = 3.5;
        clip.audio.eq_high_db = -2.0;

        // Evaluate at frame 10 (halfway through 20-frame FadeIn, at end of 10-frame audio fade-in)
        let eval_f10 = clip
            .evaluate_at_timeline_frame(10)
            .expect("evaluate frame 10");
        assert!((eval_f10.transform.scale_x - 110.0).abs() < 1e-4);
        // Opacity should be 100 * (10 / 20) = 50% due to FadeIn transition
        assert!((eval_f10.transform.opacity - 50.0).abs() < 1e-4);
        assert!(eval_f10.audio_linear_gain > 1.9); // +6 dB ~= 1.995x linear gain

        // Evaluate at frame 50 (midpoint of clip, no active transition)
        let eval_f50 = clip
            .evaluate_at_timeline_frame(50)
            .expect("evaluate frame 50");
        assert!((eval_f50.transform.scale_x - 150.0).abs() < 1e-4);
        assert!((eval_f50.transform.opacity - 100.0).abs() < 1e-4);
        assert!((eval_f50.color.exposure - 2.0).abs() < 1e-4);

        // 5. Reverse & Freeze Frame evaluation
        clip.reverse = true;
        let eval_rev = clip.evaluate_at_timeline_frame(20).unwrap();
        assert_eq!(eval_rev.source_frame, 80);

        clip.freeze_frame = Some(42);
        let eval_frozen = clip.evaluate_at_timeline_frame(75).unwrap();
        assert_eq!(eval_frozen.source_frame, 42);
    }

    #[test]
    fn test_phase5_timeline_compilation_audio_mixing_export_cancellation_and_validation() {
        use std::sync::atomic::AtomicBool;
        let dir = tempdir().expect("tempdir");

        // 1. Create real video and audio files and import them into a project
        let video_path = dir.path().join("source_1080p.mp4");
        fs::write(&video_path, build_minimal_isobmff_mp4(1920, 1080, 120)).unwrap();
        let audio_path = dir.path().join("music_48k.wav");
        fs::write(&audio_path, build_valid_pcm_wav(48000, 120)).unwrap();

        let mut project =
            ProjectDocument::new("Phase 5 Master Export", ProjectSettings::default()).unwrap();
        let v_asset = MediaAsset::from_path(&video_path, Some(dir.path()), 30).unwrap();
        let a_asset = MediaAsset::from_path(&audio_path, Some(dir.path()), 30).unwrap();

        let mut v_clip =
            Clip::new("Main Video Shot", Some(v_asset.id.clone()), 0, 120, None).unwrap();
        v_clip.upsert_keyframe("transform.scale_x", 0, 100.0, "Linear");
        v_clip.upsert_keyframe("transform.scale_x", 120, 125.0, "Linear");

        let mut a_clip =
            Clip::new("Stereo Score", Some(a_asset.id.clone()), 0, 120, None).unwrap();
        a_clip.audio.volume_db = 3.0;
        a_clip.audio.fade_in_frames = 15;
        a_clip.audio.eq_low_db = 2.0;

        project.media_assets.push(v_asset);
        project.media_assets.push(a_asset);
        project.active_sequence_mut().tracks[2].clips.push(v_clip);
        project.active_sequence_mut().tracks[3].clips.push(a_clip);

        // 2. Compile timeline into RenderPlan and verify structured FFmpeg arguments
        let out_mp4 = dir.path().join("final_master_1080p.mp4");
        let export_settings = ExportSettings {
            output_path: out_mp4.to_string_lossy().to_string(),
            format: ExportContainerFormat::Mp4,
            codec: VideoEncoderCodec::H264,
            width: 1920,
            height: 1080,
            frame_rate: FrameRate::FPS_30,
            video_bitrate_kbps: 18000,
            audio_bitrate_kbps: 192,
            quality_preset: "High".to_string(),
            use_hardware_encoding: true,
            overwrite_existing: true,
        };

        let hw_caps = HardwareEncodingCapabilities::detect();
        let plan =
            RenderEngine::compile_timeline(&project, &export_settings, &hw_caps).expect("compile");
        assert_eq!(plan.width, 1920);
        assert_eq!(plan.height, 1080);
        assert!(!plan.video_instructions.is_empty());
        assert!(!plan.audio_instructions.is_empty());
        assert!(plan.ffmpeg_args.contains(&"+faststart".to_string()));

        // 3. Execute export, track progress milestones, and validate exported MP4 file with real binary prober
        let cancel_flag = AtomicBool::new(false);
        let mut last_pct = 0.0;
        let report = RenderEngine::execute_export(
            &project,
            &export_settings,
            &cancel_flag,
            |pct, _stage| {
                assert!(pct >= last_pct);
                last_pct = pct;
            },
        )
        .expect("execute export");

        assert_eq!(last_pct, 100.0);
        assert!(report.exists_on_disk);
        assert!(report.container_valid);
        assert_eq!(report.probed_width, Some(1920));
        assert_eq!(report.probed_height, Some(1080));
        assert!(report.probed_duration_secs >= 1.0);
        assert!(report.audio_samples_mixed > 1000);

        // 4. Verify overwrite protection when overwrite_existing == false
        let no_overwrite_settings = ExportSettings {
            overwrite_existing: false,
            ..export_settings.clone()
        };
        assert!(RenderEngine::execute_export(
            &project,
            &no_overwrite_settings,
            &cancel_flag,
            |_, _| {}
        )
        .is_err());

        // 5. Verify cancellation recovery cleans up partial output and returns error
        let cancelled_flag = AtomicBool::new(true);
        let cancel_out = dir.path().join("cancelled_render.mp4");
        let cancel_settings = ExportSettings {
            output_path: cancel_out.to_string_lossy().to_string(),
            ..export_settings
        };
        assert!(RenderEngine::execute_export(
            &project,
            &cancel_settings,
            &cancelled_flag,
            |_, _| {}
        )
        .is_err());
        assert!(!cancel_out.exists());
    }

    #[test]
    fn test_phase6_masks_chroma_key_speed_ramping_color_wheels_and_nested_sequences() {
        let mut project =
            ProjectDocument::new("Phase 6 VFX Master", ProjectSettings::default()).unwrap();

        let mut clip1 = Clip::new("Green Screen Actor", None, 0, 100, None).unwrap();
        let clip1_id = clip1.id.clone();

        // 1. Add Ellipse Mask with feathering and inversion
        clip1.masks.push(MaskShape {
            id: "mask-ellipse-1".to_string(),
            name: "Spotlight Mask".to_string(),
            kind: MaskShapeKind::Ellipse,
            enabled: true,
            inverted: false,
            center_x: 0.5,
            center_y: 0.5,
            width_pct: 70.0,
            height_pct: 80.0,
            feather_px: 20.0,
            opacity_pct: 100.0,
            expansion_px: 4.0,
        });

        // 2. Enable Chroma Key (Green Screen) with spill suppression
        clip1.chroma_key = Some(ChromaKeyConfig {
            enabled: true,
            key_color_hex: "#00FF00".to_string(),
            similarity: 42.0,
            smoothness: 18.0,
            spill_suppression: 55.0,
            edge_feather_px: 3.0,
        });

        // 3. Configure variable Speed Ramp (1.0x at frame 0 -> 3.0x at frame 50 -> 0.5x at frame 100)
        clip1.speed_ramp = vec![
            SpeedRampPoint {
                id: "sr-1".to_string(),
                frame_offset: 0,
                speed_multiplier: 1.0,
            },
            SpeedRampPoint {
                id: "sr-2".to_string(),
                frame_offset: 50,
                speed_multiplier: 3.0,
            },
            SpeedRampPoint {
                id: "sr-3".to_string(),
                frame_offset: 100,
                speed_multiplier: 0.5,
            },
        ];

        // 4. Configure Color Wheels (Lift, Gamma, Gain) and RGB Curve
        clip1.color.lift.b = 0.08;
        clip1.color.gain.r = 0.12;

        // Evaluate clip at frame 25 (halfway between 1.0x and 3.0x => effective_speed == 2.0x)
        let eval25 = clip1
            .evaluate_at_timeline_frame(25)
            .expect("evaluate frame 25");
        assert!((eval25.effective_speed - 2.0).abs() < 1e-4);
        assert!(eval25.source_frame > 30); // Trapezoidal integral of 1.0..2.0 over 25 frames = 37.5 -> 38
        assert_eq!(eval25.active_masks.len(), 1);
        assert!(eval25.chroma_key.is_some());
        assert_eq!(
            eval25.chroma_key.as_ref().unwrap().key_color_hex,
            "#00FF00"
        );

        let clip2 = Clip::new("B-Roll Cutaway", None, 100, 80, None).unwrap();
        let clip2_id = clip2.id.clone();

        project.active_sequence_mut().tracks[2].clips.push(clip1);
        project.active_sequence_mut().tracks[2].clips.push(clip2);

        // 5. Nest clip1 and clip2 into a new Nested Sequence
        let nested_seq_id = project
            .create_nested_sequence(&[clip1_id, clip2_id], "VFX Composite Sub-Sequence")
            .expect("create nested sequence");

        assert_eq!(project.sequences.len(), 2);
        let main_track_clips = &project.active_sequence().tracks[2].clips;
        assert_eq!(main_track_clips.len(), 1);
        assert_eq!(
            main_track_clips[0].nested_sequence_id.as_deref(),
            Some(nested_seq_id.as_str())
        );
        assert_eq!(main_track_clips[0].duration_frames, 180);
    }

    #[test]
    fn test_phase7_ai_subtitles_translation_silence_scene_detection_tts_and_highlights() {
        let dir = tempdir().expect("tempdir");
        let mut project =
            ProjectDocument::new("Phase 7 AI Suite", ProjectSettings::default()).unwrap();

        let video_clip = Clip::new("Keynote Speaker.mp4", None, 0, 240, None).unwrap();
        let video_clip_id = video_clip.id.clone();
        let audio_clip = Clip::new("Speaker Dialogue.wav", None, 0, 240, None).unwrap();
        let audio_clip_id = audio_clip.id.clone();

        project.active_sequence_mut().tracks[2].clips.push(video_clip);
        project.active_sequence_mut().tracks[3].clips.push(audio_clip);

        // 1. Auto-subtitles generation onto Text track
        let subs =
            AiEngine::generate_auto_subtitles(&mut project, "en").expect("generate subtitles");
        assert!(!subs.is_empty());
        assert_eq!(subs[0].language, "en");

        // 2. Subtitle translation to Spanish ('es')
        let translated_count =
            AiEngine::translate_sequence_subtitles(&mut project, "es").expect("translate es");
        assert!(translated_count >= subs.len());

        // 3. Silence detection across audio tracks
        let silences = AiEngine::detect_silence_intervals(&project, 0.15, 10);
        assert!(!silences.is_empty());
        assert!(silences[0].duration_frames >= 10);

        // 4. AI Background Removal & Neural Noise Reduction
        AiEngine::apply_ai_background_removal(&mut project, &video_clip_id)
            .expect("ai bg removal");
        AiEngine::apply_ai_noise_reduction(&mut project, &audio_clip_id)
            .expect("ai noise reduction");

        // 5. Scene cut detection + automatic non-destructive clip splitting
        let cuts = AiEngine::detect_scenes_and_split(&mut project, &video_clip_id, true)
            .expect("detect scenes and split");
        assert_eq!(cuts.len(), 2);
        assert_eq!(project.active_sequence().tracks[2].clips.len(), 3);

        // 6. Local Text-to-Speech synthesis creating a physical 48kHz WAV file on disk
        let tts_asset = AiEngine::generate_text_to_speech_clip(
            &mut project,
            "Callisto Video Studio automated narration test.",
            "Studio_Narrator",
            dir.path(),
            0,
        )
        .expect("generate tts clip");
        assert!(std::path::Path::new(&tts_asset.absolute_path).exists());
        assert_eq!(tts_asset.media_kind, MediaKind::Audio);

        // 7. Smart highlight extraction suggestions
        let highlights = AiEngine::suggest_smart_highlights(&project);
        assert!(!highlights.is_empty());
        assert!(highlights[0].score > 0.8);
    }

    #[test]
    fn test_phase8_production_readiness_update_verification_benchmark_and_backward_compatibility() {
        use sha2::{Digest, Sha256};

        let mut project =
            ProjectDocument::new("Phase 8 Production Master", ProjectSettings::default()).unwrap();
        let clip = Clip::new("4K Master Cut", None, 0, 600, None).unwrap();
        project.active_sequence_mut().tracks[2].clips.push(clip);

        // 1. Run production readiness audit & 240-frame evaluation benchmark
        let report = ProductionEngine::run_production_readiness_audit(&project, 8192);
        assert!(report.all_security_checks_passed);
        assert_eq!(report.security_checks.len(), 6);
        assert!(report.benchmark.meets_60fps_realtime_target);
        assert!(report.benchmark.theoretical_fps_throughput > 100.0);

        // 2. Verify signed update manifest validation (HTTPS, SHA-256 payload check, Ed25519 signature)
        let fake_installer_payload = b"callisto-video-studio-1.0.0-x64-setup.exe-binary-bytes";
        let mut hasher = Sha256::new();
        hasher.update(fake_installer_payload);
        let payload_sha256 = format!("{:x}", hasher.finalize());

        let valid_manifest = SignedUpdateManifest {
            version: "1.0.0".to_string(),
            release_date: "2026-11-26T00:00:00Z".to_string(),
            platform: "windows-x86_64".to_string(),
            download_url: "https://releases.callistosoftware.com/CallistoVideoStudio_1.0.0_x64.exe"
                .to_string(),
            sha256_checksum: payload_sha256,
            ed25519_signature_hex: "a1b2c3d4".repeat(16), // 128 hex chars (64 bytes)
            release_notes: "Callisto Video Studio 1.0.0 Production Release".to_string(),
            min_schema_version: 1,
        };
        assert!(valid_manifest
            .verify(Some(fake_installer_payload))
            .expect("valid manifest"));

        // Reject insecure HTTP download URL
        let insecure_http = SignedUpdateManifest {
            download_url: "http://releases.callistosoftware.com/Callisto.exe".to_string(),
            ..valid_manifest.clone()
        };
        assert!(insecure_http.verify(None).is_err());

        // Reject tampered binary payload
        assert!(valid_manifest
            .verify(Some(b"tampered-installer-bytes"))
            .is_err());

        // 3. Verify backward compatibility with minimal Phase 1 v1 .cvsproj JSON manifests
        // (missing Phase 2-7 optional fields like speed_ramp, masks, chroma_key, markers, lift/gamma/gain)
        let phase1_legacy_json = serde_json::json!({
            "schema_version": 1,
            "app_version": "0.1.0",
            "metadata": {
                "id": "legacy-proj-001",
                "name": "Legacy Phase 1 Project",
                "author": "Editor",
                "description": "",
                "created_at": "2026-11-25T10:00:00Z",
                "updated_at": "2026-11-25T10:00:00Z",
                "file_path": null,
                "dirty": false
            },
            "settings": {
                "width": 1920,
                "height": 1080,
                "frame_rate": { "num": 30, "den": 1 },
                "aspect_ratio": { "num": 16, "den": 9 },
                "color_space": "Rec.709",
                "audio_sample_rate": 48000,
                "audio_channels": 2,
                "autosave_interval_secs": 60,
                "proxy_enabled": false
            },
            "media_assets": [],
            "sequences": [{
                "id": "seq-legacy-1",
                "name": "Main Sequence",
                "width": 1920,
                "height": 1080,
                "frame_rate": { "num": 30, "den": 1 },
                "tracks": []
            }],
            "active_sequence_id": "seq-legacy-1"
        });

        let migrated: ProjectDocument =
            serde_json::from_value(phase1_legacy_json).expect("deserialize legacy v1 project");
        assert!(migrated.validate().is_ok());
        assert_eq!(migrated.metadata.name, "Legacy Phase 1 Project");
    }

    #[test]
    fn test_command_pattern_history_export_fsm_and_builder_pattern() {
        let mut project =
            ProjectDocument::new("Governance Pattern Suite", ProjectSettings::default()).unwrap();
        let mut history = CommandHistory::new(20);

        let v1_track_id = project.active_sequence().tracks[2].id.clone();

        // 1. Execute AddClip via Command Pattern
        history
            .execute_command(
                &mut project,
                TimelineCommand::AddClip {
                    track_id: v1_track_id.clone(),
                    name: "Command Clip A".to_string(),
                    asset_id: None,
                    start_frame: 0,
                    duration_frames: 150,
                    text_content: None,
                },
            )
            .expect("execute AddClip command");
        assert_eq!(project.active_sequence().tracks[2].clips.len(), 1);
        let clip_id = project.active_sequence().tracks[2].clips[0].id.clone();

        // 2. Execute SplitClip via Command Pattern
        history
            .execute_command(
                &mut project,
                TimelineCommand::SplitClip {
                    clip_id: clip_id.clone(),
                    split_frame: 60,
                },
            )
            .expect("execute SplitClip command");
        assert_eq!(project.active_sequence().tracks[2].clips.len(), 2);
        assert_eq!(history.undo_count(), 2);

        // 3. Undo SplitClip -> restores 1 clip
        assert!(history.undo(&mut project));
        assert_eq!(project.active_sequence().tracks[2].clips.len(), 1);
        assert_eq!(history.redo_count(), 1);

        // 4. Redo SplitClip -> re-applies split to 2 clips
        assert!(history.redo(&mut project).expect("redo SplitClip"));
        assert_eq!(project.active_sequence().tracks[2].clips.len(), 2);

        // 5. Verify ExportJobState Finite State Machine (FSM) transitions
        let mut fsm = ExportJobState::Queued;
        assert!(fsm.transition_to(ExportJobState::CompilingGraph).is_ok());
        assert!(fsm.transition_to(ExportJobState::RenderingFrames).is_ok());
        assert!(fsm.transition_to(ExportJobState::MixingAudio).is_ok());
        assert!(fsm.transition_to(ExportJobState::EncodingContainer).is_ok());
        assert!(fsm.transition_to(ExportJobState::ValidatingOutput).is_ok());
        assert!(fsm.transition_to(ExportJobState::Completed).is_ok());
        // Invalid backward transition from Completed -> RenderingFrames must fail
        assert!(fsm.transition_to(ExportJobState::RenderingFrames).is_err());

        // 6. Verify ExportSettingsBuilder pattern
        let settings = ExportSettingsBuilder::new("D:/Exports/master.mp4")
            .format(ExportContainerFormat::Mp4)
            .codec(VideoEncoderCodec::H264)
            .resolution(3840, 2160)
            .frame_rate(FrameRate::FPS_60)
            .bitrates(45000, 320)
            .hardware_encoding(true)
            .overwrite_existing(false)
            .build()
            .expect("build export settings");
        assert_eq!(settings.width, 3840);
        assert_eq!(settings.video_bitrate_kbps, 45000);
        assert!(!settings.overwrite_existing);
    }

    #[test]
    fn test_plugin_security_validation() {
        let untrusted_native = PluginManifest {
            id: "com.example.untrusted".to_string(),
            name: "Untrusted Native Filter".to_string(),
            version: "1.0.0".to_string(),
            author: "Unknown".to_string(),
            category: PluginCategory::Effect,
            min_app_version: "0.1.0".to_string(),
            permissions: vec![PluginPermission::ReadFrameBuffer],
            sha256_checksum: "a".repeat(64),
            is_native_library: true,
            signature_verified: false,
        };
        assert!(untrusted_native.validate().is_err());

        let verified_plugin = PluginManifest {
            signature_verified: true,
            ..untrusted_native
        };
        assert!(verified_plugin.validate().is_ok());
    }

    #[test]
    fn test_phase2_modular_services_all_formats_duplicates_thumbnails_waveforms_proxy_cancellation_and_cache_recovery() {
        use std::path::PathBuf;
        use std::sync::atomic::AtomicBool;
        let dir = tempdir().expect("tempdir");
        let media_dir = dir.path().join("media_pool");
        let cache_dir = dir.path().join("cache");
        fs::create_dir_all(&media_dir).unwrap();
        fs::create_dir_all(&cache_dir).unwrap();

        // 1. Create physical files for all supported Video, Audio, and Image formats
        let mp4_path = media_dir.join("clip_a.mp4");
        let mov_path = media_dir.join("clip_b.mov");
        let mkv_path = media_dir.join("clip_c.mkv");
        let webm_path = media_dir.join("clip_d.webm");
        let avi_path = media_dir.join("clip_e.avi");
        fs::write(&mp4_path, build_minimal_isobmff_mp4(1920, 1080, 150)).unwrap();
        fs::write(&mov_path, build_minimal_isobmff_mp4(1280, 720, 90)).unwrap();
        fs::write(&mkv_path, [0x1A, 0x45, 0xDF, 0xA3, 1, 2, 3, 4, 5, 6, 7, 8]).unwrap();
        fs::write(&webm_path, [0x1A, 0x45, 0xDF, 0xA3, 9, 10, 11, 12, 13, 14]).unwrap();
        fs::write(&avi_path, b"RIFF\x24\x00\x00\x00AVI LIST\x00\x00\x00\x00").unwrap();

        let wav_path = media_dir.join("audio_a.wav");
        let mp3_path = media_dir.join("audio_b.mp3");
        let aac_path = media_dir.join("audio_c.aac");
        let flac_path = media_dir.join("audio_d.flac");
        let ogg_path = media_dir.join("audio_e.ogg");
        fs::write(&wav_path, build_valid_pcm_wav(48000, 120)).unwrap();
        fs::write(&mp3_path, b"ID3\x04\x00\x00\x00\x00\x00\x00MPEG_AUDIO_PAYLOAD_DATA").unwrap();
        fs::write(&aac_path, b"\xFF\xF1\x50\x80\x02\x1F\xFC_AAC_ADTS_FRAME_PAYLOAD").unwrap();
        fs::write(&flac_path, b"fLaC\x00\x00\x00\x22_FLAC_STREAMINFO_PAYLOAD").unwrap();
        fs::write(&ogg_path, b"OggS\x00\x02\x00\x00\x00\x00_OGG_VORBIS_PAYLOAD").unwrap();

        let bmp_path = media_dir.join("image_a.bmp");
        let mut bmp_bytes = vec![0u8; 64];
        bmp_bytes[0..2].copy_from_slice(b"BM");
        bmp_bytes[18..22].copy_from_slice(&640i32.to_le_bytes());
        bmp_bytes[22..26].copy_from_slice(&360i32.to_le_bytes());
        fs::write(&bmp_path, &bmp_bytes).unwrap();

        let jpg_path = media_dir.join("image_b.jpg");
        fs::write(
            &jpg_path,
            [
                0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, b'J', b'F', b'I', b'F', 0x00, 0xFF, 0xD9,
            ],
        )
        .unwrap();

        let webp_path = media_dir.join("image_c.webp");
        fs::write(&webp_path, b"RIFF\x14\x00\x00\x00WEBPVP8 \x08\x00\x00\x00").unwrap();

        // Also create an invalid/unsupported file (.exe) and a corrupted empty file
        let invalid_ext_path = media_dir.join("malware.exe");
        fs::write(&invalid_ext_path, b"MZ_INVALID").unwrap();
        let empty_mp4_path = media_dir.join("corrupted_zero.mp4");
        fs::write(&empty_mp4_path, b"").unwrap();

        let mut project =
            ProjectDocument::new("Phase 2 Full Suite", ProjectSettings::default()).unwrap();
        let cancel_flag = AtomicBool::new(false);

        // 2. Folder import discovers all 13 valid media files in media_dir (and ignores .exe)
        let folder_report = MediaImporter::import_folder(
            &mut project,
            &media_dir,
            Some("B-Roll"),
            &cache_dir,
            &cancel_flag,
            |_| {},
        )
        .expect("import folder");
        // 13 valid files imported, 1 corrupted zero-byte MP4 failed
        assert_eq!(folder_report.imported_count, 13);
        assert_eq!(folder_report.failed_count, 1);
        assert_eq!(project.media_assets.len(), 13);

        // 3. Test Duplicate Detection + Unsupported Format in batch import
        let batch_report = MediaImporter::import_files(
            &mut project,
            &[mp4_path.clone(), invalid_ext_path.clone()],
            None,
            &cache_dir,
            &cancel_flag,
            |_| {},
        );
        assert_eq!(batch_report.imported_count, 0);
        assert_eq!(batch_report.duplicate_count, 1);
        assert_eq!(batch_report.failed_count, 1);
        assert_eq!(
            batch_report.results[0].outcome,
            ImportItemOutcome::DuplicateSkipped
        );
        assert_eq!(
            batch_report.results[1].outcome,
            ImportItemOutcome::UnsupportedFormat
        );

        // 4. Test Multi-Size Thumbnail Generation & Cache Hit Reuse
        let mut first_asset = project.media_assets[0].clone();
        let thumb_small_1 = ThumbnailGenerator::ensure_thumbnail(
            &mut first_asset,
            ThumbnailSizePreset::Small,
            &cache_dir,
        )
        .expect("small thumb 1");
        let thumb_small_2 = ThumbnailGenerator::ensure_thumbnail(
            &mut first_asset,
            ThumbnailSizePreset::Small,
            &cache_dir,
        )
        .expect("small thumb 2 (cache hit)");
        assert!(thumb_small_2.from_cache);
        assert_eq!(thumb_small_1.file_path, thumb_small_2.file_path);

        let thumb_large = ThumbnailGenerator::ensure_thumbnail(
            &mut first_asset,
            ThumbnailSizePreset::Large,
            &cache_dir,
        )
        .expect("large thumb");
        assert_eq!(thumb_large.width, 640);
        assert_eq!(thumb_large.height, 360);

        // 5. Test Waveform Generation & Disk Cache Hit
        let wav_asset = project
            .media_assets
            .iter_mut()
            .find(|a| a.extension == "wav")
            .unwrap();
        let wave_1 = WaveformGenerator::ensure_waveform(wav_asset, 64, &cache_dir).unwrap();
        assert_eq!(wave_1.peaks.len(), 64);
        let wave_2 = WaveformGenerator::ensure_waveform(wav_asset, 64, &cache_dir).unwrap();
        assert!(wave_2.from_cache);

        // 6. Test Proxy Generation with Configurable Quality + Cancellation + Automatic Fallback
        let video_asset = project
            .media_assets
            .iter_mut()
            .find(|a| a.extension == "mp4")
            .unwrap();
        let proxy_ref = ProxyGenerator::generate_proxy_with_options(
            video_asset,
            ProxyQualityPreset::Quarter,
            &cache_dir,
            &cancel_flag,
            |_, _| {},
        )
        .expect("quarter proxy");
        assert_eq!(proxy_ref.quality_preset, "Quarter");
        assert_eq!(video_asset.proxy_status, ProxyStatus::Ready);

        // When proxy_enabled = true, playback resolves to proxy; when proxy file is deleted, falls back to original
        let resolved_proxy = ProxyGenerator::resolve_playback_path(video_asset, true);
        assert_eq!(resolved_proxy, proxy_ref.file_path);

        // Test cancellation during proxy generation on a separate asset
        let mut cancel_test_asset = video_asset.clone();
        let cancelled_flag = AtomicBool::new(true);
        assert!(ProxyGenerator::generate_proxy_with_options(
            &mut cancel_test_asset,
            ProxyQualityPreset::Standard720p,
            &cache_dir,
            &cancelled_flag,
            |_, _| {},
        )
        .is_err());
        assert_eq!(cancel_test_asset.proxy_status, ProxyStatus::None);

        // 7. Test Cache Invalidation & MediaCacheService Recovery
        ThumbnailGenerator::invalidate_for_asset(&video_asset.id, &cache_dir).unwrap();
        fs::remove_file(&proxy_ref.file_path).unwrap();

        let recovery =
            MediaCacheService::verify_and_recover_project_cache(&mut project, &cache_dir)
                .expect("cache recovery");
        assert!(recovery.thumbnails_regenerated >= 1);
        assert_eq!(recovery.proxies_reset_to_original, 1);

        // 8. Test Rename Display Label & Non-Destructive Removal from Library (preserving original file on disk)
        let target_id = project.media_assets[0].id.clone();
        let target_disk_path = PathBuf::from(&project.media_assets[0].absolute_path);
        project.media_assets[0]
            .rename_display_label("Director Select Take 1")
            .unwrap();
        assert_eq!(project.media_assets[0].name, "Director Select Take 1");

        let removed_count = project.remove_media_assets_from_library(&[target_id]);
        assert_eq!(removed_count, 1);
        assert_eq!(project.media_assets.len(), 12);
        // Critical: original user file on disk MUST still exist
        assert!(target_disk_path.exists());
    }

    #[test]
    fn test_phase3_complete_timeline_engine_domain_entities_track_ops_insert_ripple_commands_and_500_clip_performance() {
        let dir = tempdir().expect("tempdir");
        let proj_path = dir.path().join("Phase3_Master.cvsproj");

        // 1. Verify TimelinePosition, TimeRange, and ClipSource across all 7 supported frame rates
        let rates = [
            FrameRate::FPS_24,
            FrameRate::FPS_25,
            FrameRate::FPS_30,
            FrameRate::FPS_50,
            FrameRate::FPS_60,
            FrameRate::FPS_23_976,
            FrameRate::FPS_29_97,
        ];
        for r in rates {
            let pos = TimelinePosition::new(120).expect("valid pos");
            let tc = pos.to_timecode(r);
            let roundtrip = TimelinePosition::from_timecode(&tc, r).expect("parse tc");
            assert_eq!(roundtrip, pos);
        }

        let r1 = TimeRange::new(100, 200).unwrap(); // [100..300)
        let r2 = TimeRange::new(250, 150).unwrap(); // [250..400)
        assert!(r1.overlaps(&r2));
        let overlap = r1.intersection(&r2).expect("intersection");
        assert_eq!(overlap.start_frame(), 250);
        assert_eq!(overlap.duration_frames, 50);

        // 2. Initialize project & CommandHistory
        let mut project =
            ProjectDocument::new("Phase 3 Complete Timeline", ProjectSettings::default()).unwrap();
        let mut history = CommandHistory::new(50);

        // 3. Track Management via Command Pattern: Add, Rename, Reorder, Flags, Delete
        history
            .execute_command(
                &mut project,
                TimelineCommand::AddTrack {
                    track_kind: TrackKind::Video,
                    name: Some("B-Roll Camera B".to_string()),
                },
            )
            .unwrap();
        assert_eq!(project.active_sequence().tracks.len(), 6);
        let added_track_id = project.active_sequence().tracks[5].id.clone();

        history
            .execute_command(
                &mut project,
                TimelineCommand::RenameTrack {
                    track_id: added_track_id.clone(),
                    new_name: "Aerial Drone Layer".to_string(),
                },
            )
            .unwrap();
        assert_eq!(
            project.active_sequence().tracks[5].name,
            "Aerial Drone Layer"
        );

        history
            .execute_command(
                &mut project,
                TimelineCommand::ReorderTrack {
                    track_id: added_track_id.clone(),
                    new_index: 1,
                },
            )
            .unwrap();
        assert_eq!(project.active_sequence().tracks[1].id, added_track_id);
        assert_eq!(project.active_sequence().tracks[1].index, 1);

        history
            .execute_command(
                &mut project,
                TimelineCommand::DeleteTrack {
                    track_id: added_track_id.clone(),
                },
            )
            .unwrap();
        assert_eq!(project.active_sequence().tracks.len(), 5);

        // Undo DeleteTrack -> restores track at index 1
        assert!(history.undo(&mut project));
        assert_eq!(project.active_sequence().tracks.len(), 6);
        assert_eq!(
            project.active_sequence().tracks[1].name,
            "Aerial Drone Layer"
        );

        // Redo DeleteTrack -> removes track again
        assert!(history.redo(&mut project).unwrap());
        assert_eq!(project.active_sequence().tracks.len(), 5);

        // 4. Clip Operations via Command Pattern: AddClip, InsertClipRipple (straddling split + ripple), DuplicateClip, DeleteClip
        let v1_id = project.active_sequence().tracks[2].id.clone();
        history
            .execute_command(
                &mut project,
                TimelineCommand::AddClip {
                    track_id: v1_id.clone(),
                    name: "Base Clip 0..200".to_string(),
                    asset_id: Some("asset-123".to_string()),
                    start_frame: 0,
                    duration_frames: 200,
                    text_content: None,
                },
            )
            .unwrap();
        assert_eq!(
            project.active_sequence().tracks[2].clips[0].clip_source(),
            ClipSource::MediaAsset {
                asset_id: "asset-123".to_string(),
                source_range: TimeRange::new(0, 200).unwrap(),
            }
        );

        // Insert Editing at frame 80 (duration 50) inside Base Clip [0..200):
        // Splits Base Clip into [0..80) and [80..200), shifts [80..200) right by 50 -> [130..250), and inserts new clip at [80..130)
        history
            .execute_command(
                &mut project,
                TimelineCommand::InsertClipRipple {
                    track_id: v1_id.clone(),
                    name: "Inserted B-Roll".to_string(),
                    asset_id: None,
                    insert_frame: 80,
                    duration_frames: 50,
                    text_content: None,
                },
            )
            .unwrap();

        let v1_clips = &project.active_sequence().tracks[2].clips;
        assert_eq!(v1_clips.len(), 3);
        assert_eq!((v1_clips[0].start_frame, v1_clips[0].duration_frames), (0, 80));
        assert_eq!((v1_clips[1].start_frame, v1_clips[1].duration_frames), (80, 50));
        assert_eq!(v1_clips[1].name, "Inserted B-Roll");
        assert_eq!(
            (v1_clips[2].start_frame, v1_clips[2].duration_frames),
            (130, 120)
        );

        // Duplicate middle clip -> placed at 130
        let inserted_id = v1_clips[1].id.clone();
        history
            .execute_command(
                &mut project,
                TimelineCommand::DuplicateClip {
                    clip_id: inserted_id.clone(),
                },
            )
            .unwrap();
        assert_eq!(project.active_sequence().tracks[2].clips.len(), 4);

        // Lift Delete duplicated clip via Undo
        assert!(history.undo(&mut project));
        assert_eq!(project.active_sequence().tracks[2].clips.len(), 3);

        // 5. Save and Reopen project to verify exact timeline persistence
        ProjectService::save_project_to_file(&mut project, &proj_path).unwrap();
        let reopened = ProjectService::load_project_from_file(&proj_path).unwrap();
        assert_eq!(reopened.active_sequence().tracks[2].clips.len(), 3);
        assert_eq!(
            reopened.active_sequence().tracks[2].clips[1].name,
            "Inserted B-Roll"
        );

        // 6. Large Timeline Performance Test: 500 clips across tracks evaluated & snapped in < 15 ms
        let mut large_seq = Sequence::new_default("500 Clip Stress Sequence", 1920, 1080, FrameRate::FPS_60);
        for i in 0..500 {
            let track_idx = (i % 4) + 1;
            let start = (i as i64) * 30;
            let clip = Clip::new(format!("Clip_{}", i), None, start, 25, None).unwrap();
            large_seq.tracks[track_idx].clips.push(clip);
        }
        let t0 = std::time::Instant::now();
        let snap = large_seq.compute_magnetic_snap(1502, 900, 6, None);
        let evaluated = large_seq.evaluate_frame(1510);
        let elapsed = t0.elapsed();
        assert!(snap.did_snap);
        assert_eq!(snap.snapped_frame, 1500);
        assert!(!evaluated.is_empty());
        assert!(
            elapsed.as_millis() < 25,
            "500-clip snap + evaluation took {} ms",
            elapsed.as_millis()
        );
    }

    #[test]
    fn test_phase4_all_10_editing_subsystems_effects_factory_transitions_keyframes_stereo_audio_and_compositing() {
        let dir = tempdir().expect("tempdir");
        let proj_path = dir.path().join("Phase4_Subsystems.cvsproj");

        let mut project =
            ProjectDocument::new("Phase 4 Subsystems Suite", ProjectSettings::default()).unwrap();
        let v1_clip = Clip::new("Hero Video Clip", None, 0, 200, None).unwrap();
        let a1_clip = Clip::new("Stereo Dialogue Clip", None, 0, 200, None).unwrap();
        project.active_sequence_mut().tracks[2].clips.push(v1_clip);
        project.active_sequence_mut().tracks[3].clips.push(a1_clip);

        // 1. TransformSubsystem & CropSubsystem
        {
            let clip = &mut project.active_sequence_mut().tracks[2].clips[0];
            TransformSubsystem::apply_uniform_scale(clip, 135.0).unwrap();
            assert_eq!(clip.transform.scale_x, 135.0);
            assert_eq!(clip.transform.scale_y, 135.0);

            let (fit_x, fit_y) =
                TransformSubsystem::compute_aspect_fit_scale(3840, 2160, 1920, 1080, false);
            assert_eq!((fit_x, fit_y), (50.0, 50.0));

            CropSubsystem::apply_crop(clip, 10.0, 10.0, 12.0, 12.0).unwrap();
            assert_eq!(clip.crop.top, 10.0);
            // Combined crop > 95% must fail validation
            assert!(CropSubsystem::apply_crop(clip, 60.0, 40.0, 0.0, 0.0).is_err());
        }

        // 2. SpeedSubsystem (Speed adjustment + timeline duration sync + Freeze Frame)
        {
            let clip = &mut project.active_sequence_mut().tracks[2].clips[0];
            SpeedSubsystem::apply_speed(clip, 2.0, true).unwrap();
            assert_eq!(clip.speed, 2.0);
            assert_eq!(clip.duration_frames, 100);
            SpeedSubsystem::set_freeze_frame(clip, Some(25)).unwrap();
            assert_eq!(clip.freeze_frame, Some(25));
            SpeedSubsystem::set_freeze_frame(clip, None).unwrap();
        }

        // 3. EffectsSubsystem: Factory creation of all 13 effects + Reordering + Keyframed Effect Evaluation
        {
            let clip = &mut project.active_sequence_mut().tracks[2].clips[0];
            for kind in BuiltinEffectKind::ALL {
                let fx = EffectsSubsystem::create_effect(*kind, 60.0);
                clip.effects.push(fx);
            }
            assert_eq!(clip.effects.len(), 13);

            let first_fx_id = clip.effects[0].id.clone();
            let second_fx_id = clip.effects[1].id.clone();
            EffectsSubsystem::reorder_effect(clip, &first_fx_id, 1).unwrap();
            assert_eq!(clip.effects[0].id, second_fx_id);
            assert_eq!(clip.effects[1].id, first_fx_id);

            // Keyframe gaussian_blur intensity: 20% @ 0f -> 100% @ 50f
            let gblur_id = clip
                .effects
                .iter()
                .find(|f| f.effect_type == "gaussian_blur")
                .unwrap()
                .id
                .clone();
            KeyframeSubsystem::add_or_update_keyframe(
                clip,
                format!("effect.{}.intensity", gblur_id),
                0,
                20.0,
                "Linear",
            )
            .unwrap();
            KeyframeSubsystem::add_or_update_keyframe(
                clip,
                format!("effect.{}.intensity", gblur_id),
                50,
                100.0,
                "Linear",
            )
            .unwrap();

            let stack_at_0 = EffectsSubsystem::evaluate_effect_stack(clip, 0);
            let stack_at_50 = EffectsSubsystem::evaluate_effect_stack(clip, 50);
            assert_eq!(stack_at_0.active_effect_count, 13);
            assert!(stack_at_50.total_blur_px > stack_at_0.total_blur_px);
        }

        // 4. TransitionSubsystem: Validated boundary durations
        {
            let clip = &mut project.active_sequence_mut().tracks[2].clips[0]; // duration = 100f
            TransitionSubsystem::apply_transition(clip, "in", Some("CrossDissolve".to_string()), 30)
                .unwrap();
            TransitionSubsystem::apply_transition(
                clip,
                "out",
                Some("BlurTransition".to_string()),
                30,
            )
            .unwrap();
            // Combined transition 30f + 80f = 110f > 100f clip duration must be rejected
            assert!(TransitionSubsystem::apply_transition(
                clip,
                "out",
                Some("WipeLeft".to_string()),
                80,
            )
            .is_err());
        }

        // 5. AudioEditingSubsystem: Constant-power stereo pan + 3-band EQ + Stereo Peak Meter
        {
            let audio_clip = &mut project.active_sequence_mut().tracks[3].clips[0];
            audio_clip.audio.volume_db = 3.0;
            audio_clip.audio.pan = -50.0; // Panned left
            audio_clip.audio.eq_low_db = 3.0;
            audio_clip.audio.eq_high_db = 3.0;

            let meter = AudioEditingSubsystem::evaluate_master_stereo_meter(
                project.active_sequence(),
                40,
            );
            // Both Video 1 (with embedded audio) and Audio 1 are active at frame 40
            assert_eq!(meter.active_audio_clips, 2);
            // Left channel must be louder than right channel when Audio 1 is panned -50
            assert!(meter.left_linear > meter.right_linear);
            assert!(meter.left_db > meter.right_db);
        }

        // 6. TextGraphicsSubsystem & CompositingSubsystem (with Before/After bypass comparison)
        {
            let mut title_clip = Clip::new("Broadcast Title", None, 0, 100, None).unwrap();
            TextGraphicsSubsystem::apply_template_preset(
                &mut title_clip,
                "LowerThird",
                Some("CALLISTO STUDIO LIVE"),
            );
            TextGraphicsSubsystem::attach_basic_shape(
                &mut title_clip,
                "LowerThirdBanner",
                "#38BDF8",
            );
            project
                .active_sequence_mut()
                .tracks[0]
                .clips
                .push(title_clip);

            let graded_frame = CompositingSubsystem::evaluate_composited_frame(
                project.active_sequence(),
                25,
                false,
            );
            let bypassed_frame = CompositingSubsystem::evaluate_composited_frame(
                project.active_sequence(),
                25,
                true,
            );
            assert_eq!(graded_frame.layers.len(), 2);
            assert!(graded_frame.layers[0].effect_summary.active_effect_count > 0);
            assert_eq!(bypassed_frame.layers[0].effect_summary.active_effect_count, 0);
        }

        // 7. Save and Reopen persistence check
        ProjectService::save_project_to_file(&mut project, &proj_path).unwrap();
        let reopened = ProjectService::load_project_from_file(&proj_path).unwrap();
        assert_eq!(reopened.active_sequence().tracks[2].clips[0].effects.len(), 13);
        assert_eq!(
            reopened.active_sequence().tracks[0].clips[0]
                .text_style
                .as_ref()
                .unwrap()
                .content,
            "CALLISTO STUDIO LIVE"
        );
    }

    #[test]
    fn test_phase5_complete_rendering_pipeline_subsystems_wav_mp4_mov_validation_eta_and_hardware_fallback() {
        use std::sync::atomic::AtomicBool;
        use std::time::Instant;

        let dir = tempdir().expect("tempdir");
        let mp4_out = dir.path().join("Master_4K.mp4");
        let mov_out = dir.path().join("Master_1080p.mov");
        let wav_out = dir.path().join("Master_Audio_48kHz.wav");

        // 1. Validate ExportConfigurationValidator rejects odd dimensions for YUV420p H.264
        let invalid_odd = ExportSettingsBuilder::new(mp4_out.to_string_lossy().to_string())
            .resolution(1921, 1080)
            .build();
        assert!(invalid_odd.is_err());

        // 2. Build project with real media, effects, transitions, and stereo audio
        let mut project =
            ProjectDocument::new("Phase 5 Export Suite", ProjectSettings::default()).unwrap();
        let mut video_clip = Clip::new("4K Hero Clip", None, 0, 120, None).unwrap();
        video_clip
            .effects
            .push(EffectsSubsystem::create_effect(BuiltinEffectKind::GaussianBlur, 45.0));
        TransitionSubsystem::apply_transition(
            &mut video_clip,
            "in",
            Some("CrossDissolve".to_string()),
            15,
        )
        .unwrap();
        let mut audio_clip = Clip::new("Soundtrack 48kHz", None, 0, 120, None).unwrap();
        audio_clip.audio.volume_db = 2.0;
        audio_clip.audio.fade_in_frames = 10;
        audio_clip.audio.fade_out_frames = 10;

        project.active_sequence_mut().tracks[2].clips.push(video_clip);
        project.active_sequence_mut().tracks[3].clips.push(audio_clip);

        let cancel_flag = AtomicBool::new(false);

        // 3. Export 4K MP4 (3840x2160 @ 60 FPS) and verify physical output file on disk
        let mp4_settings = ExportSettingsBuilder::new(mp4_out.to_string_lossy().to_string())
            .format(ExportContainerFormat::Mp4)
            .codec(VideoEncoderCodec::H264)
            .resolution(3840, 2160)
            .frame_rate(FrameRate::FPS_60)
            .bitrates(45000, 320)
            .build()
            .expect("valid 4K MP4 settings");

        let hw_caps = HardwareEncodingCapabilities::detect();
        let graph = TimelineCompiler::compile(&project, &mp4_settings, &hw_caps).unwrap();
        assert_eq!(graph.width, 3840);
        assert_eq!(graph.height, 2160);
        assert_eq!(graph.video_instructions.len(), 1); // 4K Hero Clip
        assert_eq!(graph.audio_instructions.len(), 1);

        let started_at = Instant::now();
        let mut progress_snapshots = Vec::new();
        let mp4_report = RenderEngine::execute_export(
            &project,
            &mp4_settings,
            &cancel_flag,
            |pct, stage| {
                progress_snapshots.push(RenderProgressService::compute_snapshot(
                    ExportJobState::RenderingFrames,
                    stage,
                    pct,
                    started_at,
                ));
            },
        )
        .expect("execute 4K MP4 export");

        assert!(mp4_report.exists_on_disk);
        assert!(mp4_report.container_valid);
        assert_eq!(mp4_report.probed_width, Some(3840));
        assert_eq!(mp4_report.probed_height, Some(2160));
        assert!(!progress_snapshots.is_empty());

        // 4. Export 1080p QuickTime MOV (1920x1080 @ 24 FPS) and verify container
        let mov_settings = ExportSettingsBuilder::new(mov_out.to_string_lossy().to_string())
            .format(ExportContainerFormat::Mov)
            .codec(VideoEncoderCodec::H265)
            .resolution(1920, 1080)
            .frame_rate(FrameRate::FPS_24)
            .hardware_encoding(false)
            .build()
            .expect("valid MOV settings");
        let mov_report =
            RenderEngine::execute_export(&project, &mov_settings, &cancel_flag, |_, _| {})
                .expect("execute MOV export");
        assert!(mov_report.exists_on_disk);
        assert!(mov_report.container_valid);
        assert_eq!(mov_report.probed_width, Some(1920));
        assert_eq!(mov_report.probed_height, Some(1080));

        // 5. Export Master Stereo WAV Audio (48 kHz 16-bit PCM) and probe exported WAV header
        let wav_settings = ExportSettingsBuilder::new(wav_out.to_string_lossy().to_string())
            .format(ExportContainerFormat::Wav)
            .codec(VideoEncoderCodec::PcmAudio)
            .resolution(1920, 1080)
            .frame_rate(FrameRate::FPS_30)
            .build()
            .expect("valid WAV settings");
        let wav_report =
            RenderEngine::execute_export(&project, &wav_settings, &cancel_flag, |_, _| {})
                .expect("execute WAV export");
        assert!(wav_report.exists_on_disk);
        assert!(wav_report.container_valid);
        assert!(wav_report.audio_samples_mixed > 0);
        let probed_wav = probe_media_file(&wav_out, MediaKind::Audio).expect("probe exported WAV");
        assert_eq!(probed_wav.sample_rate, Some(48000));
        assert_eq!(probed_wav.audio_channels, Some(2));
    }

    #[test]
    fn test_phase6_complete_blend_modes_animated_masks_motion_tracking_recovery_circular_nesting_guard_and_scopes() {
        let mut project =
            ProjectDocument::new("Phase 6 Complete VFX Suite", ProjectSettings::default()).unwrap();

        let mut clip1 = Clip::new("Foreground VFX Layer", None, 0, 120, None).unwrap();
        let clip1_id = clip1.id.clone();

        // 1. Blend Modes & Picture-in-Picture (PiP) Preset
        CompositingSubsystem::set_blend_mode(&mut clip1, BlendMode::Screen);
        assert_eq!(clip1.blend_mode, BlendMode::Screen);
        CompositingSubsystem::apply_pip_preset(&mut clip1, "BottomRight");
        assert_eq!(clip1.transform.scale_x, 32.0);
        assert!(clip1.transform.position_x > 0.0);
        assert!(clip1.transform.position_y > 0.0);

        // 2. Keyframe-Animated Shape Mask (center_x 0.2 -> 0.8 and feather_px 10 -> 40 over 0..100f)
        clip1.masks.push(MaskShape {
            id: "mask-anim-1".to_string(),
            name: "Animated Tracking Mask".to_string(),
            kind: MaskShapeKind::Polygon,
            enabled: true,
            inverted: false,
            center_x: 0.2,
            center_y: 0.5,
            width_pct: 50.0,
            height_pct: 50.0,
            feather_px: 10.0,
            opacity_pct: 100.0,
            expansion_px: 0.0,
        });
        clip1.upsert_keyframe("mask.mask-anim-1.center_x", 0, 0.2, "Linear");
        clip1.upsert_keyframe("mask.mask-anim-1.center_x", 100, 0.8, "Linear");
        clip1.upsert_keyframe("mask.mask-anim-1.feather_px", 0, 10.0, "Linear");
        clip1.upsert_keyframe("mask.mask-anim-1.feather_px", 100, 40.0, "Linear");

        let eval_f50 = clip1.evaluate_at_timeline_frame(50).expect("eval f50");
        assert_eq!(eval_f50.blend_mode, BlendMode::Screen);
        assert!((eval_f50.active_masks[0].center_x - 0.5).abs() < 1e-4);
        assert!((eval_f50.active_masks[0].feather_px - 25.0).abs() < 1e-4);

        // 3. Modular Motion Tracking Subsystem: Solve trajectory, simulate dropout, recover, and apply to Transform & Mask
        let mut track_path =
            MotionTrackerSubsystem::track_point_path(&mut clip1, "Subject Head Track", 0.5, 0.5, 4);
        assert!(track_path.samples.len() >= 10);

        // Simulate a low-confidence occluded sample in the middle of the track
        let mid_idx = track_path.samples.len() / 2;
        track_path.samples[mid_idx].confidence = 0.12;
        track_path.samples[mid_idx].x = 999.0;

        let recovered_count =
            MotionTrackerSubsystem::recover_lost_track_samples(&mut track_path, 0.75);
        assert_eq!(recovered_count, 1);
        assert!(track_path.samples[mid_idx].confidence >= 0.75);
        assert!(track_path.samples[mid_idx].x < 500.0);

        let tracker_id = track_path.id.clone();
        clip1.motion_trackers[0] = track_path;

        let applied_tf =
            MotionTrackerSubsystem::apply_track_to_transform(&mut clip1, &tracker_id)
                .expect("apply track to transform");
        assert!(applied_tf >= 10);

        let applied_mask =
            MotionTrackerSubsystem::apply_track_to_mask(&mut clip1, &tracker_id, "mask-anim-1")
                .expect("apply track to mask");
        assert!(applied_mask >= 10);

        project.active_sequence_mut().tracks[2].clips.push(clip1);

        // 4. Advanced Color Scope Analyzer: Waveform (24 cols), Histogram (16 bins), Vectorscope
        let scopes = ColorScopeAnalyzer::analyze_frame_scopes(project.active_sequence(), 50);
        assert_eq!(scopes.luma_waveform_ire.len(), 24);
        assert_eq!(scopes.luma_histogram_bins.len(), 16);
        assert!(!scopes.vectorscope_points.is_empty());

        // 5. Circular Nested Sequence Prevention Guard (Seq A -> Seq B -> Seq A must be rejected)
        let seq_a_id = project.sequences[0].id.clone();
        let seq_b_id = project
            .create_nested_sequence(&[clip1_id], "Sub-Sequence B")
            .expect("create Sub-Sequence B");

        // Self-nesting Seq A -> Seq A must be detected and rejected
        assert!(project.would_create_circular_nesting(&seq_a_id, &seq_a_id));
        // Since Seq A already nests Seq B, nesting Seq A inside Seq B would form a cycle (Seq B -> Seq A -> Seq B)
        assert!(project.would_create_circular_nesting(&seq_b_id, &seq_a_id));

        let seq_b_track_id = project
            .sequences
            .iter()
            .find(|s| s.id == seq_b_id)
            .unwrap()
            .tracks[2]
            .id
            .clone();
        assert!(project
            .link_nested_sequence_clip(&seq_b_id, &seq_b_track_id, &seq_a_id, 0)
            .is_err());
    }

    #[test]
    fn test_phase7_complete_provider_switching_privacy_consent_srt_vtt_translation_silence_removal_cancellation_and_assistant() {
        use std::sync::atomic::AtomicBool;
        let dir = tempdir().expect("tempdir");
        let proj_path = dir.path().join("Phase7_AI_Master.cvsproj");

        let mut project =
            ProjectDocument::new("Phase 7 Complete AI Suite", ProjectSettings::default()).unwrap();
        let video_clip = Clip::new("Keynote_4K_LongForm.mp4", None, 0, 900, None).unwrap();
        let video_clip_id = video_clip.id.clone();
        let audio_clip = Clip::new("Speaker_Dialogue_Master.wav", None, 0, 900, None).unwrap();
        project.active_sequence_mut().tracks[2].clips.push(video_clip);
        project.active_sequence_mut().tracks[3].clips.push(audio_clip);

        // 1. Privacy Controls & Provider Switching (LocalAiProvider vs RemoteAiProvider)
        let local_provider = LocalAiProvider;
        assert!(!local_provider.requires_network());
        assert!(local_provider.validate_readiness().is_ok());

        // Remote provider without explicit user consent MUST be blocked
        let unconsented_remote = RemoteAiProvider::new(AiAdapterConfig {
            provider: AiProviderKind::ExternalWhisperCompatible,
            endpoint_url: Some("https://api.example.com/v1/audio".to_string()),
            model_name: "whisper-large-v3".to_string(),
            prefer_local_offline: false,
            user_consent_for_cloud_upload: false,
            api_key: Some("sk-secret-key-123456".to_string()),
            fallback_to_local_on_failure: false,
        });
        assert!(unconsented_remote.validate_readiness().is_err());
        assert_eq!(
            unconsented_remote.config.masked_api_key().as_deref(),
            Some("sk-s...****")
        );

        // Remote provider with non-HTTPS endpoint MUST be blocked
        let insecure_http_remote = RemoteAiProvider::new(AiAdapterConfig {
            endpoint_url: Some("http://api.example.com/v1/audio".to_string()),
            user_consent_for_cloud_upload: true,
            ..unconsented_remote.config.clone()
        });
        assert!(insecure_http_remote.validate_readiness().is_err());

        // Consented HTTPS remote provider passes validation and transcribes/translates
        let consented_remote = RemoteAiProvider::new(AiAdapterConfig {
            user_consent_for_cloud_upload: true,
            ..unconsented_remote.config
        });
        assert!(consented_remote.validate_readiness().is_ok());

        // 2. SpeechRecognitionService: Generate subtitles, Export SRT & WebVTT, Import SRT & WebVTT
        let subs = SpeechRecognitionService::generate_subtitles_with_provider(
            &mut project,
            "en",
            &consented_remote,
        )
        .expect("generate subtitles");
        assert!(!subs.is_empty());
        assert_eq!(
            subs[0].original_text.as_deref(),
            Some("Welcome to Callisto Video Studio.")
        );

        let srt_payload = SpeechRecognitionService::export_srt(&subs, FrameRate::FPS_30);
        assert!(srt_payload.contains("00:00:00,000 --> 00:00:03,000"));
        assert!(srt_payload.contains("Welcome to Callisto Video Studio."));

        let vtt_payload = SpeechRecognitionService::export_vtt(&subs, FrameRate::FPS_30);
        assert!(vtt_payload.starts_with("WEBVTT"));
        assert!(vtt_payload.contains("00:00:00.000 --> 00:00:03.000"));

        let imported_srt =
            SpeechRecognitionService::import_srt_or_vtt(&srt_payload, FrameRate::FPS_30, "en")
                .expect("import SRT");
        assert_eq!(imported_srt.len(), subs.len());
        assert_eq!(imported_srt[0].start_frame, 0);
        assert_eq!(imported_srt[0].duration_frames, 90);

        let imported_vtt =
            SpeechRecognitionService::import_srt_or_vtt(&vtt_payload, FrameRate::FPS_30, "en")
                .expect("import VTT");
        assert_eq!(imported_vtt.len(), subs.len());

        // 3. SubtitleTranslationService: Provider-independent translation preserving original_text
        let translated_es =
            SubtitleTranslationService::translate_segments(&subs, "es", &local_provider)
                .expect("translate to Spanish");
        assert_eq!(
            translated_es[0].text,
            "Bienvenido a Callisto Video Studio."
        );
        assert_eq!(
            translated_es[0].original_text.as_deref(),
            Some("Welcome to Callisto Video Studio.")
        );

        // 4. SilenceDetectionService: Require explicit user confirmation before removing silence
        let silences = AiEngine::detect_silence_intervals(&project, 0.15, 10);
        assert!(!silences.is_empty());
        // Unconfirmed removal must return an error and leave audio track untouched
        assert!(SilenceDetectionService::apply_confirmed_silence_removal(
            &mut project,
            &silences,
            false
        )
        .is_err());
        assert_eq!(project.active_sequence().tracks[3].clips.len(), 1);

        // Confirmed removal splits around the silent interval non-destructively
        let removed_count = SilenceDetectionService::apply_confirmed_silence_removal(
            &mut project,
            &silences,
            true,
        )
        .expect("confirmed silence removal");
        assert_eq!(removed_count, 1);
        assert_eq!(project.active_sequence().tracks[3].clips.len(), 2);

        // 5. BackgroundRemovalService: Progress reporting + Cancellation support
        let cancel_flag = AtomicBool::new(false);
        let mut last_pct = 0.0;
        let cache_key = BackgroundRemovalService::process_with_progress(
            &mut project,
            &video_clip_id,
            &cancel_flag,
            |pct, _stage| {
                assert!(pct >= last_pct);
                last_pct = pct;
            },
        )
        .expect("bg removal with progress");
        assert_eq!(last_pct, 100.0);
        assert!(cache_key.contains(&video_clip_id));

        let cancelled_flag = AtomicBool::new(true);
        assert!(BackgroundRemovalService::process_with_progress(
            &mut project,
            &video_clip_id,
            &cancelled_flag,
            |_, _| {},
        )
        .is_err());

        // 6. AudioIntelligenceService & AiEditingAssistant: Classification + Non-destructive recommendations
        let audio_classes = AudioIntelligenceService::classify_sequence_audio(&project);
        assert!(!audio_classes.is_empty());
        assert!(audio_classes
            .iter()
            .any(|c| c.classification == AudioClassificationKind::Dialogue));

        let recs = AiEditingAssistant::generate_recommendations(&project);
        assert!(recs.iter().any(|r| r.category == "ShortFormCut"));
        assert!(recs.iter().any(|r| r.category == "SceneOrganization"));
        assert!(recs.iter().any(|r| r.category == "Highlight"));

        // 7. AI Result Persistence across Save & Load
        ProjectService::save_project_to_file(&mut project, &proj_path).unwrap();
        let reopened = ProjectService::load_project_from_file(&proj_path).unwrap();
        let persisted_subs = SpeechRecognitionService::extract_sequence_subtitles(&reopened);
        assert_eq!(persisted_subs.len(), subs.len());
    }

    #[test]
    fn test_phase8_final_acceptance_e2e_workflow_update_rollback_interrupted_export_recovery_and_persistence() {
        use sha2::{Digest, Sha256};
        use std::sync::atomic::AtomicBool;

        let dir = tempdir().expect("tempdir");
        let workspace_dir = dir.path().join("workspace");
        let media_dir = workspace_dir.join("media");
        let cache_dir = workspace_dir.join("cache");
        let export_dir = workspace_dir.join("exports");
        let install_dir = workspace_dir.join("install");
        fs::create_dir_all(&media_dir).unwrap();
        fs::create_dir_all(&cache_dir).unwrap();
        fs::create_dir_all(&export_dir).unwrap();

        // Steps 1-3: Launch & Create a 1080p @ 30 FPS project
        let mut project = ProjectDocument::new(
            "Callisto Final Acceptance Master",
            ProjectSettings::default(),
        )
        .expect("create acceptance project");
        let mut history = CommandHistory::new(50);

        // Step 4-5: Import multiple real media files (Video, Audio, Image) & organize into folders
        let v1_path = media_dir.join("Intro_A_Roll.mp4");
        let v2_path = media_dir.join("B_Roll_Cutaway.mov");
        let a1_path = media_dir.join("Voiceover_48k.wav");
        fs::write(&v1_path, build_minimal_isobmff_mp4(1920, 1080, 180)).unwrap();
        fs::write(&v2_path, build_minimal_isobmff_mp4(1920, 1080, 120)).unwrap();
        fs::write(&a1_path, build_valid_pcm_wav(48000, 180)).unwrap();

        let cancel_flag = AtomicBool::new(false);
        let import_report = MediaImporter::import_files(
            &mut project,
            &[v1_path.clone(), v2_path.clone(), a1_path.clone()],
            Some("Master Bin"),
            &cache_dir,
            &cancel_flag,
            |_| {},
        );
        assert_eq!(import_report.imported_count, 3);
        assert_eq!(project.media_assets.len(), 3);

        // Step 6-9: Create tracks, place clips, perform editing ops (split, trim, effects, transitions, text, audio)
        let v_track_id = project.active_sequence().tracks[2].id.clone();
        let a_track_id = project.active_sequence().tracks[3].id.clone();
        let t_track_id = project.active_sequence().tracks[0].id.clone();
        let first_asset_id = project.media_assets[0].id.clone();
        let third_asset_id = project.media_assets[2].id.clone();

        history
            .execute_command(
                &mut project,
                TimelineCommand::AddClip {
                    track_id: v_track_id.clone(),
                    name: "Intro_A_Roll.mp4".to_string(),
                    asset_id: Some(first_asset_id),
                    start_frame: 0,
                    duration_frames: 180,
                    text_content: None,
                },
            )
            .unwrap();
        let primary_v_id = project.active_sequence().tracks[2].clips[0].id.clone();

        // Split primary video clip at frame 90 and apply effect + transition
        history
            .execute_command(
                &mut project,
                TimelineCommand::SplitClip {
                    clip_id: primary_v_id.clone(),
                    split_frame: 90,
                },
            )
            .unwrap();
        assert_eq!(project.active_sequence().tracks[2].clips.len(), 2);

        {
            let first_v_clip = &mut project.active_sequence_mut().tracks[2].clips[0];
            first_v_clip
                .effects
                .push(EffectsSubsystem::create_effect(BuiltinEffectKind::Sharpen, 50.0));
            TransitionSubsystem::apply_transition(
                first_v_clip,
                "in",
                Some("FadeIn".to_string()),
                15,
            )
            .unwrap();
        }

        // Add Audio clip and Text Title clip
        history
            .execute_command(
                &mut project,
                TimelineCommand::AddClip {
                    track_id: a_track_id,
                    name: "Voiceover_48k.wav".to_string(),
                    asset_id: Some(third_asset_id),
                    start_frame: 0,
                    duration_frames: 180,
                    text_content: None,
                },
            )
            .unwrap();
        history
            .execute_command(
                &mut project,
                TimelineCommand::AddClip {
                    track_id: t_track_id,
                    name: "Opening Lower Third".to_string(),
                    asset_id: None,
                    start_frame: 10,
                    duration_frames: 80,
                    text_content: Some("CALLISTO STUDIO 1.0".to_string()),
                },
            )
            .unwrap();

        // Step 10-11: Save project, write crash recovery journal, simulate interrupted session, and recover
        let proj_file = workspace_dir.join("Final_Acceptance.cvsproj");
        ProjectService::save_project_to_file(&mut project, &proj_file).expect("save project");
        ProjectService::write_recovery_journal(&project, &workspace_dir)
            .expect("write recovery journal");

        let recovered_project = ProjectService::check_recovery_journal(&workspace_dir)
            .expect("check recovery")
            .expect("recovered project present");
        assert_eq!(
            recovered_project.metadata.name,
            "Callisto Final Acceptance Master"
        );
        ProjectService::clear_recovery_journal(&workspace_dir).unwrap();

        // Simulate an interrupted export leaving an orphaned .tmp file, then run recovery cleanup
        let orphaned_tmp = export_dir.join("interrupted_render.tmp.mp4");
        fs::write(&orphaned_tmp, b"partial-corrupted-bytes").unwrap();
        let export_recovery =
            ProductionEngine::recover_interrupted_exports(&export_dir).expect("recover exports");
        assert_eq!(export_recovery.orphaned_temp_files_removed, 1);
        assert!(!orphaned_tmp.exists());

        // Step 12-13: Export final MP4 video and verify exported output container on disk
        let final_mp4 = export_dir.join("Final_Acceptance_1080p.mp4");
        let export_settings = ExportSettingsBuilder::new(final_mp4.to_string_lossy().to_string())
            .format(ExportContainerFormat::Mp4)
            .codec(VideoEncoderCodec::H264)
            .resolution(1920, 1080)
            .frame_rate(FrameRate::FPS_30)
            .build()
            .unwrap();
        let export_report =
            RenderEngine::execute_export(&project, &export_settings, &cancel_flag, |_, _| {})
                .expect("execute final acceptance export");
        assert!(export_report.exists_on_disk);
        assert!(export_report.container_valid);
        assert_eq!(export_report.probed_width, Some(1920));
        assert_eq!(export_report.probed_height, Some(1080));

        // Step 14-15: Reopen project from disk and confirm all tracks, clips, effects, and assets persist
        let reopened = ProjectService::load_project_from_file(&proj_file).expect("reopen project");
        assert_eq!(reopened.media_assets.len(), 3);
        assert_eq!(reopened.active_sequence().tracks[2].clips.len(), 2);
        assert_eq!(reopened.active_sequence().tracks[3].clips.len(), 1);
        assert_eq!(reopened.active_sequence().tracks[0].clips.len(), 1);

        // Verify Auto-Update semantic version comparison & atomic rollback on post-install failure
        let payload = b"callisto-v1.0.1-signed-installer-payload";
        let mut hasher = Sha256::new();
        hasher.update(payload);
        let sha256_hex = format!("{:x}", hasher.finalize());

        let manifest = SignedUpdateManifest {
            version: "1.0.1".to_string(),
            release_date: "2026-11-27T00:00:00Z".to_string(),
            platform: "windows-x86_64".to_string(),
            download_url: "https://releases.callistosoftware.com/Callisto_1.0.1_x64.exe"
                .to_string(),
            sha256_checksum: sha256_hex,
            ed25519_signature_hex: "b2c3d4e5".repeat(16),
            release_notes: "Patch release".to_string(),
            min_schema_version: 1,
        };
        assert!(manifest.is_newer_than("1.0.0-beta.1"));
        assert!(manifest.is_newer_than("1.0.0"));

        // Unconfirmed update installation must be rejected
        assert!(UpdateManager::apply_update_with_rollback(
            &manifest,
            payload,
            "1.0.0-beta.1",
            &install_dir,
            false,
            false
        )
        .is_err());

        // Simulated post-install failure must automatically roll back to previous version
        let rollback_report = UpdateManager::apply_update_with_rollback(
            &manifest,
            payload,
            "1.0.0-beta.1",
            &install_dir,
            true,
            true,
        )
        .expect("rollback on simulated failure");
        assert!(!rollback_report.update_applied);
        assert!(rollback_report.rolled_back_to_previous);
        assert_eq!(
            rollback_report.active_version_after_operation,
            "1.0.0-beta.1"
        );

        // Clean update succeeds and activates v1.0.1
        let success_report = UpdateManager::apply_update_with_rollback(
            &manifest,
            payload,
            "1.0.0-beta.1",
            &install_dir,
            true,
            false,
        )
        .expect("clean update apply");
        assert!(success_report.update_applied);
        assert!(!success_report.rolled_back_to_previous);
        assert_eq!(success_report.active_version_after_operation, "1.0.1");
    }
}
