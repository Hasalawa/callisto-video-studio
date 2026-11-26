use crate::state::AppState;
use callisto_core::{
    build_minimal_isobmff_mp4, build_valid_pcm_wav, BatchImportReport, CacheRecoveryReport,
    MediaAsset, MediaCacheService, MediaImporter, MediaKind, MediaValidationService,
    MissingMediaReport, ProjectDocument, ProjectService, ProxyGenerator, ProxyQualityPreset,
    ThumbnailGenerator, ThumbnailSizePreset, WaveformGenerator,
};
use callisto_db::{ImportJobRecord, MediaFolderRecord};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering;
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchImportResponse {
    pub project: ProjectDocument,
    pub report: BatchImportReport,
}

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
    let candidate = Path::new(&file_path);
    let (kind, _ext, size) =
        MediaValidationService::validate_candidate_path(candidate).map_err(|e| e.to_string())?;
    let fingerprint =
        MediaValidationService::compute_fingerprint(candidate, size).map_err(|e| e.to_string())?;

    if let Some(existing) = MediaValidationService::find_duplicate(&project, candidate, &fingerprint) {
        return Err(format!(
            "Duplicate media detected: '{}' is already in the library",
            existing.name
        ));
    }

    let proj_dir = project
        .metadata
        .file_path
        .as_ref()
        .and_then(|p| Path::new(p).parent().map(|d| d.to_path_buf()));
    let fps_base = project.settings.frame_rate.timecode_base();
    let mut asset = MediaAsset::from_path(candidate, proj_dir.as_deref(), fps_base)
        .map_err(|e| e.to_string())?;

    if let Ok(thumb_ref) =
        ThumbnailGenerator::ensure_thumbnail(&mut asset, ThumbnailSizePreset::Small, &state.cache_dir)
    {
        let _ = state.db.record_thumbnail_reference(&thumb_ref);
    }

    if matches!(kind, MediaKind::Audio | MediaKind::Video) {
        if let Ok(wave_ref) = WaveformGenerator::ensure_waveform(&mut asset, 48, &state.cache_dir) {
            let _ = state.db.record_waveform_reference(&wave_ref);
        }
    }

    if project.settings.proxy_enabled && kind != MediaKind::Audio {
        state.media_cancel_token.store(false, Ordering::SeqCst);
        if let Ok(proxy_ref) = ProxyGenerator::generate_proxy_with_options(
            &mut asset,
            ProxyQualityPreset::Half,
            &state.cache_dir,
            &state.media_cancel_token,
            |_, _| {},
        ) {
            let _ = state.db.record_proxy_reference(&proxy_ref);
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
pub fn import_media_batch(
    state: State<'_, AppState>,
    mut project: ProjectDocument,
    file_paths: Vec<String>,
    target_folder: Option<String>,
) -> Result<BatchImportResponse, String> {
    state.media_cancel_token.store(false, Ordering::SeqCst);
    let paths: Vec<PathBuf> = file_paths.iter().map(PathBuf::from).collect();
    let created_at = Utc::now().to_rfc3339();

    let report = MediaImporter::import_files(
        &mut project,
        &paths,
        target_folder.as_deref(),
        &state.cache_dir,
        &state.media_cancel_token,
        |_| {},
    );

    let completed_at = Utc::now().to_rfc3339();
    let _ = state.db.record_import_job(&ImportJobRecord {
        id: report.job_id.clone(),
        project_id: project.metadata.id.clone(),
        total_files: report.total_candidates,
        imported_files: report.imported_count,
        duplicate_files: report.duplicate_count,
        failed_files: report.failed_count,
        status: if report.cancelled {
            "Cancelled".to_string()
        } else {
            "Completed".to_string()
        },
        error_message: None,
        created_at,
        completed_at: Some(completed_at),
    });

    if let Some(existing_path) = project.metadata.file_path.clone() {
        let _ = state.db.index_project(&project, &existing_path);
    }

    Ok(BatchImportResponse { project, report })
}

#[tauri::command]
pub fn import_media_folder(
    state: State<'_, AppState>,
    mut project: ProjectDocument,
    folder_path: String,
    target_folder: Option<String>,
) -> Result<BatchImportResponse, String> {
    state.media_cancel_token.store(false, Ordering::SeqCst);
    let created_at = Utc::now().to_rfc3339();

    let report = MediaImporter::import_folder(
        &mut project,
        Path::new(&folder_path),
        target_folder.as_deref(),
        &state.cache_dir,
        &state.media_cancel_token,
        |_| {},
    )
    .map_err(|e| e.to_string())?;

    let completed_at = Utc::now().to_rfc3339();
    let _ = state.db.record_import_job(&ImportJobRecord {
        id: report.job_id.clone(),
        project_id: project.metadata.id.clone(),
        total_files: report.total_candidates,
        imported_files: report.imported_count,
        duplicate_files: report.duplicate_count,
        failed_files: report.failed_count,
        status: if report.cancelled {
            "Cancelled".to_string()
        } else {
            "Completed".to_string()
        },
        error_message: None,
        created_at,
        completed_at: Some(completed_at),
    });

    if let Some(existing_path) = project.metadata.file_path.clone() {
        let _ = state.db.index_project(&project, &existing_path);
    }

    Ok(BatchImportResponse { project, report })
}

#[tauri::command]
pub fn cancel_media_operation(state: State<'_, AppState>) -> Result<bool, String> {
    state.media_cancel_token.store(true, Ordering::SeqCst);
    Ok(true)
}

#[tauri::command]
pub fn generate_asset_proxy(
    state: State<'_, AppState>,
    mut project: ProjectDocument,
    asset_id: String,
    quality_preset: Option<String>,
) -> Result<ProjectDocument, String> {
    state.media_cancel_token.store(false, Ordering::SeqCst);
    let preset = quality_preset
        .as_deref()
        .map(ProxyQualityPreset::from_str_name)
        .unwrap_or(ProxyQualityPreset::Half);

    let asset = project
        .media_assets
        .iter_mut()
        .find(|a| a.id == asset_id)
        .ok_or_else(|| format!("Media asset '{}' not found", asset_id))?;

    let proxy_ref = ProxyGenerator::generate_proxy_with_options(
        asset,
        preset,
        &state.cache_dir,
        &state.media_cancel_token,
        |_, _| {},
    )
    .map_err(|e| e.to_string())?;

    let _ = state.db.record_proxy_reference(&proxy_ref);

    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    if let Some(existing_path) = project.metadata.file_path.clone() {
        let _ = state.db.index_project(&project, &existing_path);
    }
    Ok(project)
}

#[tauri::command]
pub fn rename_media_asset(
    state: State<'_, AppState>,
    mut project: ProjectDocument,
    asset_id: String,
    new_name: String,
) -> Result<ProjectDocument, String> {
    let asset = project
        .media_assets
        .iter_mut()
        .find(|a| a.id == asset_id)
        .ok_or_else(|| format!("Media asset '{}' not found", asset_id))?;

    asset
        .rename_display_label(new_name)
        .map_err(|e| e.to_string())?;

    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    if let Some(existing_path) = project.metadata.file_path.clone() {
        let _ = state.db.index_project(&project, &existing_path);
    }
    Ok(project)
}

#[tauri::command]
pub fn remove_media_assets(
    state: State<'_, AppState>,
    mut project: ProjectDocument,
    asset_ids: Vec<String>,
) -> Result<ProjectDocument, String> {
    // Non-destructively removes items from library without deleting original user files on disk
    project.remove_media_assets_from_library(&asset_ids);
    if let Some(existing_path) = project.metadata.file_path.clone() {
        let _ = state.db.index_project(&project, &existing_path);
    }
    Ok(project)
}

#[tauri::command]
pub fn create_media_folder_bin(
    state: State<'_, AppState>,
    project_id: String,
    folder_name: String,
) -> Result<MediaFolderRecord, String> {
    let trimmed = folder_name.trim();
    if trimmed.is_empty() {
        return Err("Folder bin name cannot be empty".to_string());
    }
    state
        .db
        .create_media_folder(&project_id, trimmed, None)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn recover_project_media_cache(
    state: State<'_, AppState>,
    mut project: ProjectDocument,
) -> Result<(ProjectDocument, CacheRecoveryReport), String> {
    let report = MediaCacheService::verify_and_recover_project_cache(&mut project, &state.cache_dir)
        .map_err(|e| e.to_string())?;
    Ok((project, report))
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
    let _ = state
        .db
        .create_media_folder(&project.metadata.id, trimmed, None);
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
            if let Ok(thumb_ref) = ThumbnailGenerator::ensure_thumbnail(
                &mut asset,
                ThumbnailSizePreset::Small,
                &state.cache_dir,
            ) {
                let _ = state.db.record_thumbnail_reference(&thumb_ref);
            }
            if matches!(asset.media_kind, MediaKind::Audio | MediaKind::Video) {
                if let Ok(wave_ref) =
                    WaveformGenerator::ensure_waveform(&mut asset, 48, &state.cache_dir)
                {
                    let _ = state.db.record_waveform_reference(&wave_ref);
                }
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
