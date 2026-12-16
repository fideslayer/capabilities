# Rust crate: capabilities-manifest

Status: planned. Not implemented.

## Purpose

The crate writes capability data into a service's OpenAPI document.
It uses `utoipa`. It adds `x-capabilities` to the document.
It can also set `info.version` from the service package version.

The crate does not read service code.
The service does not depend on the crate's internals.

## Planned API

The crate exposes one type: `Capabilities`.
It implements the `utoipa` `Modify` trait.

Options:

- `capabilities`: a list of behavior-only names for `x-capabilities`.
- `set_version`: when true, set `info.version` from `CARGO_PKG_VERSION`.

## Service wiring

The service adds one line to its OpenAPI derive:

```rust
#[derive(OpenApi)]
#[openapi(modifiers(&Capabilities))]
struct ApiDoc;
```

## Scope

- The crate covers only document generation.
- The crate does not serve any route. Serving is up to the service.
- The optional `/.well-known/capabilities` document is a later step. See the README.
