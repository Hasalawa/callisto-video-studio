use callisto_db::CallistoDatabase;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};

pub struct AppState {
    pub db: Arc<CallistoDatabase>,
    pub app_data_dir: PathBuf,
    pub default_projects_dir: PathBuf,
    pub cache_dir: PathBuf,
    pub export_cancel_tokens: Arc<Mutex<HashMap<String, Arc<AtomicBool>>>>,
    pub media_cancel_token: Arc<AtomicBool>,
}

impl AppState {
    pub fn initialize(base_dir: PathBuf) -> Result<Self, String> {
        std::fs::create_dir_all(&base_dir)
            .map_err(|e| format!("Failed to create app data directory: {}", e))?;

        let projects_dir = base_dir.join("projects");
        std::fs::create_dir_all(&projects_dir)
            .map_err(|e| format!("Failed to create default projects directory: {}", e))?;

        let cache_dir = base_dir.join("cache");
        std::fs::create_dir_all(&cache_dir)
            .map_err(|e| format!("Failed to create cache directory: {}", e))?;

        let db_path = base_dir.join("callisto_studio.db");
        let db = CallistoDatabase::open(&db_path)
            .map_err(|e| format!("Failed to initialize SQLite database: {}", e))?;
        if let Err(e) = db.recover_interrupted_export_jobs() {
            tracing::warn!("Interrupted export job recovery warning: {}", e);
        }
        if let Err(e) = callisto_core::ProductionEngine::recover_interrupted_exports(&projects_dir)
        {
            tracing::warn!("Orphaned temp export cleanup warning: {}", e);
        }

        Ok(Self {
            db: Arc::new(db),
            app_data_dir: base_dir,
            default_projects_dir: projects_dir,
            cache_dir,
            export_cancel_tokens: Arc::new(Mutex::new(HashMap::new())),
            media_cancel_token: Arc::new(AtomicBool::new(false)),
        })
    }
}
