use rusqlite::{Connection, Result as SqlResult};

pub const LATEST_SCHEMA_VERSION: i32 = 3;

const MIGRATION_V1_SQL: &str = r#"
CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    file_path TEXT NOT NULL UNIQUE,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    fps_num INTEGER NOT NULL,
    fps_den INTEGER NOT NULL,
    aspect_num INTEGER NOT NULL,
    aspect_den INTEGER NOT NULL,
    duration_frames INTEGER NOT NULL DEFAULT 0,
    last_opened_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    backup_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS media_assets (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    name TEXT NOT NULL,
    absolute_path TEXT NOT NULL,
    relative_path TEXT,
    media_kind TEXT NOT NULL,
    duration_frames INTEGER NOT NULL,
    width INTEGER,
    height INTEGER,
    file_size_bytes INTEGER NOT NULL,
    fingerprint TEXT NOT NULL,
    is_missing INTEGER NOT NULL DEFAULT 0,
    proxy_path TEXT,
    thumbnail_path TEXT,
    imported_at TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sequences (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    name TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    fps_num INTEGER NOT NULL,
    fps_den INTEGER NOT NULL,
    duration_frames INTEGER NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tracks (
    id TEXT PRIMARY KEY,
    sequence_id TEXT NOT NULL,
    name TEXT NOT NULL,
    track_kind TEXT NOT NULL,
    track_index INTEGER NOT NULL,
    is_locked INTEGER NOT NULL DEFAULT 0,
    is_muted INTEGER NOT NULL DEFAULT 0,
    is_solo INTEGER NOT NULL DEFAULT 0,
    is_visible INTEGER NOT NULL DEFAULT 1,
    height_px INTEGER NOT NULL DEFAULT 64,
    FOREIGN KEY (sequence_id) REFERENCES sequences(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS clips (
    id TEXT PRIMARY KEY,
    track_id TEXT NOT NULL,
    asset_id TEXT,
    name TEXT NOT NULL,
    start_frame INTEGER NOT NULL,
    duration_frames INTEGER NOT NULL,
    source_in_frame INTEGER NOT NULL,
    source_out_frame INTEGER NOT NULL,
    speed REAL NOT NULL DEFAULT 1.0,
    transform_json TEXT NOT NULL,
    effects_json TEXT NOT NULL,
    keyframes_json TEXT NOT NULL,
    FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS export_jobs (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    output_path TEXT NOT NULL,
    format TEXT NOT NULL,
    codec TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    fps_num INTEGER NOT NULL,
    fps_den INTEGER NOT NULL,
    bitrate_kbps INTEGER NOT NULL,
    status TEXT NOT NULL,
    progress_pct REAL NOT NULL DEFAULT 0.0,
    error_message TEXT,
    created_at TEXT NOT NULL,
    completed_at TEXT
);

CREATE TABLE IF NOT EXISTS user_preferences (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cache_entries (
    id TEXT PRIMARY KEY,
    cache_kind TEXT NOT NULL,
    source_hash TEXT NOT NULL,
    file_path TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    last_accessed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_projects_last_opened ON projects(last_opened_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_assets_project ON media_assets(project_id);
CREATE INDEX IF NOT EXISTS idx_export_jobs_project ON export_jobs(project_id);
"#;

pub fn run_migrations(conn: &mut Connection) -> SqlResult<i32> {
    conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")?;

    conn.execute(
        "CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            applied_at TEXT NOT NULL
        );",
        [],
    )?;

    let current_version: i32 = conn
        .query_row(
            "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);

    if current_version < 1 {
        let tx = conn.transaction()?;
        tx.execute_batch(MIGRATION_V1_SQL)?;
        tx.execute(
            "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, datetime('now'))",
            [1],
        )?;
        tx.commit()?;
    }

    if current_version < 2 {
        let tx = conn.transaction()?;
        tx.execute_batch(
            r#"
            ALTER TABLE media_assets ADD COLUMN codec_name TEXT;
            ALTER TABLE media_assets ADD COLUMN pixel_format TEXT;
            ALTER TABLE media_assets ADD COLUMN audio_channels INTEGER;
            ALTER TABLE media_assets ADD COLUMN sample_rate INTEGER;
            ALTER TABLE media_assets ADD COLUMN bitrate_kbps INTEGER;
            ALTER TABLE media_assets ADD COLUMN proxy_status TEXT NOT NULL DEFAULT 'None';
            ALTER TABLE media_assets ADD COLUMN folder TEXT NOT NULL DEFAULT 'Video';
            ALTER TABLE media_assets ADD COLUMN waveform_json TEXT NOT NULL DEFAULT '[]';
            "#,
        )?;
        tx.execute(
            "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, datetime('now'))",
            [2],
        )?;
        tx.commit()?;
    }

    if current_version < 3 {
        let tx = conn.transaction()?;
        tx.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS media_metadata (
                asset_id TEXT PRIMARY KEY,
                container_format TEXT NOT NULL,
                video_codec TEXT,
                audio_codec TEXT,
                pixel_format TEXT,
                duration_secs REAL NOT NULL DEFAULT 0.0,
                width INTEGER,
                height INTEGER,
                audio_channels INTEGER,
                sample_rate INTEGER,
                bitrate_kbps INTEGER,
                FOREIGN KEY (asset_id) REFERENCES media_assets(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS media_folders (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL,
                name TEXT NOT NULL,
                parent_folder TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS thumbnail_references (
                id TEXT PRIMARY KEY,
                asset_id TEXT NOT NULL,
                source_fingerprint TEXT NOT NULL,
                size_preset TEXT NOT NULL,
                width INTEGER NOT NULL,
                height INTEGER NOT NULL,
                file_path TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS waveform_references (
                id TEXT PRIMARY KEY,
                asset_id TEXT NOT NULL,
                source_fingerprint TEXT NOT NULL,
                bucket_count INTEGER NOT NULL,
                file_path TEXT NOT NULL,
                peaks_json TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS proxy_references (
                id TEXT PRIMARY KEY,
                asset_id TEXT NOT NULL,
                source_fingerprint TEXT NOT NULL,
                quality_preset TEXT NOT NULL,
                width INTEGER NOT NULL,
                height INTEGER NOT NULL,
                file_path TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS import_jobs (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL,
                total_files INTEGER NOT NULL,
                imported_files INTEGER NOT NULL,
                duplicate_files INTEGER NOT NULL,
                failed_files INTEGER NOT NULL,
                status TEXT NOT NULL,
                error_message TEXT,
                created_at TEXT NOT NULL,
                completed_at TEXT
            );

            CREATE INDEX IF NOT EXISTS idx_media_folders_project ON media_folders(project_id);
            CREATE INDEX IF NOT EXISTS idx_thumbnail_refs_asset ON thumbnail_references(asset_id);
            CREATE INDEX IF NOT EXISTS idx_waveform_refs_asset ON waveform_references(asset_id);
            CREATE INDEX IF NOT EXISTS idx_proxy_refs_asset ON proxy_references(asset_id);
            CREATE INDEX IF NOT EXISTS idx_import_jobs_project ON import_jobs(project_id);
            "#,
        )?;
        tx.execute(
            "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, datetime('now'))",
            [3],
        )?;
        tx.commit()?;
    }

    Ok(LATEST_SCHEMA_VERSION)
}
