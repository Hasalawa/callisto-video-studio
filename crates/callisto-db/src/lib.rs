pub mod migrations;
pub mod repository;

pub use migrations::{run_migrations, LATEST_SCHEMA_VERSION};
pub use repository::{
    CacheCleanupReport, CacheStats, CallistoDatabase, DbError, DbResult, ExportJobRecord,
    ImportJobRecord, MediaFolderRecord, RecentProjectRecord, UserPreferences,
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

        // Verify interrupted export job startup recovery
        db.update_export_job_status("job-001", "Running", 42.0, None, None)
            .expect("set running");
        let recovered_jobs = db
            .recover_interrupted_export_jobs()
            .expect("recover interrupted jobs");
        assert_eq!(recovered_jobs, 1);
        let jobs_after_recovery = db.list_export_jobs("proj-001").unwrap();
        assert_eq!(jobs_after_recovery[0].status, "Failed");
        assert!(jobs_after_recovery[0]
            .error_message
            .as_deref()
            .unwrap_or("")
            .contains("recovered on startup"));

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

        // Verify Migration V3 normalized tables: media_folders, thumbnail_references, waveform_references, proxy_references, import_jobs
        let folder = db
            .create_media_folder("proj-001", "Drone Aerials", None)
            .expect("create folder");
        assert_eq!(folder.name, "Drone Aerials");
        let folders = db.list_media_folders("proj-001").expect("list folders");
        assert!(folders.iter().any(|f| f.name == "Drone Aerials"));

        db.record_thumbnail_reference(&callisto_core::ThumbnailReference {
            id: "tref-1".to_string(),
            asset_id: "asset-1".to_string(),
            source_fingerprint: "fp-1".to_string(),
            size_preset: "160x90".to_string(),
            width: 160,
            height: 90,
            file_path: "D:/cache/tref1.png".to_string(),
            size_bytes: 8192,
            from_cache: false,
        })
        .expect("record thumbnail ref");

        db.record_waveform_reference(&callisto_core::WaveformReference {
            id: "wref-1".to_string(),
            asset_id: "asset-1".to_string(),
            source_fingerprint: "fp-1".to_string(),
            bucket_count: 48,
            file_path: "D:/cache/wref1.json".to_string(),
            peaks: vec![0.4, 0.8, 0.6],
            size_bytes: 512,
            from_cache: false,
        })
        .expect("record waveform ref");

        db.record_proxy_reference(&callisto_core::ProxyReference {
            id: "pref-1".to_string(),
            asset_id: "asset-1".to_string(),
            source_fingerprint: "fp-1".to_string(),
            quality_preset: "Quarter".to_string(),
            width: 480,
            height: 270,
            file_path: "D:/cache/pref1.mp4".to_string(),
            size_bytes: 120_000,
            status: callisto_core::ProxyStatus::Ready,
        })
        .expect("record proxy ref");

        db.record_import_job(&ImportJobRecord {
            id: "imp-1".to_string(),
            project_id: "proj-001".to_string(),
            total_files: 5,
            imported_files: 4,
            duplicate_files: 1,
            failed_files: 0,
            status: "Completed".to_string(),
            error_message: None,
            created_at: "2026-11-26T10:00:00Z".to_string(),
            completed_at: Some("2026-11-26T10:00:02Z".to_string()),
        })
        .expect("record import job");

        let import_jobs = db.list_import_jobs("proj-001").expect("list import jobs");
        assert_eq!(import_jobs.len(), 1);
        assert_eq!(import_jobs[0].imported_files, 4);
        assert_eq!(import_jobs[0].duplicate_files, 1);
    }
}
