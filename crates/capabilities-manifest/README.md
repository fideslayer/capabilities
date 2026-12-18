# capabilities-manifest

Adds `x-capabilities` and `info.version` to a utoipa OpenAPI document.

`x-capabilities` lists behavior-only capability names.
`info.version` holds the service SemVer.
The crate only writes document data. It serves no route.

## Install

```toml
[dependencies]
capabilities-manifest = "0.1"
```

The crate is not published yet. Use a git or path dependency until it is.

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

See [docs/contract.md](https://github.com/fideslayer/capabilities/blob/main/docs/contract.md) for the document contract.
