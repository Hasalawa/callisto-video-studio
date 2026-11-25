pub mod error;
pub mod media;
pub mod plugin;
pub mod project;
pub mod service;
pub mod time;
pub mod timeline;

pub use error::{CallistoError, CallistoResult};
pub use media::{MediaAsset, MediaKind, MissingMediaReport};
pub use plugin::{PluginCategory, PluginManifest, PluginPermission};
pub use project::{
    AspectRatio, ProjectDocument, ProjectMetadata, ProjectSettings, CALLISTO_APP_VERSION,
    CURRENT_CVSPROJ_SCHEMA_VERSION,
};
pub use service::{BackupInfo, ProjectService};
pub use time::FrameRate;
pub use timeline::{
    AudioProperties, Clip, ColorGrading, CropRect, EffectInstance, KeyframePoint, Sequence,
    TextOverlayStyle, Track, TrackKind, Transform2D, TransitionSpec,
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
        fs::write(&media_path, b"fake-mp4-header-bytes-for-non-destructive-test")
            .expect("write test media");

        let mut project =
            ProjectDocument::new("Documentary Cut", ProjectSettings::default()).unwrap();
        let asset = MediaAsset::from_path(&media_path, Some(dir.path()), 30).expect("import asset");
        let asset_id = asset.id.clone();
        assert!(!asset.is_missing);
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
}
