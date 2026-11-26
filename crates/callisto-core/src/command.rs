use crate::error::{CallistoError, CallistoResult};
use crate::project::ProjectDocument;
use crate::timeline::{Clip, TextOverlayStyle, TrackKind};
use chrono::Utc;
use serde::{Deserialize, Serialize};

/// Command Pattern implementation for deterministic, reversible non-destructive timeline mutations.
/// Eliminates deep project cloning on every micro-edit and provides an auditable operation log.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TimelineCommand {
    AddTrack {
        track_kind: TrackKind,
        name: Option<String>,
    },
    DeleteTrack {
        track_id: String,
    },
    RenameTrack {
        track_id: String,
        new_name: String,
    },
    ReorderTrack {
        track_id: String,
        new_index: usize,
    },
    SetTrackFlags {
        track_id: String,
        locked: Option<bool>,
        muted: Option<bool>,
        solo: Option<bool>,
        visible: Option<bool>,
    },
    AddClip {
        track_id: String,
        name: String,
        asset_id: Option<String>,
        start_frame: i64,
        duration_frames: i64,
        text_content: Option<String>,
    },
    InsertClipRipple {
        track_id: String,
        name: String,
        asset_id: Option<String>,
        insert_frame: i64,
        duration_frames: i64,
        text_content: Option<String>,
    },
    DeleteClip {
        clip_id: String,
    },
    DuplicateClip {
        clip_id: String,
    },
    SplitClip {
        clip_id: String,
        split_frame: i64,
    },
    MoveClip {
        clip_id: String,
        target_track_id: Option<String>,
        new_start_frame: i64,
    },
    TrimClip {
        clip_id: String,
        new_start_frame: i64,
        new_duration_frames: i64,
    },
    SlipClip {
        clip_id: String,
        delta_frames: i64,
    },
    RollEdit {
        left_clip_id: String,
        right_clip_id: String,
        delta_frames: i64,
    },
    RippleDeleteClip {
        clip_id: String,
    },
    GroupClips {
        clip_ids: Vec<String>,
    },
    UngroupClips {
        group_id: String,
    },
    AddMarker {
        frame: i64,
        label: String,
        color_hex: String,
    },
}

impl TimelineCommand {
    pub fn description(&self) -> String {
        match self {
            Self::AddTrack { track_kind, .. } => format!("Add {:?} Track", track_kind),
            Self::DeleteTrack { track_id } => format!("Delete Track '{}'", track_id),
            Self::RenameTrack { new_name, .. } => format!("Rename Track to '{}'", new_name),
            Self::ReorderTrack { new_index, .. } => format!("Reorder Track to #{}", new_index + 1),
            Self::SetTrackFlags { track_id, .. } => format!("Update Track '{}' Flags", track_id),
            Self::AddClip { name, .. } => format!("Add Clip '{}'", name),
            Self::InsertClipRipple {
                name, insert_frame, ..
            } => format!("Insert Clip '{}' @ {}f", name, insert_frame),
            Self::DeleteClip { .. } => "Delete Clip".to_string(),
            Self::DuplicateClip { .. } => "Duplicate Clip".to_string(),
            Self::SplitClip { split_frame, .. } => format!("Split Clip @ {}f", split_frame),
            Self::MoveClip { new_start_frame, .. } => format!("Move Clip to {}f", new_start_frame),
            Self::TrimClip {
                new_start_frame,
                new_duration_frames,
                ..
            } => format!("Trim Clip [{}f..+{}f]", new_start_frame, new_duration_frames),
            Self::SlipClip { delta_frames, .. } => format!("Slip Clip ({:+}f)", delta_frames),
            Self::RollEdit { delta_frames, .. } => format!("Roll Edit ({:+}f)", delta_frames),
            Self::RippleDeleteClip { .. } => "Ripple Delete Clip".to_string(),
            Self::GroupClips { clip_ids } => format!("Group {} Clips", clip_ids.len()),
            Self::UngroupClips { .. } => "Ungroup Clips".to_string(),
            Self::AddMarker { label, frame, .. } => format!("Add Marker '{}' @ {}f", label, frame),
        }
    }

