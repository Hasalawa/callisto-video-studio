use crate::error::{CallistoError, CallistoResult};
use serde::{Deserialize, Serialize};
use std::fmt;

/// Rational frame rate representation to avoid floating-point drift in NLE timelines.
/// Supports integer frame rates (24, 25, 30, 50, 60) and NTSC fractional rates
/// (23.976 = 24000/1001, 29.97 = 30000/1001).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct FrameRate {
    pub num: u32,
    pub den: u32,
}

impl FrameRate {
    pub const FPS_23_976: FrameRate = FrameRate { num: 24000, den: 1001 };
    pub const FPS_24: FrameRate = FrameRate { num: 24, den: 1 };
    pub const FPS_25: FrameRate = FrameRate { num: 25, den: 1 };
    pub const FPS_29_97: FrameRate = FrameRate { num: 30000, den: 1001 };
    pub const FPS_30: FrameRate = FrameRate { num: 30, den: 1 };
    pub const FPS_50: FrameRate = FrameRate { num: 50, den: 1 };
    pub const FPS_60: FrameRate = FrameRate { num: 60, den: 1 };

    pub fn new(num: u32, den: u32) -> CallistoResult<Self> {
        if num == 0 || den == 0 {
            return Err(CallistoError::InvalidFrameRate(num, den));
        }
        Ok(Self { num, den })
    }

    pub fn as_f64(&self) -> f64 {
        self.num as f64 / self.den as f64
    }

    /// Nominal integer frames per timecode second (e.g., 24 for 23.976, 30 for 29.97).
    pub fn timecode_base(&self) -> i64 {
        ((self.num as f64 / self.den as f64).round() as i64).max(1)
    }

    /// Convert frame index to exact wall-clock seconds.
    pub fn frames_to_seconds(&self, frames: i64) -> f64 {
        (frames as f64 * self.den as f64) / self.num as f64
    }

    /// Convert wall-clock seconds to nearest integer frame index.
    pub fn seconds_to_frames(&self, seconds: f64) -> i64 {
        ((seconds * self.num as f64) / self.den as f64).round() as i64
    }

    /// Convert frame index to exact wall-clock milliseconds (rounded to nearest integer ms).
    pub fn frames_to_milliseconds(&self, frames: i64) -> i64 {
        (self.frames_to_seconds(frames) * 1000.0).round() as i64
    }

    /// Convert wall-clock milliseconds to nearest integer frame index.
    pub fn milliseconds_to_frames(&self, ms: i64) -> i64 {
        self.seconds_to_frames(ms as f64 / 1000.0)
    }

    /// Convert integer frame index to SMPTE timecode "HH:MM:SS:FF".
    pub fn frames_to_timecode(&self, frame_index: i64) -> String {
        let clamped = frame_index.max(0);
        let base = self.timecode_base();
        let ff = clamped % base;
        let total_seconds = clamped / base;
        let ss = total_seconds % 60;
        let total_minutes = total_seconds / 60;
        let mm = total_minutes % 60;
        let hh = total_minutes / 60;
        format!("{:02}:{:02}:{:02}:{:02}", hh, mm, ss, ff)
    }

    /// Parse "HH:MM:SS:FF" SMPTE timecode string into integer frame index.
    pub fn timecode_to_frames(&self, tc: &str) -> CallistoResult<i64> {
        let parts: Vec<&str> = tc.trim().split(':').collect();
        if parts.len() != 4 {
            return Err(CallistoError::InvalidTimecode(tc.to_string()));
        }
        let hh: i64 = parts[0]
            .parse()
            .map_err(|_| CallistoError::InvalidTimecode(tc.to_string()))?;
        let mm: i64 = parts[1]
            .parse()
            .map_err(|_| CallistoError::InvalidTimecode(tc.to_string()))?;
        let ss: i64 = parts[2]
            .parse()
            .map_err(|_| CallistoError::InvalidTimecode(tc.to_string()))?;
        let ff: i64 = parts[3]
            .parse()
            .map_err(|_| CallistoError::InvalidTimecode(tc.to_string()))?;

        let base = self.timecode_base();
        if mm >= 60 || ss >= 60 || ff >= base || hh < 0 || mm < 0 || ss < 0 || ff < 0 {
            return Err(CallistoError::InvalidTimecode(tc.to_string()));
        }

        let total_seconds = hh * 3600 + mm * 60 + ss;
        Ok(total_seconds * base + ff)
    }
}

impl Default for FrameRate {
    fn default() -> Self {
        Self::FPS_30
    }
}

impl fmt::Display for FrameRate {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if self.den == 1 {
            write!(f, "{} FPS", self.num)
        } else {
            write!(f, "{:.3} FPS ({}/{})", self.as_f64(), self.num, self.den)
        }
    }
}

/// Strongly typed non-negative integer frame coordinate on a timeline sequence.
/// Prevents floating-point rounding drift during long-form multi-track editing.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Default, Serialize, Deserialize)]
pub struct TimelinePosition(pub i64);

impl TimelinePosition {
    pub const ZERO: TimelinePosition = TimelinePosition(0);

    pub fn new(frame: i64) -> CallistoResult<Self> {
        if frame < 0 {
            return Err(CallistoError::ValidationError(format!(
                "TimelinePosition frame cannot be negative ({})",
                frame
            )));
        }
        Ok(Self(frame))
    }

    pub fn clamped(frame: i64) -> Self {
        Self(frame.max(0))
    }

    pub fn frame(&self) -> i64 {
        self.0
    }

    pub fn offset(&self, delta_frames: i64) -> Self {
        Self((self.0 + delta_frames).max(0))
    }

    pub fn to_timecode(&self, rate: FrameRate) -> String {
        rate.frames_to_timecode(self.0)
    }

    pub fn from_timecode(tc: &str, rate: FrameRate) -> CallistoResult<Self> {
        let frames = rate.timecode_to_frames(tc)?;
        Self::new(frames)
    }
}

/// Strongly typed half-open integer frame interval `[start .. start + duration_frames)`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct TimeRange {
    pub start: TimelinePosition,
    pub duration_frames: i64,
}

impl TimeRange {
    pub fn new(start_frame: i64, duration_frames: i64) -> CallistoResult<Self> {
        let start = TimelinePosition::new(start_frame)?;
        if duration_frames <= 0 {
            return Err(CallistoError::ValidationError(format!(
                "TimeRange duration_frames must be positive ({})",
                duration_frames
            )));
        }
        Ok(Self {
            start,
            duration_frames,
        })
    }

    pub fn start_frame(&self) -> i64 {
        self.start.0
    }

    pub fn end_frame(&self) -> i64 {
        self.start.0 + self.duration_frames
    }

    pub fn end(&self) -> TimelinePosition {
        TimelinePosition(self.end_frame())
    }

    pub fn contains_frame(&self, frame: i64) -> bool {
        frame >= self.start_frame() && frame < self.end_frame()
    }

    pub fn overlaps(&self, other: &TimeRange) -> bool {
        self.start_frame() < other.end_frame() && other.start_frame() < self.end_frame()
    }

    pub fn intersection(&self, other: &TimeRange) -> Option<TimeRange> {
        let s = self.start_frame().max(other.start_frame());
        let e = self.end_frame().min(other.end_frame());
        if e > s {
            TimeRange::new(s, e - s).ok()
        } else {
            None
        }
    }
}
