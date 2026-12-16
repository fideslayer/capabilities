# capabilities

Capability discovery for OpenAPI services.

Status: design only. Nothing here is implemented yet.

## What it solves

A service runs at an older version. Its client, such as a web app, moves forward.
The client needs to know which features the service supports.
When a feature is missing, the client shows "update the service".

This project defines one contract for that check.
The contract uses the service's existing OpenAPI document. It adds no extra route.

## The two packages

- `capabilities-manifest` (Rust crate). Adds capability data to a service's OpenAPI document.
- `capabilities-client` (npm package). Reads that document and answers capability questions in a client.

Both packages are planned. Neither is published.

## Usage sketch: service (Rust)

Planned API. Not implemented.

```rust
#[derive(OpenApi)]
#[openapi(modifiers(&Capabilities))]
struct ApiDoc;
```

The crate sets `info.version` and `x-capabilities` on the generated document.

## Usage sketch: client (TypeScript)

Planned API. Not implemented.

```ts
const caps = await loadCapabilities("https://service.example.com");
caps.has("listFlows");          // operationId exists
caps.hasCapability("bulk-export");
caps.satisfies("2.4.0");        // SemVer check
```

## Documents

- [Contract](docs/contract.md). The OpenAPI fields and the client flow.
- [Rust crate](docs/rust-crate.md). Planned API and service wiring.
- [npm package](docs/npm-package.md). Planned API, caching and React adapter.
- [Compatibility rules](docs/compatibility-rules.md). Versioning and support windows.

## License

Dual licensed under [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.

Copyright 2026 FidesLayer.
