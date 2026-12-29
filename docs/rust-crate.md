# Rust crate: capabilities-manifest

Status: implemented and published in 0.2.0. It uses utoipa 6.

## Purpose

The crate writes capability data into a service's OpenAPI document.
It uses `utoipa`. It adds `x-capabilities` to the document.
It can also set `info.version` from the service package version.

The crate does not read service code.
The service does not depend on the crate's internals.

## API

The crate exposes `Capabilities`, which implements the `utoipa` `Modify` trait, and `is_valid_name`.
`Capabilities::try_validate` returns `Result<(), ValidationError>` and does not panic.
`Modify` panics with the same message as `ValidationError`'s `Display`.
`try_validate` and `ValidationError` are not in the published 0.2.0. They ship in the next release.
The rustdoc of the crate is the reference for the exact behavior, including checks and panics.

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

Build the document once at startup, not per request.
A wrong name or version then fails at startup.

## Scope

- The crate covers only document generation.
- The crate does not serve any route. Serving is up to the service.
- The optional `/.well-known/capabilities` document is a later step. See the README.

## Release

The owner registers the trusted publisher on crates.io once, before the first tag: repository `fideslayer/capabilities`, workflow `release.yml`.

1. Bump `version` in `crates/capabilities-manifest/Cargo.toml`. Merge it to `main`.
2. Push tag `v<version>`. The `release` workflow checks the tag, then publishes the crate.
