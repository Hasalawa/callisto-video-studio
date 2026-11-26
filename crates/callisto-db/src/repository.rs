use crate::migrations::run_migrations;
use callisto_core::ProjectDocument;
use chrono::Utc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::Mutex;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum DbError {
    #[error("SQLite error: {0}")]
    Sqlite(#[from] rusqlite::Error),

    #[error("JSON serialization error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("Database lock poisoned")]
    LockPoisoned,
}

pub type DbResult<T> = Result<T, DbError>;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecentProjectRecord {
    pub id: String,
    pub name: String,
    pub file_path: String,
    pub width: u32,
    pub height: u32,
    pub fps_num: u32,
    pub fps_den: u32,
    pub duration_frames: i64,
    pub last_opened_at: String,
    pub exists_on_disk: bool,
    pub backup_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserPreferences {
    pub theme: String,
    pub autosave_enabled: bool,
    pub autosave_interval_secs: u32,
    pub default_resolution_width: u32,
    pub default_resolution_height: u32,
    pub default_fps_num: u32,
    pub default_fps_den: u32,
    pub max_cache_size_mb: u64,
    pub hardware_acceleration_preferred: bool,
    pub default_playback_quality: String,
    pub snap_enabled_by_default: bool,
}

impl Default for UserPreferences {
    fn default() -> Self {
        Self {
            theme: "callisto-dark".to_string(),
            autosave_enabled: true,
            autosave_interval_secs: 60,
            default_resolution_width: 1920,
            default_resolution_height: 1080,
            default_fps_num: 30,
            default_fps_den: 1,
            max_cache_size_mb: 8192,
            hardware_acceleration_preferred: true,
            default_playback_quality: "Full".to_string(),
            snap_enabled_by_default: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExportJobRecord {
    pub id: String,
    pub project_id: String,
    pub output_path: String,
    pub format: String,
    pub codec: String,
    pub width: u32,
    pub height: u32,
    pub fps_num: u32,
    pub fps_den: u32,
    pub bitrate_kbps: u32,
    pub status: String,
    pub progress_pct: f64,
    pub error_message: Option<String>,
    pub created_at: String,
    pub completed_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CacheCleanupReport {
    pub entries_removed: usize,
    pub bytes_freed: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CacheStats {
    pub total_entries: usize,
    pub total_bytes: u64,
    pub thumbnail_count: usize,
    pub proxy_count: usize,
}

pub struct CallistoDatabase {
    conn: Mutex<Connection>,
}

impl CallistoDatabase {
    pub fn open(db_path: &Path) -> DbResult<Self> {
        if let Some(parent) = db_path.parent() {
            if !parent.as_os_str().is_empty() {
                let _ = std::fs::create_dir_all(parent);
            }
        }
        let mut conn = Connection::open(db_path)?;
        run_migrations(&mut conn)?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn open_in_memory() -> DbResult<Self> {
        let mut conn = Connection::open_in_memory()?;
        run_migrations(&mut conn)?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    /// Indexes or updates a `ProjectDocument` and its sequences, tracks, clips, and media assets inside a single SQLite transaction.
    pub fn index_project(&self, project: &ProjectDocument, file_path: &str) -> DbResult<()> {
        let mut conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let tx = conn.transaction()?;

        let now = Utc::now().to_rfc3339();
        let duration_frames = project.active_sequence().total_duration_frames();

        tx.execute(
            r#"
            INSERT INTO projects (
                id, name, file_path, width, height, fps_num, fps_den,
                aspect_num, aspect_den, duration_frames, last_opened_at,
                created_at, updated_at, backup_count
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13,
                COALESCE((SELECT backup_count FROM projects WHERE id = ?1), 0)
            )
            ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                file_path = excluded.file_path,
                width = excluded.width,
                height = excluded.height,
                fps_num = excluded.fps_num,
                fps_den = excluded.fps_den,
                aspect_num = excluded.aspect_num,
                aspect_den = excluded.aspect_den,
                duration_frames = excluded.duration_frames,
                last_opened_at = excluded.last_opened_at,
                updated_at = excluded.updated_at
            "#,
            params![
                project.metadata.id,
                project.metadata.name,
                file_path,
                project.settings.width,
                project.settings.height,
                project.settings.frame_rate.num,
                project.settings.frame_rate.den,
                project.settings.aspect_ratio.num,
                project.settings.aspect_ratio.den,
                duration_frames,
                now,
                project.metadata.created_at.to_rfc3339(),
                project.metadata.updated_at.to_rfc3339(),
            ],
        )?;

        tx.execute(
            "DELETE FROM media_assets WHERE project_id = ?1",
            params![project.metadata.id],
        )?;

        for asset in &project.media_assets {
            let waveform_json =
                serde_json::to_string(&asset.waveform_peaks).unwrap_or_else(|_| "[]".to_string());
            tx.execute(
                r#"
                INSERT INTO media_assets (
                    id, project_id, name, absolute_path, relative_path, media_kind,
                    duration_frames, width, height, file_size_bytes, fingerprint,
                    is_missing, proxy_path, thumbnail_path, imported_at,
                    codec_name, pixel_format, audio_channels, sample_rate,
                    bitrate_kbps, proxy_status, folder, waveform_json
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23)
                "#,
                params![
                    asset.id,
                    project.metadata.id,
                    asset.name,
                    asset.absolute_path,
                    asset.relative_path,
                    format!("{:?}", asset.media_kind),
                    asset.duration_frames,
                    asset.width,
                    asset.height,
                    asset.file_size_bytes as i64,
                    asset.fingerprint,
                    i32::from(asset.is_missing),
                    asset.proxy_path,
                    asset.thumbnail_path,
                    asset.imported_at.to_rfc3339(),
                    asset.codec_name,
                    asset.pixel_format,
                    asset.audio_channels,
                    asset.sample_rate,
                    asset.bitrate_kbps,
                    format!("{:?}", asset.proxy_status),
                    asset.folder,
                    waveform_json,
                ],
            )?;
        }

        tx.execute(
            "DELETE FROM sequences WHERE project_id = ?1",
            params![project.metadata.id],
        )?;

        for seq in &project.sequences {
            tx.execute(
                r#"
                INSERT INTO sequences (
                    id, project_id, name, width, height, fps_num, fps_den, duration_frames
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
                "#,
                params![
                    seq.id,
                    project.metadata.id,
                    seq.name,
                    seq.width,
                    seq.height,
                    seq.frame_rate.num,
                    seq.frame_rate.den,
                    seq.total_duration_frames(),
                ],
            )?;

            for track in &seq.tracks {
                tx.execute(
                    r#"
                    INSERT INTO tracks (
                        id, sequence_id, name, track_kind, track_index,
                        is_locked, is_muted, is_solo, is_visible, height_px
                    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
                    "#,
                    params![
                        track.id,
                        seq.id,
                        track.name,
                        format!("{:?}", track.kind),
                        track.index as i64,
                        i32::from(track.locked),
                        i32::from(track.muted),
                        i32::from(track.solo),
                        i32::from(track.visible),
                        track.height_px,
                    ],
                )?;

                for clip in &track.clips {
                    let transform_json = serde_json::to_string(&clip.transform)?;
                    let effects_json = serde_json::to_string(&clip.effects)?;
                    let keyframes_json = serde_json::to_string(&clip.keyframes)?;

                    tx.execute(
                        r#"
                        INSERT INTO clips (
                            id, track_id, asset_id, name, start_frame, duration_frames,
                            source_in_frame, source_out_frame, speed,
                            transform_json, effects_json, keyframes_json
                        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
                        "#,
                        params![
                            clip.id,
                            track.id,
                            clip.asset_id,
                            clip.name,
                            clip.start_frame,
                            clip.duration_frames,
                            clip.source_in_frame,
                            clip.source_out_frame,
                            clip.speed,
                            transform_json,
                            effects_json,
                            keyframes_json,
                        ],
                    )?;
                }
            }
        }

        tx.commit()?;
        Ok(())
    }

    pub fn increment_backup_count(&self, project_id: &str) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        conn.execute(
            "UPDATE projects SET backup_count = backup_count + 1 WHERE id = ?1",
            params![project_id],
        )?;
        Ok(())
    }

    pub fn list_recent_projects(&self, limit: usize) -> DbResult<Vec<RecentProjectRecord>> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            r#"
            SELECT id, name, file_path, width, height, fps_num, fps_den,
                   duration_frames, last_opened_at, backup_count
            FROM projects
            ORDER BY last_opened_at DESC
            LIMIT ?1
            "#,
        )?;

        let rows = stmt.query_map(params![limit as i64], |row| {
            let file_path: String = row.get(2)?;
            let exists_on_disk = Path::new(&file_path).exists();
            Ok(RecentProjectRecord {
                id: row.get(0)?,
                name: row.get(1)?,
                file_path,
                width: row.get(3)?,
                height: row.get(4)?,
                fps_num: row.get(5)?,
                fps_den: row.get(6)?,
                duration_frames: row.get(7)?,
                last_opened_at: row.get(8)?,
                exists_on_disk,
                backup_count: row.get(9)?,
            })
        })?;

        let mut records = Vec::new();
        for r in rows {
            records.push(r?);
        }
        Ok(records)
    }

    pub fn get_user_preferences(&self) -> DbResult<UserPreferences> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let result: Result<String, rusqlite::Error> = conn.query_row(
            "SELECT value_json FROM user_preferences WHERE key = 'app_preferences'",
            [],
            |row| row.get(0),
        );

        match result {
            Ok(json_str) => Ok(serde_json::from_str(&json_str)?),
            Err(rusqlite::Error::QueryReturnedNoRows) => {
                drop(conn);
                let defaults = UserPreferences::default();
                self.save_user_preferences(&defaults)?;
                Ok(defaults)
            }
            Err(e) => Err(DbError::Sqlite(e)),
        }
    }

    pub fn save_user_preferences(&self, prefs: &UserPreferences) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let json_str = serde_json::to_string(prefs)?;
        let now = Utc::now().to_rfc3339();
        conn.execute(
            r#"
            INSERT INTO user_preferences (key, value_json, updated_at)
            VALUES ('app_preferences', ?1, ?2)
            ON CONFLICT(key) DO UPDATE SET
                value_json = excluded.value_json,
                updated_at = excluded.updated_at
            "#,
            params![json_str, now],
        )?;
        Ok(())
    }

    pub fn enqueue_export_job(&self, job: &ExportJobRecord) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        conn.execute(
            r#"
            INSERT INTO export_jobs (
                id, project_id, output_path, format, codec, width, height,
                fps_num, fps_den, bitrate_kbps, status, progress_pct,
                error_message, created_at, completed_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
            "#,
            params![
                job.id,
                job.project_id,
                job.output_path,
                job.format,
                job.codec,
                job.width,
                job.height,
                job.fps_num,
                job.fps_den,
                job.bitrate_kbps,
                job.status,
                job.progress_pct,
                job.error_message,
                job.created_at,
                job.completed_at,
            ],
        )?;
        Ok(())
    }

    pub fn update_export_job_status(
        &self,
        job_id: &str,
        status: &str,
        progress_pct: f64,
        error_message: Option<&str>,
        completed_at: Option<&str>,
    ) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        conn.execute(
            r#"
            UPDATE export_jobs
            SET status = ?2,
                progress_pct = ?3,
                error_message = ?4,
                completed_at = COALESCE(?5, completed_at)
            WHERE id = ?1
            "#,
            params![job_id, status, progress_pct, error_message, completed_at],
        )?;
        Ok(())
    }

    pub fn list_export_jobs(&self, project_id: &str) -> DbResult<Vec<ExportJobRecord>> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            r#"
            SELECT id, project_id, output_path, format, codec, width, height,
                   fps_num, fps_den, bitrate_kbps, status, progress_pct,
                   error_message, created_at, completed_at
            FROM export_jobs
            WHERE project_id = ?1
            ORDER BY created_at DESC
            "#,
        )?;

        let rows = stmt.query_map(params![project_id], |row| {
            Ok(ExportJobRecord {
                id: row.get(0)?,
                project_id: row.get(1)?,
                output_path: row.get(2)?,
                format: row.get(3)?,
                codec: row.get(4)?,
                width: row.get(5)?,
                height: row.get(6)?,
                fps_num: row.get(7)?,
                fps_den: row.get(8)?,
                bitrate_kbps: row.get(9)?,
                status: row.get(10)?,
                progress_pct: row.get(11)?,
                error_message: row.get(12)?,
                created_at: row.get(13)?,
                completed_at: row.get(14)?,
            })
        })?;

        let mut list = Vec::new();
        for r in rows {
            list.push(r?);
        }
        Ok(list)
    }

    pub fn record_cache_entry(
        &self,
        id: &str,
        cache_kind: &str,
        source_hash: &str,
        file_path: &str,
        size_bytes: u64,
    ) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let now = Utc::now().to_rfc3339();
        conn.execute(
            r#"
            INSERT INTO cache_entries (id, cache_kind, source_hash, file_path, size_bytes, last_accessed_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6)
            ON CONFLICT(id) DO UPDATE SET
                file_path = excluded.file_path,
                size_bytes = excluded.size_bytes,
                last_accessed_at = excluded.last_accessed_at
            "#,
            params![id, cache_kind, source_hash, file_path, size_bytes as i64, now],
        )?;
        Ok(())
    }

    pub fn get_cache_stats(&self) -> DbResult<CacheStats> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let (total_entries, total_bytes): (i64, i64) = conn.query_row(
            "SELECT COUNT(*), COALESCE(SUM(size_bytes), 0) FROM cache_entries",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )?;
        let thumbnail_count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM cache_entries WHERE cache_kind = 'Thumbnail'",
            [],
            |row| row.get(0),
        )?;
        let proxy_count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM cache_entries WHERE cache_kind = 'Proxy'",
            [],
            |row| row.get(0),
        )?;
        Ok(CacheStats {
            total_entries: total_entries as usize,
            total_bytes: total_bytes as u64,
            thumbnail_count: thumbnail_count as usize,
            proxy_count: proxy_count as usize,
        })
    }

    pub fn clear_cache_entries(&self) -> DbResult<CacheCleanupReport> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let mut stmt = conn.prepare("SELECT file_path FROM cache_entries")?;
        let paths: Vec<String> = stmt
            .query_map([], |row| row.get(0))?
            .filter_map(|r| r.ok())
            .collect();
        for p in paths {
            let _ = std::fs::remove_file(&p);
        }

        let (count, bytes): (i64, i64) = conn.query_row(
            "SELECT COUNT(*), COALESCE(SUM(size_bytes), 0) FROM cache_entries",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )?;
        conn.execute("DELETE FROM cache_entries", [])?;
        Ok(CacheCleanupReport {
            entries_removed: count as usize,
            bytes_freed: bytes as u64,
        })
    }
}
