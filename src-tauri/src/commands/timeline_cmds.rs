use callisto_core::{
    Clip, CompositedFrameDescriptor, CompositingSubsystem, EffectsSubsystem, EvaluatedClipState,
    KeyframeSubsystem, ProjectDocument, TextOverlayStyle, TrackKind, TransitionSubsystem,
};
use chrono::Utc;
use serde::{Deserialize, Serialize};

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

#[tauri::command]
pub fn add_timeline_track(
    mut project: ProjectDocument,
    track_kind: TrackKind,
    name: Option<String>,
) -> Result<ProjectDocument, String> {
    project.active_sequence_mut().add_track(track_kind, name);
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn delete_timeline_track(
    mut project: ProjectDocument,
    track_id: String,
) -> Result<ProjectDocument, String> {
    project
        .active_sequence_mut()
        .delete_track(&track_id)
        .map_err(|e| e.to_string())?;
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn rename_timeline_track(
    mut project: ProjectDocument,
    track_id: String,
    new_name: String,
) -> Result<ProjectDocument, String> {
    project
        .active_sequence_mut()
        .rename_track(&track_id, new_name)
        .map_err(|e| e.to_string())?;
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn reorder_timeline_track(
    mut project: ProjectDocument,
    track_id: String,
    new_index: usize,
) -> Result<ProjectDocument, String> {
    project
        .active_sequence_mut()
        .reorder_track(&track_id, new_index)
        .map_err(|e| e.to_string())?;
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn insert_timeline_clip_ripple(request: AddClipRequest) -> Result<ProjectDocument, String> {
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

    project
        .active_sequence_mut()
        .insert_clip_ripple(&request.track_id, clip, request.start_frame)
        .map_err(|e| e.to_string())?;
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn delete_timeline_clip(
    mut project: ProjectDocument,
    clip_id: String,
) -> Result<ProjectDocument, String> {
    project
        .active_sequence_mut()
        .delete_clip(&clip_id)
        .map_err(|e| e.to_string())?;
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
}

#[tauri::command]
pub fn duplicate_timeline_clip(
    mut project: ProjectDocument,
    clip_id: String,
) -> Result<ProjectDocument, String> {
    project
        .active_sequence_mut()
        .duplicate_clip(&clip_id)
        .map_err(|e| e.to_string())?;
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
pub fn evaluate_composited_sequence_frame(
    project: ProjectDocument,
    timeline_frame: i64,
    bypass_color_and_effects: bool,
) -> Result<CompositedFrameDescriptor, String> {
    Ok(CompositingSubsystem::evaluate_composited_frame(
        project.active_sequence(),
        timeline_frame,
        bypass_color_and_effects,
    ))
}

#[tauri::command]
pub fn reorder_clip_effect(
    mut project: ProjectDocument,
    clip_id: String,
    effect_id: String,
    new_index: usize,
) -> Result<ProjectDocument, String> {
    {
        let clip = project
            .active_sequence_mut()
            .find_clip_mut(&clip_id)
            .map_err(|e| e.to_string())?;
        EffectsSubsystem::reorder_effect(clip, &effect_id, new_index)
            .map_err(|e| e.to_string())?;
    }
    project.metadata.updated_at = Utc::now();
    project.metadata.dirty = true;
    Ok(project)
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
        KeyframeSubsystem::add_or_update_keyframe(
            clip,
            property,
            frame_offset,
            value,
            interpolation,
        )
        .map_err(|e| e.to_string())?;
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
        TransitionSubsystem::apply_transition(
            clip,
            &edge,
            transition_type,
            duration_frames,
        )
        .map_err(|e| e.to_string())?;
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
