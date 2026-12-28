# capabilities

Capability discovery for OpenAPI services.

Status: both packages are implemented. The Rust crate is published. The npm package is not published yet.

## What it solves

A service runs at an older version. Its client, such as a web app, moves forward.
The client needs to know which features the service supports.
When a feature is missing, the client shows "update the service".

This project defines one contract for that check.
The contract uses the service's existing OpenAPI document. It adds no extra route.

## The two packages

- `capabilities-manifest` (Rust crate). Adds capability data to a service's OpenAPI document.
- `capabilities-client` (npm package). Reads that document and answers capability questions in a client.

`capabilities-manifest` is on [crates.io](https://crates.io/crates/capabilities-manifest). `capabilities-client` is not on npm yet.

## Usage: service (Rust)

```rust
static CAPS: Capabilities =
    Capabilities::new(&["bulk-export"]).with_version(env!("CARGO_PKG_VERSION"));

#[derive(OpenApi)]
#[openapi(modifiers(&CAPS))]
struct ApiDoc;
```

The crate sets `info.version` and `x-capabilities` on the generated document.

## Usage: client (TypeScript)

```ts
const caps = await loadCapabilities("https://service.example.com");
caps.has("listFlows");          // operationId exists
caps.hasCapability("bulk-export");
caps.satisfies("2.4.0");        // SemVer check
```

## Documents

- [Contract](docs/contract.md). The OpenAPI fields and the client flow.
- [Rust crate](docs/rust-crate.md). API and service wiring.
- [npm package](docs/npm-package.md). API, caching and React adapter.
- [Compatibility rules](docs/compatibility-rules.md). Versioning and support windows.

## License

Dual licensed under [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.

Copyright 2026 FidesLayer.
