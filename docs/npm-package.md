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

parseCapabilities(doc: unknown, source?: string): Capabilities; // pure, no I/O
cachedCapabilities(baseUrl: string): Capabilities | undefined; // cached value, no I/O
clearCapabilitiesCache(): void;                // empties the cache (tests)
```

`loadCapabilities` reads `/api-docs/openapi.json` by default.
Passing `fetch` or `signal` turns off request sharing for that call.

## Errors

`loadCapabilities` rejects only when no cached copy exists, or when your `signal` aborts.

| Thrown | By | When |
|---|---|---|
| `InvalidCapabilitiesDocument` | `parseCapabilities`, `loadCapabilities` | The document breaks the [contract rules](./contract.md#rules). `field` is `document`, `info`, or `paths`. |
| `CapabilitiesLoadError` | `loadCapabilities` | `kind` is `network` (the request failed), `http` (non-OK status), `not-modified` (`304` with no cached copy), or `parse` (the body is not JSON). |
| The abort error of `fetch`, unwrapped | `loadCapabilities` | Your `signal` aborts. |
| `InvalidBaseUrl` | `documentUrl`, `loadCapabilities`, `cachedCapabilities` | `baseUrl` cannot be a base URL. It is thrown synchronously, not as a rejection. |
| `InvalidDocumentUrl` | `documentUrl`, `loadCapabilities` | `path` does not resolve under a good `baseUrl`. It is thrown synchronously, not as a rejection. |
| `UnknownCapabilitiesError` | `loadCapabilities`, `useCapabilities` (in `error`) | The load fails with a value that is not one of the classes above. |

`CapabilitiesLoadError` also has `url` (without the query), `status`, and `cause`.
Every class above, except the abort error, extends `CapabilitiesError`. Its message says what to do and ends with `(code <traceCode>)`.
`traceCode` is the trace id of the active OpenTelemetry span, or a random code. Each error is written once to the console with that code in the `traceCode` field, and is recorded on the active span with status error. `InvalidBaseUrl` (code `invalid_base_url`) and `InvalidDocumentUrl` (code `invalid_document_url`) are the exception: each is recorded on the span every time, but written to the console only the first time, because a render throws it again and again.
An error that a cached copy hides is a `console.warn`. All others are a `console.error`.
Every error class and message of the client is in `packages/capabilities-client/src/errors.ts`.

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
