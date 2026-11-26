use crate::state::AppState;
use callisto_core::{
    CompiledRenderPlan, ExportContainerFormat, ExportSettingsBuilder, ExportValidationReport,
    FrameRate, HardwareEncodingCapabilities, ProjectDocument, ProjectSettings, RenderEngine,
    VideoEncoderCodec,
};
use callisto_db::ExportJobRecord;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::State;
use uuid::Uuid;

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

#[tauri::command]
pub fn get_hardware_encoding_capabilities() -> Result<HardwareEncodingCapabilities, String> {
    Ok(HardwareEncodingCapabilities::detect())
}

#[tauri::command]
pub fn compile_render_plan(
    project: ProjectDocument,
    request: EnqueueExportRequest,
) -> Result<CompiledRenderPlan, String> {
    let format =
        ExportContainerFormat::from_str_name(&request.format).map_err(|e| e.to_string())?;
    let codec = VideoEncoderCodec::from_str_name(&request.codec).map_err(|e| e.to_string())?;
    let frame_rate = FrameRate::new(request.fps_num, request.fps_den).map_err(|e| e.to_string())?;
    let settings = ExportSettingsBuilder::new(&request.output_path)
        .format(format)
        .codec(codec)
        .resolution(request.width, request.height)
        .frame_rate(frame_rate)
        .bitrates(request.bitrate_kbps, request.audio_bitrate_kbps)
        .quality_preset(request.quality_preset)
        .hardware_encoding(request.use_hardware_encoding)
        .overwrite_existing(request.overwrite_existing)
        .build()
        .map_err(|e| e.to_string())?;

    let hw_caps = HardwareEncodingCapabilities::detect();
    RenderEngine::compile_timeline(&project, &settings, &hw_caps).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn cancel_export_job(
    state: State<'_, AppState>,
    job_id: String,
) -> Result<ExportJobRecord, String> {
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

    let format =
        ExportContainerFormat::from_str_name(&request.format).map_err(|e| e.to_string())?;
    let codec = VideoEncoderCodec::from_str_name(&request.codec).map_err(|e| e.to_string())?;
    let frame_rate = FrameRate::new(request.fps_num, request.fps_den).map_err(|e| e.to_string())?;
    let settings = ExportSettingsBuilder::new(&request.output_path)
        .format(format)
        .codec(codec)
        .resolution(request.width, request.height)
        .frame_rate(frame_rate)
        .bitrates(request.bitrate_kbps, request.audio_bitrate_kbps)
        .quality_preset(request.quality_preset)
        .hardware_encoding(request.use_hardware_encoding)
        .overwrite_existing(request.overwrite_existing)
        .build()
        .map_err(|e| e.to_string())?;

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
