use crate::state::AppState;
use callisto_core::{
    build_minimal_isobmff_mp4, build_valid_pcm_wav, MediaAsset, MissingMediaReport,
    ProjectDocument, ProjectService,
};
use chrono::Utc;
use std::path::Path;
use tauri::State;

#[tauri::command]
pub fn detect_missing_media(mut project: ProjectDocument) -> Result<Vec<MissingMediaReport>, String> {
    let proj_dir = project
        .metadata
        .file_path
        .as_ref()
        .and_then(|p| Path::new(p).parent().map(|d| d.to_path_buf()));
    Ok(project.detect_missing_media(proj_dir.as_deref()))
}

#[tauri::command]
pub fn relink_missing_media(
    state: State<'_, AppState>,
    mut project: ProjectDocument,
    asset_id: String,
    new_path: String,
) -> Result<ProjectDocument, String> {
    let proj_dir = project
        .metadata
        .file_path
        .as_ref()
        .and_then(|p| Path::new(p).parent().map(|d| d.to_path_buf()));

    project
        .relink_media_asset(&asset_id, Path::new(&new_path), proj_dir.as_deref())
        .map_err(|e| e.to_string())?;

    if let Some(existing_path) = project.metadata.file_path.clone() {
        ProjectService::save_project_to_file(&mut project, Path::new(&existing_path))
            .map_err(|e| e.to_string())?;
        state
            .db
            .index_project(&project, &existing_path)
            .map_err(|e| e.to_string())?;
    }

    Ok(project)
}

#[tauri::command]
pub fn register_media_asset(
    state: State<'_, AppState>,
    mut project: ProjectDocument,
    file_path: String,
) -> Result<ProjectDocument, String> {
    let proj_dir = project
        .metadata
        .file_path
        .as_ref()
        .and_then(|p| Path::new(p).parent().map(|d| d.to_path_buf()));
    let fps_base = project.settings.frame_rate.timecode_base();
    let mut asset = MediaAsset::from_path(Path::new(&file_path), proj_dir.as_deref(), fps_base)
        .map_err(|e| e.to_string())?;

    if let Ok(thumb_path) = asset.ensure_thumbnail(&state.cache_dir) {
        let thumb_size = std::fs::metadata(&thumb_path).map(|m| m.len()).unwrap_or(0);
        let _ = state.db.record_cache_entry(
            &format!("thumb-{}", asset.id),
            "Thumbnail",
            &asset.fingerprint,
            &thumb_path,
            thumb_size,
        );
    }

    if project.settings.proxy_enabled {
        if let Ok((proxy_path, proxy_size)) = asset.generate_proxy(&state.cache_dir) {
            let _ = state.db.record_cache_entry(
                &format!("proxy-{}", asset.id),
                "Proxy",
                &asset.fingerprint,
                &proxy_path,
                proxy_size,
            );
        }
    }

    project.media_assets.push(asset);
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;

    if let Some(existing_path) = project.metadata.file_path.clone() {
        let _ = state.db.index_project(&project, &existing_path);
    }

    Ok(project)
}

#[tauri::command]
pub fn generate_asset_proxy(
    state: State<'_, AppState>,
    mut project: ProjectDocument,
    asset_id: String,
) -> Result<ProjectDocument, String> {
    let asset = project
        .media_assets
        .iter_mut()
        .find(|a| a.id == asset_id)
        .ok_or_else(|| format!("Media asset '{}' not found", asset_id))?;

    let (proxy_path, proxy_size) = asset
        .generate_proxy(&state.cache_dir)
        .map_err(|e| e.to_string())?;

    let _ = state.db.record_cache_entry(
        &format!("proxy-{}", asset.id),
        "Proxy",
        &asset.fingerprint,
        &proxy_path,
        proxy_size,
    );

    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    if let Some(existing_path) = project.metadata.file_path.clone() {
        let _ = state.db.index_project(&project, &existing_path);
    }
    Ok(project)
}

#[tauri::command]
pub fn organize_media_asset(
    state: State<'_, AppState>,
    mut project: ProjectDocument,
    asset_id: String,
    folder: String,
) -> Result<ProjectDocument, String> {
    let trimmed = folder.trim();
    if trimmed.is_empty() {
        return Err("Folder name cannot be empty".to_string());
    }
    let asset = project
        .media_assets
        .iter_mut()
        .find(|a| a.id == asset_id)
        .ok_or_else(|| format!("Media asset '{}' not found", asset_id))?;

    asset.folder = trimmed.to_string();
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    if let Some(existing_path) = project.metadata.file_path.clone() {
        let _ = state.db.index_project(&project, &existing_path);
    }
    Ok(project)
}

#[tauri::command]
pub fn create_sample_media_files(
    state: State<'_, AppState>,
    mut project: ProjectDocument,
) -> Result<ProjectDocument, String> {
    let samples_dir = state.app_data_dir.join("sample_media");
    std::fs::create_dir_all(&samples_dir).map_err(|e| e.to_string())?;

    let video_path = samples_dir.join("Callisto_Studio_Reel_1080p.mp4");
    if !video_path.exists() {
        let mp4_bytes = build_minimal_isobmff_mp4(1920, 1080, 240);
        std::fs::write(&video_path, mp4_bytes).map_err(|e| e.to_string())?;
    }

    let audio_path = samples_dir.join("Callisto_Score_48kHz_Stereo.wav");
    if !audio_path.exists() {
        let wav_bytes = build_valid_pcm_wav(48000, 180);
        std::fs::write(&audio_path, wav_bytes).map_err(|e| e.to_string())?;
    }

    let proj_dir = project
        .metadata
        .file_path
        .as_ref()
        .and_then(|p| Path::new(p).parent().map(|d| d.to_path_buf()));
    let fps_base = project.settings.frame_rate.timecode_base();

    for path in [&video_path, &audio_path] {
        let path_str = path.to_string_lossy().to_string();
        if !project
            .media_assets
            .iter()
            .any(|a| a.absolute_path == path_str)
        {
            let mut asset = MediaAsset::from_path(path, proj_dir.as_deref(), fps_base)
                .map_err(|e| e.to_string())?;
            if let Ok(thumb_path) = asset.ensure_thumbnail(&state.cache_dir) {
                let sz = std::fs::metadata(&thumb_path).map(|m| m.len()).unwrap_or(0);
                let _ = state.db.record_cache_entry(
                    &format!("thumb-{}", asset.id),
                    "Thumbnail",
                    &asset.fingerprint,
                    &thumb_path,
                    sz,
                );
            }
            project.media_assets.push(asset);
        }
    }

    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    if let Some(existing_path) = project.metadata.file_path.clone() {
        let _ = state.db.index_project(&project, &existing_path);
    }
    Ok(project)
}
