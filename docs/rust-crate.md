# Rust crate: capabilities-manifest

Status: implemented in 0.1.0 (unpublished).

## Purpose

The crate writes capability data into a service's OpenAPI document.
It uses `utoipa`. It adds `x-capabilities` to the document.
It can also set `info.version` from the service package version.

The crate does not read service code.
The service does not depend on the crate's internals.

## API

The crate exposes one type, `Capabilities`, and one function, `is_valid_name`.
`Capabilities` implements the `utoipa` `Modify` trait.

- `Capabilities::new(names: &'static [&'static str])`: const fn. Behavior-only names for `x-capabilities`.
- `.with_version(version: &'static str)`: const fn. Sets `info.version`.
- `is_valid_name(&str) -> bool`: true for lowercase letters and digits in words joined by single hyphens.

The modifier writes names sorted and deduplicated.
It replaces any existing `x-capabilities`.
It asserts in every build that each name is valid and the version is SemVer.
A failed assert panics when the document is built.

## Service wiring

The service declares a static and adds one line to its OpenAPI derive.
The service passes `env!("CARGO_PKG_VERSION")`, so the version is the service version:

```rust
static CAPS: Capabilities =
    Capabilities::new(&["scoped-token"]).with_version(env!("CARGO_PKG_VERSION"));

#[derive(OpenApi)]
#[openapi(modifiers(&CAPS))]
struct ApiDoc;
```

## Scope

- The crate covers only document generation.
- The crate does not serve any route. Serving is up to the service.
- The optional `/.well-known/capabilities` document is a later step. See the README.
