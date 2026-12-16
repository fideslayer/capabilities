# npm package: capabilities-client

Status: implemented in 0.1.0 (unpublished).

## Purpose

The package tells a client which capabilities a service supports.
The core has no framework dependency.
A React adapter sits on top of the core. The package has no UI of its own.

## Core API

```ts
import { loadCapabilities, parseCapabilities, clearCapabilitiesCache } from "capabilities-client";

// options: { path?: string; fetch?: typeof fetch; signal?: AbortSignal }
const caps = await loadCapabilities(baseUrl);

caps.version;                                  // info.version: string | undefined
caps.has(operationId: string): boolean;        // an operationId exists
caps.hasCapability(name: string): boolean;     // a name in x-capabilities exists
caps.satisfies(minVersion: string): boolean;   // info.version >= minVersion (SemVer); false when either is invalid

parseCapabilities(doc: unknown): Capabilities; // pure, no I/O
clearCapabilitiesCache(): void;                // empties the cache (tests)
```

`loadCapabilities` reads `/api-docs/openapi.json` by default.

## Fetch and cache

- The core fetches the service OpenAPI document under the base URL, keeping any path prefix.
- Concurrent calls without their own `fetch` or `signal` share one request.
- The core sends the stored ETag as `If-None-Match` on later requests.
- On `304 Not Modified`, the core reuses the cached document.
- On a network error or non-OK status, the core returns the last good document. With none cached, it throws.

## React adapter

Import from `capabilities-client/react`:

```tsx
const { capabilities, error, loading } = useCapabilities(baseUrl);

<RequiresCapability baseUrl={baseUrl} cap="bulk-export" fallback={<UpdateNotice />}>
  <BulkExportButton />
</RequiresCapability>
```

- `useCapabilities(baseUrl)` returns `{ capabilities, error, loading }`. It ignores results after unmount or a `baseUrl` change.
- `<RequiresCapability>` accepts `cap`, `operation`, and `minVersion`. It renders children only when all given requirements are met.
- Otherwise, and while loading, it renders the `fallback` prop (default `null`).
- The package provides no visual styles.
