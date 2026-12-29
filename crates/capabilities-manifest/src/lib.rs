#![doc = include_str!("../README.md")]

mod error;

pub use error::ValidationError;
use utoipa::openapi::extensions::{Extensions, ExtensionsBuilder};
use utoipa::openapi::OpenApi;
use utoipa::Modify;

/// Capability names and version written into an OpenAPI document.
///
/// Implements `utoipa::Modify`. The modifier writes `x-capabilities` with the names
/// sorted and deduplicated, and replaces any existing `x-capabilities`.
/// If a version is set, it also writes `info.version`.
///
/// The modifier panics in every build, not only in debug builds, if each name does not pass
/// [`is_valid_name`] or the version is not SemVer. A panic happens when the
/// document is built, so build the document once at startup.
/// Use [`Capabilities::try_validate`] to check without panicking.
pub struct Capabilities {
    names: &'static [&'static str],
    version: Option<&'static str>,
}

impl Capabilities {
    /// Creates capabilities that list the given behavior-only names.
    /// Building the document panics if a name fails [`is_valid_name`].
    pub const fn new(names: &'static [&'static str]) -> Self {
        Self {
            names,
            version: None,
        }
    }

    /// Sets `info.version` to the given SemVer string, for example `env!("CARGO_PKG_VERSION")`.
    /// Building the document panics if the string is not SemVer.
    pub const fn with_version(mut self, version: &'static str) -> Self {
        self.version = Some(version);
        self
    }

    /// Checks the names, then the version, and returns the first problem without panicking.
    pub fn try_validate(&self) -> Result<(), ValidationError> {
        if let Some(&name) = self.names.iter().find(|name| !is_valid_name(name)) {
            return Err(ValidationError::InvalidName { name });
        }
        if let Some(version) = self.version {
            semver::Version::parse(version)
                .map_err(|_| ValidationError::InvalidVersion { version })?;
        }
        Ok(())
    }
}

/// Returns true for lowercase letters and digits in words joined by single hyphens, such as `scoped-token` or `v2-export`.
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
        if let Err(err) = self.try_validate() {
            panic!("{err}");
        }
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

    #[test]
    fn replaces_existing_x_capabilities() {
        let mut doc = ApiDoc::openapi();
        Capabilities::new(&["new-name"]).modify(&mut doc);
        let json: serde_json::Value = serde_json::from_str(&doc.to_json().unwrap()).unwrap();
        assert_eq!(json["x-capabilities"], serde_json::json!(["new-name"]));
    }

    #[test]
    #[should_panic(expected = "invalid capability name")]
    fn panics_on_invalid_name() {
        Capabilities::new(&["Bad_Name"]).modify(&mut ApiDoc::openapi());
    }

    #[test]
    #[should_panic(expected = "invalid SemVer version")]
    fn panics_on_invalid_version() {
        Capabilities::new(&[])
            .with_version("2.4")
            .modify(&mut ApiDoc::openapi());
    }

    #[test]
    fn try_validate_accepts_valid_input() {
        let caps = Capabilities::new(&["scoped-token"]).with_version("2.4.0");
        assert_eq!(caps.try_validate(), Ok(()));
    }

    #[test]
    fn try_validate_reports_invalid_name() {
        let caps = Capabilities::new(&["ok-name", "Bad_Name"]);
        assert_eq!(
            caps.try_validate(),
            Err(ValidationError::InvalidName { name: "Bad_Name" })
        );
    }

    #[test]
    fn try_validate_reports_invalid_version() {
        let caps = Capabilities::new(&[]).with_version("2.4");
        assert_eq!(
            caps.try_validate(),
            Err(ValidationError::InvalidVersion { version: "2.4" })
        );
    }

    #[test]
    fn try_validate_checks_names_before_version() {
        let caps = Capabilities::new(&["Bad"]).with_version("2.4");
        assert_eq!(
            caps.try_validate(),
            Err(ValidationError::InvalidName { name: "Bad" })
        );
    }

    #[test]
    fn validation_error_messages_name_the_value() {
        let name = ValidationError::InvalidName { name: "Bad_Name" };
        let version = ValidationError::InvalidVersion { version: "2.4" };
        assert_eq!(name.to_string(), r#"invalid capability name "Bad_Name""#);
        assert_eq!(version.to_string(), r#"invalid SemVer version "2.4""#);
        let _: &dyn std::error::Error = &name;
    }
}
