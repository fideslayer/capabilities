//! Adds `x-capabilities` and `info.version` to a utoipa OpenAPI document.
//!
//! Use it as a `utoipa` modifier. Set the version in the service crate,
//! so `env!` reads the service package version:
//!
//! ```
//! use capabilities_manifest::Capabilities;
//! use utoipa::OpenApi;
//!
//! static CAPS: Capabilities =
//!     Capabilities::new(&["scoped-token"]).with_version(env!("CARGO_PKG_VERSION"));
//!
//! #[derive(OpenApi)]
//! #[openapi(modifiers(&CAPS))]
//! struct ApiDoc;
//!
//! let doc = ApiDoc::openapi();
//! assert_eq!(doc.info.version, env!("CARGO_PKG_VERSION"));
//! ```

use utoipa::openapi::extensions::{Extensions, ExtensionsBuilder};
use utoipa::openapi::OpenApi;
use utoipa::Modify;

/// Capability names and version written into an OpenAPI document.
pub struct Capabilities {
    names: &'static [&'static str],
    version: Option<&'static str>,
}

impl Capabilities {
    /// Creates capabilities that list the given behavior-only names.
    pub const fn new(names: &'static [&'static str]) -> Self {
        Self {
            names,
            version: None,
        }
    }

    /// Sets `info.version` to the given SemVer string.
    pub const fn with_version(mut self, version: &'static str) -> Self {
        self.version = Some(version);
        self
    }
}

/// Returns true for lowercase words joined by single hyphens, such as `scoped-token`.
pub fn is_valid_name(name: &str) -> bool {
    !name.is_empty()
        && name.split('-').all(|word| {
            !word.is_empty()
                && word
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
        })
}

impl Modify for Capabilities {
    fn modify(&self, openapi: &mut OpenApi) {
        debug_assert!(
            self.names.iter().all(|name| is_valid_name(name)),
            "invalid capability name in {:?}",
            self.names
        );
        if let Some(version) = self.version {
            openapi.info.version = version.to_owned();
        }
        let mut names = self.names.to_vec();
        names.sort_unstable();
        names.dedup();
        let ext = ExtensionsBuilder::new()
            .add("x-capabilities", names)
            .build();
        openapi
            .extensions
            .get_or_insert_with(Extensions::default)
            .merge(ext);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use utoipa::OpenApi;

    static CAPS: Capabilities =
        Capabilities::new(&["retry-on-conflict", "bulk-export", "bulk-export"])
            .with_version("2.4.0");

    #[derive(OpenApi)]
    #[openapi(modifiers(&CAPS))]
    struct ApiDoc;

    #[test]
    fn writes_sorted_unique_names_and_version() {
        let json: serde_json::Value =
            serde_json::from_str(&ApiDoc::openapi().to_json().unwrap()).unwrap();
        assert_eq!(
            json["x-capabilities"],
            serde_json::json!(["bulk-export", "retry-on-conflict"])
        );
        assert_eq!(json["info"]["version"], "2.4.0");
    }

    #[test]
    fn validates_names() {
        assert!(is_valid_name("scoped-token"));
        assert!(is_valid_name("v2-export"));
        for bad in ["", "-x", "x-", "a--b", "Scoped", "a_b", "a b"] {
            assert!(!is_valid_name(bad), "{bad:?} must be invalid");
        }
    }
}
