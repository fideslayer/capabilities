use super::*;
use utoipa::OpenApi;

static CAPS: Capabilities =
    Capabilities::new(&["retry-on-conflict", "bulk-export", "bulk-export"]).with_version("2.4.0");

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
