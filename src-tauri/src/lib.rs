pub mod commands;
pub mod state;

use state::AppState;
use std::path::PathBuf;
use tauri::Manager;

fn resolve_app_storage_dir() -> PathBuf {
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        PathBuf::from(local_app_data).join("CallistoSoftwareSolution").join("CallistoVideoStudio")
    } else if let Ok(home) = std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")) {
        PathBuf::from(home).join(".callisto-video-studio")
    } else {
        std::env::temp_dir().join("callisto-video-studio")
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let _ = tracing_subscriber::fmt()
        .with_env_filter("info,callisto_core=debug,callisto_db=debug")
        .try_init();

    let storage_dir = resolve_app_storage_dir();
    let app_state = AppState::initialize(storage_dir)
        .expect("Failed to initialize Callisto Video Studio application state");

    tauri::Builder::default()
        .manage(app_state)
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_title("Callisto Video Studio — Callisto Software Solution");
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_system_capabilities,
            commands::create_project,
            commands::open_project,
            commands::save_project,
            commands::update_project_settings,
            commands::autosave_recovery_checkpoint,
            commands::check_crash_recovery,
            commands::dismiss_crash_recovery,
            commands::list_backup_snapshots,
            commands::create_backup_snapshot,
            commands::list_recent_projects,
            commands::rename_project,
            commands::detect_missing_media,
            commands::relink_missing_media,
            commands::register_media_asset,
            commands::import_media_batch,
            commands::import_media_folder,
            commands::cancel_media_operation,
            commands::generate_asset_proxy,
            commands::rename_media_asset,
            commands::remove_media_assets,
            commands::create_media_folder_bin,
            commands::recover_project_media_cache,
            commands::organize_media_asset,
            commands::create_sample_media_files,
            commands::get_cache_statistics,
            commands::add_timeline_track,
            commands::delete_timeline_track,
            commands::rename_timeline_track,
            commands::reorder_timeline_track,
            commands::add_timeline_clip,
            commands::insert_timeline_clip_ripple,
            commands::delete_timeline_clip,
            commands::duplicate_timeline_clip,
            commands::split_timeline_clip,
            commands::move_timeline_clip,
            commands::trim_timeline_clip,
            commands::slip_timeline_clip,
            commands::roll_edit_timeline_clips,
            commands::ripple_delete_timeline_clip,
            commands::group_timeline_clips,
            commands::ungroup_timeline_clips,
            commands::add_timeline_marker,
            commands::evaluate_sequence_frame,
            commands::evaluate_composited_sequence_frame,
            commands::reorder_clip_effect,
            commands::upsert_clip_keyframe,
            commands::remove_clip_keyframe,
            commands::set_clip_transition,
            commands::create_nested_sequence,
            commands::switch_active_sequence,
            commands::ai_generate_subtitles,
            commands::ai_translate_subtitles,
            commands::ai_detect_silence,
            commands::ai_detect_scenes,
            commands::ai_remove_background,
            commands::ai_reduce_noise,
            commands::ai_text_to_speech,
            commands::ai_suggest_highlights,
            commands::run_production_readiness_audit,
            commands::verify_signed_update_manifest,
            commands::get_user_preferences,
            commands::save_user_preferences,
            commands::get_hardware_encoding_capabilities,
            commands::compile_render_plan,
            commands::cancel_export_job,
            commands::enqueue_export_job,
            commands::list_export_jobs,
            commands::clear_application_cache,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Callisto Video Studio");
}

#[cfg(test)]
mod tests {
    use super::*;
    use callisto_core::{
        build_minimal_isobmff_mp4, Clip, FrameRate, MediaAsset, ProjectDocument, ProjectService,
        ProjectSettings,
    };
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn test_app_state_persistence_across_restart() {
        let dir = tempdir().expect("tempdir");
        let storage_path = dir.path().join("app_data");
        let project_file = dir.path().join("Persistence_Verify.cvsproj");
        let sample_media = dir.path().join("camera_roll.mp4");
        fs::write(&sample_media, build_minimal_isobmff_mp4(1920, 1080, 120)).unwrap();

        let project_id: String;

        // Session 1: Initialize AppState, create project, import media, split clip, save to disk + SQLite
        {
            let state1 = AppState::initialize(storage_path.clone()).expect("init state 1");
            let mut settings = ProjectSettings::default();
            settings.width = 2560;
            settings.height = 1440;
            settings.frame_rate = FrameRate::FPS_29_97;

            let mut project =
                ProjectDocument::new("Broadcast Master Edit", settings).expect("new project");
            project_id = project.metadata.id.clone();

            let asset =
                MediaAsset::from_path(&sample_media, Some(dir.path()), 30).expect("import asset");
            project.media_assets.push(asset);

            let clip = Clip::new("Camera Roll 01", None, 0, 240, None).unwrap();
            let clip_id = clip.id.clone();
            project.active_sequence_mut().tracks[2].clips.push(clip);
            project
                .active_sequence_mut()
                .split_clip(&clip_id, 90)
                .expect("split clip");

            ProjectService::save_project_to_file(&mut project, &project_file)
                .expect("save .cvsproj");
            state1
                .db
                .index_project(&project, &project_file.to_string_lossy())
                .expect("index in SQLite");
        }

        // Session 2: Simulate application restart by re-opening AppState from the same directory
        {
            let state2 = AppState::initialize(storage_path).expect("init state 2 after restart");
            let recents = state2.db.list_recent_projects(10).expect("list recents");
            assert_eq!(recents.len(), 1);
            assert_eq!(recents[0].id, project_id);
            assert_eq!(recents[0].name, "Broadcast Master Edit");
            assert!(recents[0].exists_on_disk);

            let reopened =
                ProjectService::load_project_from_file(&project_file).expect("reopen .cvsproj");
            assert_eq!(reopened.metadata.id, project_id);
            assert_eq!(reopened.settings.width, 2560);
            assert_eq!(reopened.settings.frame_rate, FrameRate::FPS_29_97);
            assert_eq!(reopened.media_assets.len(), 1);
            assert!(!reopened.media_assets[0].is_missing);
            assert_eq!(reopened.active_sequence().tracks[2].clips.len(), 2);
        }
    }
}