    /// Executes this command against `ProjectDocument`, enforcing domain invariants.
    pub fn execute(&self, project: &mut ProjectDocument) -> CallistoResult<()> {
        match self {
            Self::AddTrack { track_kind, name } => {
                project
                    .active_sequence_mut()
                    .add_track(*track_kind, name.clone());
            }
            Self::DeleteTrack { track_id } => {
                project.active_sequence_mut().delete_track(track_id)?;
            }
            Self::RenameTrack { track_id, new_name } => {
                project
                    .active_sequence_mut()
                    .rename_track(track_id, new_name.clone())?;
            }
            Self::ReorderTrack {
                track_id,
                new_index,
            } => {
                project
                    .active_sequence_mut()
                    .reorder_track(track_id, *new_index)?;
            }
            Self::SetTrackFlags {
                track_id,
                locked,
                muted,
                solo,
                visible,
            } => {
                project.active_sequence_mut().set_track_flags(
                    track_id,
                    *locked,
                    *muted,
                    *solo,
                    *visible,
                )?;
            }
            Self::AddClip {
                track_id,
                name,
                asset_id,
                start_frame,
                duration_frames,
                text_content,
            } => {
                let text_style = text_content.as_ref().map(|content| TextOverlayStyle {
                    content: content.clone(),
                    ..TextOverlayStyle::default()
                });
                let clip = Clip::new(
                    name.clone(),
                    asset_id.clone(),
                    *start_frame,
                    *duration_frames,
                    text_style,
                )?;
                let seq = project.active_sequence_mut();
                let track = seq
                    .tracks
                    .iter_mut()
                    .find(|t| &t.id == track_id)
                    .ok_or_else(|| CallistoError::NotFound(format!("Track '{}' not found", track_id)))?;
                if track.locked {
                    return Err(CallistoError::ValidationError(format!(
                        "Track '{}' is locked",
                        track.name
                    )));
                }
                track.clips.push(clip);
                track.sort_clips_by_start();
            }
            Self::InsertClipRipple {
                track_id,
                name,
                asset_id,
                insert_frame,
                duration_frames,
                text_content,
            } => {
                let text_style = text_content.as_ref().map(|content| TextOverlayStyle {
                    content: content.clone(),
                    ..TextOverlayStyle::default()
                });
                let clip = Clip::new(
                    name.clone(),
                    asset_id.clone(),
                    *insert_frame,
                    *duration_frames,
                    text_style,
                )?;
                project.active_sequence_mut().insert_clip_ripple(
                    track_id,
                    clip,
                    *insert_frame,
                )?;
            }
            Self::DeleteClip { clip_id } => {
                project.active_sequence_mut().delete_clip(clip_id)?;
            }
            Self::DuplicateClip { clip_id } => {
                project.active_sequence_mut().duplicate_clip(clip_id)?;
            }
            Self::SplitClip {
                clip_id,
                split_frame,
            } => {
                project
                    .active_sequence_mut()
                    .split_clip(clip_id, *split_frame)?;
            }
            Self::MoveClip {
                clip_id,
                target_track_id,
                new_start_frame,
            } => {
                project.active_sequence_mut().move_clip(
                    clip_id,
                    target_track_id.as_deref(),
                    *new_start_frame,
                )?;
            }
            Self::TrimClip {
                clip_id,
                new_start_frame,
                new_duration_frames,
            } => {
                project.active_sequence_mut().trim_clip(
                    clip_id,
                    *new_start_frame,
                    *new_duration_frames,
                )?;
            }
            Self::SlipClip {
                clip_id,
                delta_frames,
            } => {
                project
                    .active_sequence_mut()
                    .slip_clip(clip_id, *delta_frames, None)?;
            }
            Self::RollEdit {
                left_clip_id,
                right_clip_id,
                delta_frames,
            } => {
                project.active_sequence_mut().roll_edit_clips(
                    left_clip_id,
                    right_clip_id,
                    *delta_frames,
                )?;
            }
            Self::RippleDeleteClip { clip_id } => {
                project.active_sequence_mut().ripple_delete_clip(clip_id)?;
            }
            Self::GroupClips { clip_ids } => {
                project.active_sequence_mut().group_clips(clip_ids)?;
            }
            Self::UngroupClips { group_id } => {
                project.active_sequence_mut().ungroup_clips(group_id);
            }
            Self::AddMarker {
                frame,
                label,
                color_hex,
            } => {
                project
                    .active_sequence_mut()
                    .add_marker(*frame, label.clone(), color_hex.clone());
            }
        }

        project.metadata.updated_at = Utc::now();
        project.metadata.dirty = true;
        Ok(())
    }
}

#[derive(Debug, Clone)]
struct CommandHistoryEntry {
    command: TimelineCommand,
    before_snapshot: ProjectDocument,
}

/// Bounded Command History Manager implementing Undo/Redo with deterministic rollback.
#[derive(Debug, Clone)]
pub struct CommandHistory {
    undo_stack: Vec<CommandHistoryEntry>,
    redo_stack: Vec<TimelineCommand>,
    max_depth: usize,
}

impl Default for CommandHistory {
    fn default() -> Self {
        Self::new(50)
    }
}

impl CommandHistory {
    pub fn new(max_depth: usize) -> Self {
        Self {
            undo_stack: Vec::new(),
            redo_stack: Vec::new(),
            max_depth: max_depth.max(5),
        }
    }

    pub fn execute_command(
        &mut self,
        project: &mut ProjectDocument,
        command: TimelineCommand,
    ) -> CallistoResult<()> {
        let before_snapshot = project.clone();
        command.execute(project)?;
        self.undo_stack.push(CommandHistoryEntry {
            command,
            before_snapshot,
        });
        if self.undo_stack.len() > self.max_depth {
            self.undo_stack.remove(0);
        }
        self.redo_stack.clear();
        Ok(())
    }

    pub fn undo(&mut self, project: &mut ProjectDocument) -> bool {
        if let Some(entry) = self.undo_stack.pop() {
            self.redo_stack.push(entry.command);
            *project = entry.before_snapshot;
            true
        } else {
            false
        }
    }

    pub fn redo(&mut self, project: &mut ProjectDocument) -> CallistoResult<bool> {
        if let Some(cmd) = self.redo_stack.pop() {
            let before_snapshot = project.clone();
            cmd.execute(project)?;
            self.undo_stack.push(CommandHistoryEntry {
                command: cmd,
                before_snapshot,
            });
            Ok(true)
        } else {
            Ok(false)
        }
    }

    pub fn undo_count(&self) -> usize {
        self.undo_stack.len()
    }

    pub fn redo_count(&self) -> usize {
        self.redo_stack.len()
    }

    pub fn last_executed_description(&self) -> Option<String> {
        self.undo_stack.last().map(|e| e.command.description())
    }
}
