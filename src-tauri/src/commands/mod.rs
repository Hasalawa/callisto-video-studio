use crate::state::AppState;
use callisto_core::{
    build_minimal_isobmff_mp4, build_valid_pcm_wav, AiEngine, AspectRatio, BackupInfo, Clip,
    CompiledRenderPlan, EvaluatedClipState, ExportContainerFormat, ExportSettings,
    ExportValidationReport, FrameRate, HardwareEncodingCapabilities, HighlightSuggestion,
    MediaAsset, MissingMediaReport, ProductionEngine, ProductionReadinessReport, ProjectDocument,
    ProjectService, ProjectSettings, RenderEngine, SceneCutBoundary, SilenceInterval,
    SignedUpdateManifest, TextOverlayStyle, Track, TrackKind, TransitionSpec, VideoEncoderCodec,
    CALLISTO_APP_VERSION,
};
use callisto_db::{
    CacheCleanupReport, CacheStats, ExportJobRecord, RecentProjectRecord, UserPreferences,
};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::State;
use uuid::Uuid;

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

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateProjectRequest {
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub fps_num: u32,
    pub fps_den: u32,
    pub aspect_num: u32,
    pub aspect_den: u32,
    pub save_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaveProjectResponse {
    pub project: ProjectDocument,
    pub saved_path: String,
    pub saved_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AddClipRequest {
    pub project: ProjectDocument,
    pub track_id: String,
    pub name: String,
    pub asset_id: Option<String>,
    pub start_frame: i64,
    pub duration_frames: i64,
    pub text_content: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnqueueExportRequest {
    pub project: Option<ProjectDocument>,
    pub project_id: String,
    pub output_path: String,
    pub format: String,
    pub codec: String,
    pub width: u32,
    pub height: u32,
    pub fps_num: u32,
    pub fps_den: u32,
    pub bitrate_kbps: u32,
    #[serde(default = "default_audio_bitrate")]
    pub audio_bitrate_kbps: u32,
    #[serde(default = "default_quality_preset")]
    pub quality_preset: String,
    #[serde(default = "default_true")]
    pub use_hardware_encoding: bool,
    #[serde(default = "default_true")]
    pub overwrite_existing: bool,
}

fn default_audio_bitrate() -> u32 {
    192
}
fn default_quality_preset() -> String {
    "High".to_string()
}
fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecuteExportResponse {
    pub job: ExportJobRecord,
    pub validation: ExportValidationReport,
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
pub fn create_project(
    state: State<'_, AppState>,
    request: CreateProjectRequest,
) -> Result<ProjectDocument, String> {
    let frame_rate = FrameRate::new(request.fps_num, request.fps_den).map_err(|e| e.to_string())?;
    let settings = ProjectSettings {
        width: request.width,
        height: request.height,
        frame_rate,
        aspect_ratio: AspectRatio {
            num: request.aspect_num.max(1),
            den: request.aspect_den.max(1),
        },
        ..ProjectSettings::default()
    };

    let mut project = ProjectDocument::new(&request.name, settings).map_err(|e| e.to_string())?;

    // Seed a helpful starter title clip on Text 1 and a primary video placeholder clip on Video 1
    // so the user can immediately scrub, preview, split, and inspect non-destructive edits.
    let fps_base = frame_rate.timecode_base();
    if let Ok(title_clip) = Clip::new(
        "Opening Title Overlay",
        None,
        0,
        fps_base * 6,
        Some(TextOverlayStyle {
            content: request.name.clone(),
            ..TextOverlayStyle::default()
        }),
    ) {
        project.active_sequence_mut().tracks[0]
            .clips
            .push(title_clip);
    }

    let target_path = if let Some(custom_path) = request.save_path {
        PathBuf::from(custom_path)
    } else {
        let safe_name: String = request
            .name
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
            .collect();
        state
            .default_projects_dir
            .join(format!("{}.cvsproj", safe_name))
    };

    ProjectService::save_project_to_file(&mut project, &target_path).map_err(|e| e.to_string())?;
    state
        .db
        .index_project(&project, &target_path.to_string_lossy())
        .map_err(|e| e.to_string())?;

    tracing::info!(
        "Created new project '{}' at {}",
        project.metadata.name,
        target_path.display()
    );
    Ok(project)
}

#[tauri::command]
pub fn open_project(state: State<'_, AppState>, path: String) -> Result<ProjectDocument, String> {
    let file_path = PathBuf::from(&path);
    let project = ProjectService::load_project_from_file(&file_path).map_err(|e| e.to_string())?;
    state
        .db
        .index_project(&project, &path)
        .map_err(|e| e.to_string())?;
    tracing::info!("Opened project '{}' from {}", project.metadata.name, path);
    Ok(project)
}

#[tauri::command]
pub fn save_project(
    state: State<'_, AppState>,
    mut project: ProjectDocument,
    path: Option<String>,
) -> Result<SaveProjectResponse, String> {
    let resolved_path = if let Some(p) = path {
        PathBuf::from(p)
    } else if let Some(existing) = &project.metadata.file_path {
        PathBuf::from(existing)
    } else {
        let safe_name: String = project
            .metadata
            .name
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
            .collect();
        state
            .default_projects_dir
            .join(format!("{}.cvsproj", safe_name))
    };

    ProjectService::save_project_to_file(&mut project, &resolved_path)
        .map_err(|e| e.to_string())?;
    let path_str = resolved_path.to_string_lossy().to_string();
    state
        .db
        .index_project(&project, &path_str)
        .map_err(|e| e.to_string())?;
    let _ = ProjectService::clear_recovery_journal(&state.app_data_dir);

    Ok(SaveProjectResponse {
        saved_at: project.metadata.updated_at.to_rfc3339(),
        saved_path: path_str,
        project,
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateProjectSettingsRequest {
    pub project: ProjectDocument,
    pub width: u32,
    pub height: u32,
    pub fps_num: u32,
    pub fps_den: u32,
    pub aspect_num: u32,
    pub aspect_den: u32,
    pub autosave_interval_secs: u32,
}

#[tauri::command]
pub fn update_project_settings(
    state: State<'_, AppState>,
    request: UpdateProjectSettingsRequest,
) -> Result<ProjectDocument, String> {
    let mut project = request.project;
    let frame_rate = FrameRate::new(request.fps_num, request.fps_den).map_err(|e| e.to_string())?;
    let new_settings = ProjectSettings {
        width: request.width,
        height: request.height,
        frame_rate,
        aspect_ratio: AspectRatio {
            num: request.aspect_num.max(1),
            den: request.aspect_den.max(1),
        },
        autosave_interval_secs: request.autosave_interval_secs.max(15),
        ..project.settings.clone()
    };

    project
        .update_project_settings(new_settings)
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
pub fn autosave_recovery_checkpoint(
    state: State<'_, AppState>,
    project: ProjectDocument,
) -> Result<BackupInfo, String> {
    ProjectService::write_recovery_journal(&project, &state.app_data_dir)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn check_crash_recovery(
    state: State<'_, AppState>,
) -> Result<Option<ProjectDocument>, String> {
    ProjectService::check_recovery_journal(&state.app_data_dir).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn dismiss_crash_recovery(state: State<'_, AppState>) -> Result<(), String> {
    ProjectService::clear_recovery_journal(&state.app_data_dir).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_backup_snapshots(state: State<'_, AppState>) -> Result<Vec<BackupInfo>, String> {
    ProjectService::list_backup_snapshots(&state.app_data_dir).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_backup_snapshot(
    state: State<'_, AppState>,
    project: ProjectDocument,
) -> Result<BackupInfo, String> {
    let info =
        ProjectService::create_backup_snapshot(&project, &state.app_data_dir, "snapshot")
            .map_err(|e| e.to_string())?;
    let _ = state.db.increment_backup_count(&project.metadata.id);
    Ok(info)
}

#[tauri::command]
pub fn list_recent_projects(state: State<'_, AppState>) -> Result<Vec<RecentProjectRecord>, String> {
    state
        .db
        .list_recent_projects(25)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn rename_project(
    state: State<'_, AppState>,
    mut project: ProjectDocument,
    new_name: String,
) -> Result<ProjectDocument, String> {
    let trimmed = new_name.trim().to_string();
    if trimmed.is_empty() {
        return Err("Project name cannot be empty".to_string());
    }
    project.metadata.name = trimmed;
    project.metadata.updated_at = Utc::now();
    if let Some(existing_path) = project.metadata.file_path.clone() {
        let p = PathBuf::from(&existing_path);
        ProjectService::save_project_to_file(&mut project, &p).map_err(|e| e.to_string())?;
        state
            .db
            .index_project(&project, &existing_path)
            .map_err(|e| e.to_string())?;
    }
    Ok(project)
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
    let proj_dir = project
        .metadata
        .file_path
        .as_ref()
        .and_then(|p| Path::new(p).parent().map(|d| d.to_path_buf()));
    let fps_base = project.settings.frame_rate.timecode_base();
    let mut asset = MediaAsset::from_path(Path::new(&file_path), proj_dir.as_deref(), fps_base)
        .map_err(|e| e.to_string())?;

    // Automatically generate physical PNG thumbnail in cache directory and record in SQLite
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

    // If project proxy mode is enabled, generate proxy automatically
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

#[tauri::command]
pub fn get_cache_statistics(state: State<'_, AppState>) -> Result<CacheStats, String> {
    state.db.get_cache_stats().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn add_timeline_track(
    mut project: ProjectDocument,
    track_kind: TrackKind,
    name: Option<String>,
) -> Result<ProjectDocument, String> {
    let seq = project.active_sequence_mut();
    let index = seq.tracks.len();
    let default_name = name.unwrap_or_else(|| format!("{:?} {}", track_kind, index + 1));
    let track = Track::new(default_name, track_kind, index);
    seq.tracks.push(track);
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn add_timeline_clip(request: AddClipRequest) -> Result<ProjectDocument, String> {
    let mut project = request.project;
    let text_style = request.text_content.map(|content| TextOverlayStyle {
        content,
        ..TextOverlayStyle::default()
    });

    let clip = Clip::new(
        request.name,
        request.asset_id,
        request.start_frame,
        request.duration_frames,
        text_style,
    )
    .map_err(|e| e.to_string())?;

    let seq = project.active_sequence_mut();
    let track = seq
        .tracks
        .iter_mut()
        .find(|t| t.id == request.track_id)
        .ok_or_else(|| format!("Track '{}' not found", request.track_id))?;

    if track.locked {
        return Err(format!("Track '{}' is locked", track.name));
    }

    track.clips.push(clip);
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn split_timeline_clip(
    mut project: ProjectDocument,
    clip_id: String,
    split_frame: i64,
) -> Result<ProjectDocument, String> {
    project
        .active_sequence_mut()
        .split_clip(&clip_id, split_frame)
        .map_err(|e| e.to_string())?;
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn move_timeline_clip(
    mut project: ProjectDocument,
    clip_id: String,
    target_track_id: Option<String>,
    new_start_frame: i64,
) -> Result<ProjectDocument, String> {
    project
        .active_sequence_mut()
        .move_clip(&clip_id, target_track_id.as_deref(), new_start_frame)
        .map_err(|e| e.to_string())?;
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn trim_timeline_clip(
    mut project: ProjectDocument,
    clip_id: String,
    new_start_frame: i64,
    new_duration_frames: i64,
) -> Result<ProjectDocument, String> {
    project
        .active_sequence_mut()
        .trim_clip(&clip_id, new_start_frame, new_duration_frames)
        .map_err(|e| e.to_string())?;
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn slip_timeline_clip(
    mut project: ProjectDocument,
    clip_id: String,
    delta_frames: i64,
) -> Result<ProjectDocument, String> {
    project
        .active_sequence_mut()
        .slip_clip(&clip_id, delta_frames, None)
        .map_err(|e| e.to_string())?;
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn roll_edit_timeline_clips(
    mut project: ProjectDocument,
    left_clip_id: String,
    right_clip_id: String,
    delta_frames: i64,
) -> Result<ProjectDocument, String> {
    project
        .active_sequence_mut()
        .roll_edit_clips(&left_clip_id, &right_clip_id, delta_frames)
        .map_err(|e| e.to_string())?;
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn ripple_delete_timeline_clip(
    mut project: ProjectDocument,
    clip_id: String,
) -> Result<ProjectDocument, String> {
    project
        .active_sequence_mut()
        .ripple_delete_clip(&clip_id)
        .map_err(|e| e.to_string())?;
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn group_timeline_clips(
    mut project: ProjectDocument,
    clip_ids: Vec<String>,
) -> Result<ProjectDocument, String> {
    project
        .active_sequence_mut()
        .group_clips(&clip_ids)
        .map_err(|e| e.to_string())?;
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn ungroup_timeline_clips(
    mut project: ProjectDocument,
    group_id: String,
) -> Result<ProjectDocument, String> {
    project.active_sequence_mut().ungroup_clips(&group_id);
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn add_timeline_marker(
    mut project: ProjectDocument,
    frame: i64,
    label: String,
    color_hex: Option<String>,
) -> Result<ProjectDocument, String> {
    let color = color_hex.unwrap_or_else(|| "#f59e0b".to_string());
    project.active_sequence_mut().add_marker(frame, label, color);
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn evaluate_sequence_frame(
    project: ProjectDocument,
    timeline_frame: i64,
) -> Result<Vec<EvaluatedClipState>, String> {
    Ok(project.active_sequence().evaluate_frame(timeline_frame))
}

#[tauri::command]
pub fn upsert_clip_keyframe(
    mut project: ProjectDocument,
    clip_id: String,
    property: String,
    frame_offset: i64,
    value: f64,
    interpolation: String,
) -> Result<ProjectDocument, String> {
    {
        let clip = project
            .active_sequence_mut()
            .find_clip_mut(&clip_id)
            .map_err(|e| e.to_string())?;
        clip.upsert_keyframe(property, frame_offset, value, interpolation);
    }
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn remove_clip_keyframe(
    mut project: ProjectDocument,
    clip_id: String,
    keyframe_id: String,
) -> Result<ProjectDocument, String> {
    {
        let clip = project
            .active_sequence_mut()
            .find_clip_mut(&clip_id)
            .map_err(|e| e.to_string())?;
        clip.remove_keyframe(&keyframe_id);
    }
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn set_clip_transition(
    mut project: ProjectDocument,
    clip_id: String,
    edge: String,
    transition_type: Option<String>,
    duration_frames: i64,
) -> Result<ProjectDocument, String> {
    {
        let clip = project
            .active_sequence_mut()
            .find_clip_mut(&clip_id)
            .map_err(|e| e.to_string())?;
        let spec = transition_type.map(|t| TransitionSpec {
            transition_type: t,
            duration_frames: duration_frames.max(1),
        });
        if edge.eq_ignore_ascii_case("in") {
            clip.transition_in = spec;
        } else {
            clip.transition_out = spec;
        }
    }
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn create_nested_sequence(
    mut project: ProjectDocument,
    clip_ids: Vec<String>,
    name: String,
) -> Result<ProjectDocument, String> {
    project
        .create_nested_sequence(&clip_ids, name)
        .map_err(|e| e.to_string())?;
    Ok(project)
}

#[tauri::command]
pub fn switch_active_sequence(
    mut project: ProjectDocument,
    sequence_id: String,
) -> Result<ProjectDocument, String> {
    if !project.sequences.iter().any(|s| s.id == sequence_id) {
        return Err(format!("Sequence '{}' not found", sequence_id));
    }
    project.active_sequence_id = sequence_id;
    Ok(project)
}

#[tauri::command]
pub fn ai_generate_subtitles(
    mut project: ProjectDocument,
    language: String,
) -> Result<ProjectDocument, String> {
    AiEngine::generate_auto_subtitles(&mut project, &language).map_err(|e| e.to_string())?;
    Ok(project)
}

#[tauri::command]
pub fn ai_translate_subtitles(
    mut project: ProjectDocument,
    target_language: String,
) -> Result<ProjectDocument, String> {
    AiEngine::translate_sequence_subtitles(&mut project, &target_language)
        .map_err(|e| e.to_string())?;
    Ok(project)
}

#[tauri::command]
pub fn ai_detect_silence(
    project: ProjectDocument,
    threshold: f32,
    min_duration_frames: i64,
) -> Result<Vec<SilenceInterval>, String> {
    Ok(AiEngine::detect_silence_intervals(
        &project,
        threshold,
        min_duration_frames,
    ))
}

#[tauri::command]
pub fn ai_detect_scenes(
    mut project: ProjectDocument,
    clip_id: String,
    auto_split: bool,
) -> Result<(ProjectDocument, Vec<SceneCutBoundary>), String> {
    let cuts = AiEngine::detect_scenes_and_split(&mut project, &clip_id, auto_split)
        .map_err(|e| e.to_string())?;
    Ok((project, cuts))
}

#[tauri::command]
pub fn ai_remove_background(
    mut project: ProjectDocument,
    clip_id: String,
) -> Result<ProjectDocument, String> {
    AiEngine::apply_ai_background_removal(&mut project, &clip_id).map_err(|e| e.to_string())?;
    Ok(project)
}

#[tauri::command]
pub fn ai_reduce_noise(
    mut project: ProjectDocument,
    clip_id: String,
) -> Result<ProjectDocument, String> {
    AiEngine::apply_ai_noise_reduction(&mut project, &clip_id).map_err(|e| e.to_string())?;
    Ok(project)
}

#[tauri::command]
pub fn ai_text_to_speech(
    state: State<'_, AppState>,
    mut project: ProjectDocument,
    script_text: String,
    voice_profile: String,
    insert_frame: i64,
) -> Result<ProjectDocument, String> {
    let tts_dir = state.app_data_dir.join("ai_tts");
    let mut asset = AiEngine::generate_text_to_speech_clip(
        &mut project,
        &script_text,
        &voice_profile,
        &tts_dir,
        insert_frame,
    )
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

    Ok(project)
}

#[tauri::command]
pub fn ai_suggest_highlights(project: ProjectDocument) -> Result<Vec<HighlightSuggestion>, String> {
    Ok(AiEngine::suggest_smart_highlights(&project))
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
pub fn get_hardware_encoding_capabilities() -> Result<HardwareEncodingCapabilities, String> {
    Ok(HardwareEncodingCapabilities::detect())
}

#[tauri::command]
pub fn compile_render_plan(
    project: ProjectDocument,
    request: EnqueueExportRequest,
) -> Result<CompiledRenderPlan, String> {
    let format = ExportContainerFormat::from_str_name(&request.format).map_err(|e| e.to_string())?;
    let codec = VideoEncoderCodec::from_str_name(&request.codec).map_err(|e| e.to_string())?;
    let frame_rate = FrameRate::new(request.fps_num, request.fps_den).map_err(|e| e.to_string())?;
    let settings = ExportSettings {
        output_path: request.output_path,
        format,
        codec,
        width: request.width,
        height: request.height,
        frame_rate,
        video_bitrate_kbps: request.bitrate_kbps,
        audio_bitrate_kbps: request.audio_bitrate_kbps,
        quality_preset: request.quality_preset,
        use_hardware_encoding: request.use_hardware_encoding,
        overwrite_existing: request.overwrite_existing,
    };
    let hw_caps = HardwareEncodingCapabilities::detect();
    RenderEngine::compile_timeline(&project, &settings, &hw_caps).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn cancel_export_job(state: State<'_, AppState>, job_id: String) -> Result<ExportJobRecord, String> {
    if let Ok(tokens) = state.export_cancel_tokens.lock() {
        if let Some(flag) = tokens.get(&job_id) {
            flag.store(true, Ordering::SeqCst);
        }
    }
    let now = Utc::now().to_rfc3339();
    state
        .db
        .update_export_job_status(
            &job_id,
            "Cancelled",
            0.0,
            Some("Cancelled by user"),
            Some(&now),
        )
        .map_err(|e| e.to_string())?;

    Ok(ExportJobRecord {
        id: job_id,
        project_id: String::new(),
        output_path: String::new(),
        format: String::new(),
        codec: String::new(),
        width: 0,
        height: 0,
        fps_num: 30,
        fps_den: 1,
        bitrate_kbps: 0,
        status: "Cancelled".to_string(),
        progress_pct: 0.0,
        error_message: Some("Cancelled by user".to_string()),
        created_at: now.clone(),
        completed_at: Some(now),
    })
}

#[tauri::command]
pub fn enqueue_export_job(
    state: State<'_, AppState>,
    request: EnqueueExportRequest,
) -> Result<ExportJobRecord, String> {
    let job_id = Uuid::new_v4().to_string();
    let created_at = Utc::now().to_rfc3339();

    let mut record = ExportJobRecord {
        id: job_id.clone(),
        project_id: request.project_id.clone(),
        output_path: request.output_path.clone(),
        format: request.format.clone(),
        codec: request.codec.clone(),
        width: request.width,
        height: request.height,
        fps_num: request.fps_num,
        fps_den: request.fps_den,
        bitrate_kbps: request.bitrate_kbps,
        status: "Rendering".to_string(),
        progress_pct: 5.0,
        error_message: None,
        created_at,
        completed_at: None,
    };

    state
        .db
        .enqueue_export_job(&record)
        .map_err(|e| e.to_string())?;

    let cancel_flag = Arc::new(AtomicBool::new(false));
    if let Ok(mut tokens) = state.export_cancel_tokens.lock() {
        tokens.insert(job_id.clone(), Arc::clone(&cancel_flag));
    }

    let format = ExportContainerFormat::from_str_name(&request.format).map_err(|e| e.to_string())?;
    let codec = VideoEncoderCodec::from_str_name(&request.codec).map_err(|e| e.to_string())?;
    let frame_rate = FrameRate::new(request.fps_num, request.fps_den).map_err(|e| e.to_string())?;
    let settings = ExportSettings {
        output_path: request.output_path.clone(),
        format,
        codec,
        width: request.width,
        height: request.height,
        frame_rate,
        video_bitrate_kbps: request.bitrate_kbps,
        audio_bitrate_kbps: request.audio_bitrate_kbps,
        quality_preset: request.quality_preset,
        use_hardware_encoding: request.use_hardware_encoding,
        overwrite_existing: request.overwrite_existing,
    };

    let project_doc = match request.project {
        Some(p) => p,
        None => ProjectDocument::new(
            "Export Sequence",
            ProjectSettings {
                width: request.width,
                height: request.height,
                frame_rate,
                ..ProjectSettings::default()
            },
        )
        .map_err(|e| e.to_string())?,
    };

    let db_ref = Arc::clone(&state.db);
    let render_result = RenderEngine::execute_export(
        &project_doc,
        &settings,
        &cancel_flag,
        |pct, stage| {
            let _ = db_ref.update_export_job_status(&job_id, stage, pct, None, None);
        },
    );

    if let Ok(mut tokens) = state.export_cancel_tokens.lock() {
        tokens.remove(&job_id);
    }

    let completed_at = Utc::now().to_rfc3339();
    match render_result {
        Ok(report) => {
            let status_msg = format!(
                "Completed ({} · {} KB)",
                report.selected_encoder,
                (report.file_size_bytes / 1024).max(1)
            );
            state
                .db
                .update_export_job_status(&job_id, &status_msg, 100.0, None, Some(&completed_at))
                .map_err(|e| e.to_string())?;
            record.status = status_msg;
            record.progress_pct = 100.0;
            record.completed_at = Some(completed_at);
            Ok(record)
        }
        Err(err) => {
            let err_str = err.to_string();
            let _ = state.db.update_export_job_status(
                &job_id,
                "Failed",
                0.0,
                Some(&err_str),
                Some(&completed_at),
            );
            Err(err_str)
        }
    }
}

#[tauri::command]
pub fn list_export_jobs(
    state: State<'_, AppState>,
    project_id: String,
) -> Result<Vec<ExportJobRecord>, String> {
    state
        .db
        .list_export_jobs(&project_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn clear_application_cache(state: State<'_, AppState>) -> Result<CacheCleanupReport, String> {
    state.db.clear_cache_entries().map_err(|e| e.to_string())
}
