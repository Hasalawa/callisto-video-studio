use crate::state::AppState;
use callisto_core::{
    AspectRatio, BackupInfo, Clip, FrameRate, ProjectDocument, ProjectService, ProjectSettings,
    TextOverlayStyle,
};
use callisto_db::RecentProjectRecord;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::State;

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

fn sanitize_project_filename(raw_name: &str) -> String {
    raw_name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect()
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
        let safe_name = sanitize_project_filename(&request.name);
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
        let safe_name = sanitize_project_filename(&project.metadata.name);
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
    let info = ProjectService::create_backup_snapshot(&project, &state.app_data_dir, "snapshot")
        .map_err(|e| e.to_string())?;
    let _ = state.db.increment_backup_count(&project.metadata.id);
    Ok(info)
}

#[tauri::command]
pub fn list_recent_projects(
    state: State<'_, AppState>,
) -> Result<Vec<RecentProjectRecord>, String> {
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
