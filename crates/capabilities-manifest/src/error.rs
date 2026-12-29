use std::fmt;

/// Why a capability name or service version is rejected.
#[derive(Debug, Clone, PartialEq, Eq)]
#[non_exhaustive]
pub enum ValidationError {
    /// The name fails [`is_valid_name`](crate::is_valid_name).
    InvalidName { name: &'static str },
    /// The version is not SemVer.
    InvalidVersion { version: &'static str },
}

impl fmt::Display for ValidationError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidName { name } => write!(f, "invalid capability name {name:?}"),
            Self::InvalidVersion { version } => write!(f, "invalid SemVer version {version:?}"),
        }
    }
}

impl std::error::Error for ValidationError {}
