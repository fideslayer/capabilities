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
cachedCapabilities(baseUrl: string): Capabilities | undefined; // cached value, no I/O
clearCapabilitiesCache(): void;                // empties the cache (tests)
```

`loadCapabilities` reads `/api-docs/openapi.json` by default.
Passing `fetch` or `signal` turns off request sharing for that call.

Errors are `CapabilitiesError` with a `code` (type `CapabilitiesErrorCode`):

- `invalid_document_url`: `path` does not resolve under `baseUrl`. Thrown synchronously.
- `not_modified_without_cache`: `304` with no cached copy. Rejects.
- `http_status`: non-OK status with no cached copy. Rejects.

The document URL drops any username and password, so messages and custom `fetch` calls never receive them.

## React adapter

Import from `capabilities-client/react`:

```tsx
const { capabilities, error, loading } = useCapabilities(baseUrl);

<RequiresCapability baseUrl={baseUrl} cap="bulk-export" fallback={<UpdateNotice />}>
  <BulkExportButton />
</RequiresCapability>
```

- `useCapabilities(baseUrl)` returns `{ capabilities, error, loading }`. It starts from the cached value, so `loading` is false on mount when a copy is cached. It ignores results after unmount or a `baseUrl` change.
- `<RequiresCapability>` accepts `cap`, `operation`, and `minVersion`. It renders children only when all given requirements are met.
- Otherwise, and while loading, it renders the `fallback` prop (default `null`).
- The package provides no visual styles.
