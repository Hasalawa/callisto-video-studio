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
            commands::create_backup_snapshot,
            commands::list_recent_projects,
            commands::rename_project,
            commands::detect_missing_media,
            commands::relink_missing_media,
            commands::register_media_asset,
            commands::add_timeline_track,
            commands::add_timeline_clip,
            commands::split_timeline_clip,
            commands::get_user_preferences,
            commands::save_user_preferences,
            commands::enqueue_export_job,
            commands::list_export_jobs,
            commands::clear_application_cache,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Callisto Video Studio");
}
