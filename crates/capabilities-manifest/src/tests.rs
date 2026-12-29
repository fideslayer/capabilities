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
