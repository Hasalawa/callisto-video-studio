use crate::state::AppState;
use callisto_core::{
    ProductionEngine, ProductionReadinessReport, ProjectDocument, SignedUpdateManifest,
    CALLISTO_APP_VERSION,
};
use callisto_db::{CacheCleanupReport, CacheStats, UserPreferences};
use serde::{Deserialize, Serialize};
use std::process::Command;
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemCapabilities {
    pub app_version: String,
    pub os_platform: String,
    pub os_arch: String,
    #[serde(rename = "cpu_Threads")]
    pub cpu_threads: usize,
    pub ffmpeg_available: bool,
    pub ffmpeg_version: Option<String>,
    pub hardware_acceleration_status: String,
    pub database_path: String,
    pub default_projects_dir: String,
}

fn probe_ffmpeg() -> (bool, Option<String>) {
    match Command::new("ffmpeg").arg("-version").output() {
        Ok(output) if output.status.success() => {
            let text = String::from_utf8_lossy(&output.stdout);
            let first_line = text.lines().next().unwrap_or("ffmpeg detected").to_string();
            (true, Some(first_line))
        }
        _ => (false, None),
    }
}

#[tauri::command]
pub fn get_system_capabilities(state: State<'_, AppState>) -> Result<SystemCapabilities, String> {
    let (ffmpeg_available, ffmpeg_version) = probe_ffmpeg();
    let cpu_threads = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4);

    let hw_status = if ffmpeg_available {
        "FFmpeg detected (Hardware & Software Pipeline Ready)".to_string()
    } else {
        "Software Canvas Pipeline Active (Install FFmpeg on PATH for native H.264/HEVC transcode)"
            .to_string()
    };

    Ok(SystemCapabilities {
        app_version: CALLISTO_APP_VERSION.to_string(),
        os_platform: std::env::consts::OS.to_string(),
        os_arch: std::env::consts::ARCH.to_string(),
        cpu_threads,
        ffmpeg_available,
        ffmpeg_version,
        hardware_acceleration_status: hw_status,
        database_path: state
            .app_data_dir
            .join("callisto_studio.db")
            .to_string_lossy()
            .to_string(),
        default_projects_dir: state.default_projects_dir.to_string_lossy().to_string(),
    })
}

#[tauri::command]
pub fn get_cache_statistics(state: State<'_, AppState>) -> Result<CacheStats, String> {
    state.db.get_cache_stats().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn clear_application_cache(state: State<'_, AppState>) -> Result<CacheCleanupReport, String> {
    state.db.clear_cache_entries().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_user_preferences(state: State<'_, AppState>) -> Result<UserPreferences, String> {
    state.db.get_user_preferences().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn save_user_preferences(
    state: State<'_, AppState>,
    prefs: UserPreferences,
) -> Result<UserPreferences, String> {
    state
        .db
        .save_user_preferences(&prefs)
        .map_err(|e| e.to_string())?;
    Ok(prefs)
}

#[tauri::command]
pub fn run_production_readiness_audit(
    state: State<'_, AppState>,
    project: ProjectDocument,
) -> Result<ProductionReadinessReport, String> {
    let budget_mb = state
        .db
        .get_user_preferences()
        .map(|p| p.max_cache_size_mb)
        .unwrap_or(8192);
    Ok(ProductionEngine::run_production_readiness_audit(
        &project, budget_mb,
    ))
}

#[tauri::command]
pub fn verify_signed_update_manifest(manifest: SignedUpdateManifest) -> Result<bool, String> {
    manifest.verify(None).map_err(|e| e.to_string())
}
