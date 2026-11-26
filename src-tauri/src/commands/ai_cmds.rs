use crate::state::AppState;
use callisto_core::{
    AiEngine, HighlightSuggestion, ProjectDocument, SceneCutBoundary, SilenceInterval,
};
use tauri::State;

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
