# npm package: capabilities-client

Status: planned. Not implemented.

## Purpose

The package tells a client which capabilities a service supports.
The core has no framework dependency.
A React adapter sits on top of the core. The package has no UI of its own.

## Core API

Planned API:

```ts
const caps = await loadCapabilities(baseUrl);

caps.has(operationId: string): boolean;        // an operationId exists
caps.hasCapability(name: string): boolean;     // a name in x-capabilities exists
caps.satisfies(minVersion: string): boolean;   // info.version >= minVersion (SemVer)
```

## Fetch and cache

- The core fetches the service OpenAPI document once per `baseUrl`.
- The core sends the stored ETag on later requests.
- On `304 Not Modified`, the core reuses the cached document.
- A failed fetch keeps the last good document.

## React adapter

Planned API:

```tsx
const caps = useCapabilities(baseUrl);

<RequiresCapability cap="bulk-export" fallback={<UpdateNotice />}>
  <BulkExportButton />
</RequiresCapability>
```

- `useCapabilities(baseUrl)` returns the same object as `loadCapabilities`.
- `<RequiresCapability>` renders its children when the capability exists.
- Otherwise it renders the `fallback` prop.
- The package provides no visual styles.
