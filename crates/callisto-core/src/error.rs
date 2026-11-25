use thiserror::Error;

#[derive(Debug, Error)]
pub enum CallistoError {
    #[error("Invalid frame rate: numerator={0}, denominator={1}")]
    InvalidFrameRate(u32, u32),

    #[error("Invalid timecode string: '{0}'")]
    InvalidTimecode(String),

    #[error("Validation error: {0}")]
    ValidationError(String),

    #[error("Unsupported media file extension: '{0}'")]
    UnsupportedMediaFormat(String),

    #[error("Resource not found: {0}")]
    NotFound(String),

    #[error("Security violation: {0}")]
    SecurityViolation(String),

    #[error("Project schema version {0} is unsupported (current version: {1})")]
    UnsupportedSchemaVersion(u32, u32),

    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),

    #[error("Serialization error: {0}")]
    Serialization(#[from] serde_json::Error),
}

pub type CallistoResult<T> = Result<T, CallistoError>;
