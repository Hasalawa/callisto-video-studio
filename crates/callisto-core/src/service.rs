use crate::error::{CallistoError, CallistoResult};
use crate::project::ProjectDocument;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupInfo {
    pub snapshot_path: String,
    pub project_name: String,
    pub created_at: DateTime<Utc>,
    pub size_bytes: u64,
}

pub struct ProjectService;

impl ProjectService {
    /// Validates that a file path is safe and ends with `.cvsproj`.
    pub fn validate_project_path(path: &Path) -> CallistoResult<()> {
        let s = path.to_string_lossy();
        if s.contains('\0') {
            return Err(CallistoError::SecurityViolation(
                "Null byte in project path".to_string(),
            ));
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or_default()
            .to_ascii_lowercase();
        if ext != "cvsproj" {
            return Err(CallistoError::ValidationError(
                "Project file must use the .cvsproj extension".to_string(),
            ));
        }
        Ok(())
    }

    /// Atomically saves a `ProjectDocument` to disk as a formatted `.cvsproj` JSON manifest.
    /// Writes to `<path>.tmp` first, flushes, and renames over `<path>`.
    pub fn save_project_to_file(
        project: &mut ProjectDocument,
        target_path: &Path,
    ) -> CallistoResult<()> {
        Self::validate_project_path(target_path)?;
        project.validate()?;

        if let Some(parent) = target_path.parent() {
            if !parent.as_os_str().is_empty() {
                fs::create_dir_all(parent)?;
            }
        }

        project.metadata.updated_at = Utc::now();
        project.metadata.file_path = Some(target_path.to_string_lossy().to_string());
        project.metadata.dirty = false;

        let serialized = serde_json::to_string_pretty(project)?;
        let tmp_path = PathBuf::from(format!("{}.tmp", target_path.display()));

        {
            let mut tmp_file = fs::File::create(&tmp_path)?;
            tmp_file.write_all(serialized.as_bytes())?;
            tmp_file.sync_all()?;
        }

        fs::rename(&tmp_path, target_path)?;
        Ok(())
    }

    /// Loads a `.cvsproj` file from disk, validates its schema, and checks media asset status.
    pub fn load_project_from_file(path: &Path) -> CallistoResult<ProjectDocument> {
        Self::validate_project_path(path)?;
        if !path.exists() {
            return Err(CallistoError::NotFound(format!(
                "Project file not found: {}",
                path.display()
            )));
        }

        let content = fs::read_to_string(path)?;
        let mut project: ProjectDocument = serde_json::from_str(&content)?;
        project.validate()?;

        project.metadata.file_path = Some(path.to_string_lossy().to_string());
        project.metadata.dirty = false;
        let project_dir = path.parent();
        project.detect_missing_media(project_dir);

        Ok(project)
    }

    /// Creates a timestamped backup snapshot or autosave checkpoint under `<base_dir>/backups/`.
    pub fn create_backup_snapshot(
        project: &ProjectDocument,
        backup_root_dir: &Path,
        prefix: &str,
    ) -> CallistoResult<BackupInfo> {
        project.validate()?;
        let backups_dir = backup_root_dir.join("backups");
        fs::create_dir_all(&backups_dir)?;

        let now = Utc::now();
        let safe_name: String = project
            .metadata
            .name
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
            .collect();
        let filename = format!(
            "{}_{}_{}.cvsproj",
            prefix,
            safe_name,
            now.format("%Y%m%d_%H%M%S_%3f")
        );
        let snapshot_path = backups_dir.join(filename);

        let serialized = serde_json::to_string_pretty(project)?;
        fs::write(&snapshot_path, serialized.as_bytes())?;
        let meta = fs::metadata(&snapshot_path)?;

        Ok(BackupInfo {
            snapshot_path: snapshot_path.to_string_lossy().to_string(),
            project_name: project.metadata.name.clone(),
            created_at: now,
            size_bytes: meta.len(),
        })
    }

    /// Writes a crash-recovery autosave journal file `<backup_root_dir>/recovery/autosave_recovery.cvsproj`.
    /// Whenever a clean manual save occurs, `clear_recovery_journal` removes this file.
    /// If the application crashes or loses power with unsaved edits, `check_recovery_journal`
    /// detects and restores the unsaved project on the next startup.
    pub fn write_recovery_journal(
        project: &ProjectDocument,
        backup_root_dir: &Path,
    ) -> CallistoResult<BackupInfo> {
        project.validate()?;
        let recovery_dir = backup_root_dir.join("recovery");
        fs::create_dir_all(&recovery_dir)?;

        let journal_path = recovery_dir.join("autosave_recovery.cvsproj");
        let tmp_path = recovery_dir.join("autosave_recovery.cvsproj.tmp");
        let serialized = serde_json::to_string_pretty(project)?;

        {
            let mut tmp_file = fs::File::create(&tmp_path)?;
            tmp_file.write_all(serialized.as_bytes())?;
            tmp_file.sync_all()?;
        }
        fs::rename(&tmp_path, &journal_path)?;
        let meta = fs::metadata(&journal_path)?;

        Ok(BackupInfo {
            snapshot_path: journal_path.to_string_lossy().to_string(),
            project_name: project.metadata.name.clone(),
            created_at: Utc::now(),
            size_bytes: meta.len(),
        })
    }

    /// Checks if an unrecovered crash/autosave journal exists from an interrupted session.
    pub fn check_recovery_journal(backup_root_dir: &Path) -> CallistoResult<Option<ProjectDocument>> {
        let journal_path = backup_root_dir
            .join("recovery")
            .join("autosave_recovery.cvsproj");
        if !journal_path.exists() {
            return Ok(None);
        }
        let content = fs::read_to_string(&journal_path)?;
        let mut project: ProjectDocument = serde_json::from_str(&content)?;
        project.validate()?;
        project.metadata.dirty = true;
        Ok(Some(project))
    }

    /// Clears the crash-recovery journal after a clean project save or user dismissal.
    pub fn clear_recovery_journal(backup_root_dir: &Path) -> CallistoResult<()> {
        let journal_path = backup_root_dir
            .join("recovery")
            .join("autosave_recovery.cvsproj");
        if journal_path.exists() {
            fs::remove_file(&journal_path)?;
        }
        Ok(())
    }

    /// Lists all backup snapshots stored under `<backup_root_dir>/backups/` sorted newest first.
    pub fn list_backup_snapshots(backup_root_dir: &Path) -> CallistoResult<Vec<BackupInfo>> {
        let backups_dir = backup_root_dir.join("backups");
        if !backups_dir.exists() {
            return Ok(Vec::new());
        }
        let mut list = Vec::new();
        for entry in fs::read_dir(&backups_dir)? {
            let entry = entry?;
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) == Some("cvsproj") {
                if let Ok(meta) = entry.metadata() {
                    let created_at = meta
                        .modified()
                        .map(DateTime::<Utc>::from)
                        .unwrap_or_else(|_| Utc::now());
                    let file_stem = path
                        .file_stem()
                        .and_then(|s| s.to_str())
                        .unwrap_or("Snapshot")
                        .to_string();
                    list.push(BackupInfo {
                        snapshot_path: path.to_string_lossy().to_string(),
                        project_name: file_stem,
                        created_at,
                        size_bytes: meta.len(),
                    });
                }
            }
        }
        list.sort_by(|a, b| b.created_at.cmp(&a.created_at));
        Ok(list)
    }
}
