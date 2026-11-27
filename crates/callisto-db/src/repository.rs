use crate::migrations::run_migrations;
use callisto_core::{
    ProxyReference, ThumbnailReference, WaveformReference, ProjectDocument,
};
use chrono::Utc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;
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

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaFolderRecord {
    pub id: String,
    pub project_id: String,
    pub name: String,
    pub parent_folder: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportJobRecord {
    pub id: String,
    pub project_id: String,
    pub total_files: usize,
    pub imported_files: usize,
    pub duplicate_files: usize,
    pub failed_files: usize,
    pub status: String,
    pub error_message: Option<String>,
    pub created_at: String,
    pub completed_at: Option<String>,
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

        let mut discovered_folders = BTreeSet::new();
        for default_bin in ["Video", "Audio", "Images", "B-Roll", "VFX"] {
            discovered_folders.insert(default_bin.to_string());
        }

        for asset in &project.media_assets {
            discovered_folders.insert(asset.folder.clone());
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

            tx.execute(
                r#"
                INSERT INTO media_metadata (
                    asset_id, container_format, video_codec, audio_codec,
                    pixel_format, duration_secs, width, height,
                    audio_channels, sample_rate, bitrate_kbps
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
                ON CONFLICT(asset_id) DO UPDATE SET
                    container_format = excluded.container_format,
                    video_codec = excluded.video_codec,
                    audio_codec = excluded.audio_codec,
                    pixel_format = excluded.pixel_format,
                    duration_secs = excluded.duration_secs,
                    width = excluded.width,
                    height = excluded.height,
                    audio_channels = excluded.audio_channels,
                    sample_rate = excluded.sample_rate,
                    bitrate_kbps = excluded.bitrate_kbps
                "#,
                params![
                    asset.id,
                    asset.extension,
                    asset.codec_name,
                    if asset.audio_channels.is_some() {
                        Some("pcm_or_aac")
                    } else {
                        None
                    },
                    asset.pixel_format,
                    asset.duration_secs,
                    asset.width,
                    asset.height,
                    asset.audio_channels,
                    asset.sample_rate,
                    asset.bitrate_kbps,
                ],
            )?;
        }

        for folder_name in discovered_folders {
            let folder_id = format!("folder-{}-{}", project.metadata.id, folder_name.to_lowercase());
            tx.execute(
                r#"
                INSERT INTO media_folders (id, project_id, name, parent_folder, created_at)
                VALUES (?1, ?2, ?3, NULL, ?4)
                ON CONFLICT(id) DO NOTHING
                "#,
                params![folder_id, project.metadata.id, folder_name, now],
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
        conn.execute("DELETE FROM thumbnail_references", [])?;
        conn.execute("DELETE FROM waveform_references", [])?;
        conn.execute("DELETE FROM proxy_references", [])?;
        Ok(CacheCleanupReport {
            entries_removed: count as usize,
            bytes_freed: bytes as u64,
        })
    }

    pub fn record_thumbnail_reference(&self, thumb: &ThumbnailReference) -> DbResult<()> {
        let now = Utc::now().to_rfc3339();
        {
            let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
            conn.execute(
                r#"
                INSERT INTO thumbnail_references (
                    id, asset_id, source_fingerprint, size_preset, width, height,
                    file_path, size_bytes, created_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
                ON CONFLICT(id) DO UPDATE SET
                    file_path = excluded.file_path,
                    size_bytes = excluded.size_bytes,
                    created_at = excluded.created_at
                "#,
                params![
                    thumb.id,
                    thumb.asset_id,
                    thumb.source_fingerprint,
                    thumb.size_preset,
                    thumb.width,
                    thumb.height,
                    thumb.file_path,
                    thumb.size_bytes as i64,
                    now,
                ],
            )?;
        }
        self.record_cache_entry(
            &thumb.id,
            "Thumbnail",
            &thumb.source_fingerprint,
            &thumb.file_path,
            thumb.size_bytes,
        )
    }

    pub fn record_waveform_reference(&self, wave: &WaveformReference) -> DbResult<()> {
        let now = Utc::now().to_rfc3339();
        let peaks_json = serde_json::to_string(&wave.peaks)?;
        {
            let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
            conn.execute(
                r#"
                INSERT INTO waveform_references (
                    id, asset_id, source_fingerprint, bucket_count,
                    file_path, peaks_json, size_bytes, created_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
                ON CONFLICT(id) DO UPDATE SET
                    file_path = excluded.file_path,
                    peaks_json = excluded.peaks_json,
                    size_bytes = excluded.size_bytes,
                    created_at = excluded.created_at
                "#,
                params![
                    wave.id,
                    wave.asset_id,
                    wave.source_fingerprint,
                    wave.bucket_count as i64,
                    wave.file_path,
                    peaks_json,
                    wave.size_bytes as i64,
                    now,
                ],
            )?;
        }
        self.record_cache_entry(
            &wave.id,
            "Waveform",
            &wave.source_fingerprint,
            &wave.file_path,
            wave.size_bytes,
        )
    }

    pub fn record_proxy_reference(&self, proxy: &ProxyReference) -> DbResult<()> {
        let now = Utc::now().to_rfc3339();
        {
            let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
            conn.execute(
                r#"
                INSERT INTO proxy_references (
                    id, asset_id, source_fingerprint, quality_preset, width, height,
                    file_path, size_bytes, status, created_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
                ON CONFLICT(id) DO UPDATE SET
                    file_path = excluded.file_path,
                    size_bytes = excluded.size_bytes,
                    status = excluded.status,
                    created_at = excluded.created_at
                "#,
                params![
                    proxy.id,
                    proxy.asset_id,
                    proxy.source_fingerprint,
                    proxy.quality_preset,
                    proxy.width,
                    proxy.height,
                    proxy.file_path,
                    proxy.size_bytes as i64,
                    format!("{:?}", proxy.status),
                    now,
                ],
            )?;
        }
        self.record_cache_entry(
            &proxy.id,
            "Proxy",
            &proxy.source_fingerprint,
            &proxy.file_path,
            proxy.size_bytes,
        )
    }

    pub fn create_media_folder(
        &self,
        project_id: &str,
        name: &str,
        parent_folder: Option<&str>,
    ) -> DbResult<MediaFolderRecord> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let trimmed = name.trim();
        let id = format!("folder-{}-{}", project_id, trimmed.to_lowercase());
        let now = Utc::now().to_rfc3339();
        conn.execute(
            r#"
            INSERT INTO media_folders (id, project_id, name, parent_folder, created_at)
            VALUES (?1, ?2, ?3, ?4, ?5)
            ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                parent_folder = excluded.parent_folder
            "#,
            params![id, project_id, trimmed, parent_folder, now],
        )?;
        Ok(MediaFolderRecord {
            id,
            project_id: project_id.to_string(),
            name: trimmed.to_string(),
            parent_folder: parent_folder.map(|s| s.to_string()),
            created_at: now,
        })
    }

    pub fn list_media_folders(&self, project_id: &str) -> DbResult<Vec<MediaFolderRecord>> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            r#"
            SELECT id, project_id, name, parent_folder, created_at
            FROM media_folders
            WHERE project_id = ?1
            ORDER BY name ASC
            "#,
        )?;
        let rows = stmt.query_map(params![project_id], |row| {
            Ok(MediaFolderRecord {
                id: row.get(0)?,
                project_id: row.get(1)?,
                name: row.get(2)?,
                parent_folder: row.get(3)?,
                created_at: row.get(4)?,
            })
        })?;
        let mut list = Vec::new();
        for r in rows {
            list.push(r?);
        }
        Ok(list)
    }

    pub fn record_import_job(&self, job: &ImportJobRecord) -> DbResult<()> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        conn.execute(
            r#"
            INSERT INTO import_jobs (
                id, project_id, total_files, imported_files, duplicate_files,
                failed_files, status, error_message, created_at, completed_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
            ON CONFLICT(id) DO UPDATE SET
                imported_files = excluded.imported_files,
                duplicate_files = excluded.duplicate_files,
                failed_files = excluded.failed_files,
                status = excluded.status,
                error_message = excluded.error_message,
                completed_at = excluded.completed_at
            "#,
            params![
                job.id,
                job.project_id,
                job.total_files as i64,
                job.imported_files as i64,
                job.duplicate_files as i64,
                job.failed_files as i64,
                job.status,
                job.error_message,
                job.created_at,
                job.completed_at,
            ],
        )?;
        Ok(())
    }

    pub fn list_import_jobs(&self, project_id: &str) -> DbResult<Vec<ImportJobRecord>> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            r#"
            SELECT id, project_id, total_files, imported_files, duplicate_files,
                   failed_files, status, error_message, created_at, completed_at
            FROM import_jobs
            WHERE project_id = ?1
            ORDER BY created_at DESC
            "#,
        )?;
        let rows = stmt.query_map(params![project_id], |row| {
            Ok(ImportJobRecord {
                id: row.get(0)?,
                project_id: row.get(1)?,
                total_files: row.get::<_, i64>(2)? as usize,
                imported_files: row.get::<_, i64>(3)? as usize,
                duplicate_files: row.get::<_, i64>(4)? as usize,
                failed_files: row.get::<_, i64>(5)? as usize,
                status: row.get(6)?,
                error_message: row.get(7)?,
                created_at: row.get(8)?,
                completed_at: row.get(9)?,
            })
        })?;
        let mut list = Vec::new();
        for r in rows {
            list.push(r?);
        }
        Ok(list)
    }

    /// Transitions any interrupted export jobs (stuck in `Running` or `RenderingFrames` from a previous abrupt termination)
    /// to `Failed` with an explanatory recovery message on startup.
    pub fn recover_interrupted_export_jobs(&self) -> DbResult<usize> {
        let conn = self.conn.lock().map_err(|_| DbError::LockPoisoned)?;
        let now = Utc::now().to_rfc3339();
        let affected = conn.execute(
            r#"
            UPDATE export_jobs
            SET status = 'Failed',
                error_message = 'Export interrupted by unexpected application shutdown (recovered on startup)',
                completed_at = ?1
            WHERE status IN ('Running', 'CompilingGraph', 'RenderingFrames', 'MixingAudio', 'EncodingContainer', 'ValidatingOutput')
            "#,
            params![now],
        )?;
        Ok(affected)
    }
}
