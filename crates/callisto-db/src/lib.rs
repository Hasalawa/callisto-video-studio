pub mod migrations;
pub mod repository;

pub use migrations::{run_migrations, LATEST_SCHEMA_VERSION};
pub use repository::{
    CacheCleanupReport, CacheStats, CallistoDatabase, DbError, DbResult, ExportJobRecord,
    RecentProjectRecord, UserPreferences,
};

#[cfg(test)]
mod tests {
    use super::*;
    use callisto_core::{Clip, ProjectDocument, ProjectSettings};

    #[test]
    fn test_sqlite_migrations_and_project_indexing() {
        let db = CallistoDatabase::open_in_memory().expect("open in-memory SQLite db");

        let mut project =
            ProjectDocument::new("Callisto Promo Edit", ProjectSettings::default()).unwrap();
        let clip = Clip::new("Intro Shot", None, 0, 150, None).unwrap();
        project.active_sequence_mut().tracks[2].clips.push(clip);

        db.index_project(&project, "D:/Projects/Callisto_Promo.cvsproj")
            .expect("index project");
        db.increment_backup_count(&project.metadata.id)
            .expect("increment backup count");

        let recents = db.list_recent_projects(10).expect("list recents");
        assert_eq!(recents.len(), 1);
        assert_eq!(recents[0].name, "Callisto Promo Edit");
        assert_eq!(recents[0].backup_count, 1);
    }

    #[test]
    fn test_user_preferences_and_export_jobs() {
        let db = CallistoDatabase::open_in_memory().expect("open in-memory db");

        let mut prefs = db.get_user_preferences().expect("default prefs");
        assert_eq!(prefs.theme, "callisto-dark");

        prefs.autosave_interval_secs = 30;
        prefs.max_cache_size_mb = 16384;
        db.save_user_preferences(&prefs).expect("save prefs");

        let reloaded = db.get_user_preferences().expect("reload prefs");
        assert_eq!(reloaded.autosave_interval_secs, 30);
        assert_eq!(reloaded.max_cache_size_mb, 16384);

        let job = ExportJobRecord {
            id: "job-001".to_string(),
            project_id: "proj-001".to_string(),
            output_path: "D:/Exports/final.mp4".to_string(),
            format: "MP4".to_string(),
            codec: "H.264".to_string(),
            width: 1920,
            height: 1080,
            fps_num: 30,
            fps_den: 1,
            bitrate_kbps: 18000,
            status: "Queued".to_string(),
            progress_pct: 0.0,
            error_message: None,
            created_at: "2026-11-25T20:00:00Z".to_string(),
            completed_at: None,
        };
        db.enqueue_export_job(&job).expect("enqueue export");

        let jobs = db.list_export_jobs("proj-001").expect("list export jobs");
        assert_eq!(jobs.len(), 1);
        assert_eq!(jobs[0].codec, "H.264");

        // Verify Phase 2 Cache Registry & Cleanup
        db.record_cache_entry("thumb-1", "Thumbnail", "hash-1", "D:/cache/thumb1.png", 12400)
            .expect("record thumb");
        db.record_cache_entry("proxy-1", "Proxy", "hash-1", "D:/cache/proxy1.mp4", 450000)
            .expect("record proxy");
        let stats = db.get_cache_stats().expect("get cache stats");
        assert_eq!(stats.total_entries, 2);
        assert_eq!(stats.thumbnail_count, 1);
        assert_eq!(stats.proxy_count, 1);
        assert_eq!(stats.total_bytes, 462400);

        let report = db.clear_cache_entries().expect("clear cache");
        assert_eq!(report.entries_removed, 2);
        assert_eq!(report.bytes_freed, 462400);
    }
}
