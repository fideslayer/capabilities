# capabilities-manifest

Adds `x-capabilities` and `info.version` to a utoipa OpenAPI document.

`x-capabilities` lists behavior-only capability names.
`info.version` holds the service SemVer.
The crate only writes document data. It serves no route.

## Install

```toml
[dependencies]
capabilities-manifest = "0.2"
```

## Usage

```rust
use capabilities_manifest::Capabilities;
use utoipa::OpenApi;

static CAPS: Capabilities =
    Capabilities::new(&["scoped-token"]).with_version(env!("CARGO_PKG_VERSION"));

#[derive(OpenApi)]
#[openapi(modifiers(&CAPS))]
struct ApiDoc;
# assert_eq!(ApiDoc::openapi().info.version, env!("CARGO_PKG_VERSION"));
```

Call `env!` in the service crate, so the version is the service version.

To check a name or version without panicking, call `try_validate()`. It returns a `ValidationError`.
`try_validate` and `ValidationError` are not in the published 0.2.0. They ship in the next release.

See [docs/contract.md](https://github.com/fideslayer/capabilities/blob/main/docs/contract.md) for the document contract.
