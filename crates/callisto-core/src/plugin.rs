use crate::error::{CallistoError, CallistoResult};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum PluginCategory {
    Effect,
    Transition,
    ExportFormat,
    MediaProcessor,
    TemplatePack,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum PluginPermission {
    ReadProjectMetadata,
    ReadFrameBuffer,
    WriteFrameBuffer,
    ReadAudioBuffer,
    WriteAudioBuffer,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginManifest {
    pub id: String,
    pub name: String,
    pub version: String,
    pub author: String,
    pub category: PluginCategory,
    pub min_app_version: String,
    pub permissions: Vec<PluginPermission>,
    pub sha256_checksum: String,
    pub is_native_library: bool,
    pub signature_verified: bool,
}

impl PluginManifest {
    /// Validates a plugin manifest before allowing registration.
    /// Untrusted native plugins (`is_native_library == true && !signature_verified`) are rejected.
    pub fn validate(&self) -> CallistoResult<()> {
        if self.id.trim().is_empty() || self.name.trim().is_empty() {
            return Err(CallistoError::ValidationError(
                "Plugin id and name must be non-empty".to_string(),
            ));
        }
        if self.sha256_checksum.trim().len() != 64 {
            return Err(CallistoError::SecurityViolation(
                "Plugin manifest must provide a valid 64-character SHA-256 hex checksum"
                    .to_string(),
            ));
        }
        if self.is_native_library && !self.signature_verified {
            return Err(CallistoError::SecurityViolation(format!(
                "Untrusted native plugin '{}' rejected: cryptographic signature not verified",
                self.name
            )));
        }
        Ok(())
    }
}
