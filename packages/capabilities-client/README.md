# capabilities-client

Reads a service's OpenAPI capabilities and answers capability questions in a client.

## Install

```sh
pnpm add capabilities-client
```

React is optional. Install `react` 18 or later only when you use `capabilities-client/react`.

## Core usage

```ts
import { loadCapabilities } from "capabilities-client";

const caps = await loadCapabilities("https://service.example.com");

caps.has("listFlows");            // an operationId exists
caps.hasCapability("bulk-export"); // a name in x-capabilities exists
caps.satisfies("2.4.0");          // info.version >= 2.4.0 (SemVer)
```

Options:

- `path`: default `/api-docs/openapi.json`. It resolves under `baseUrl` and keeps the base path. Leading slashes are ignored, so `//host/x` resolves to `host/x` under `baseUrl`.
- `fetch` and `signal`: passing either one turns off request sharing. That call makes its own request. An aborted `signal` rejects, even when a cached copy exists.

Errors are `CapabilitiesError` objects with a `code`:

- `invalid_document_url`: `path` does not resolve under `baseUrl`. Thrown synchronously.
- `not_modified_without_cache`: the server sent `304` but no copy is cached.
- `http_status`: the server sent a non-OK status and no copy is cached.

Username and password are removed from the document URL, so error messages never hold them.


## React usage

```tsx
import { RequiresCapability, useCapabilities } from "capabilities-client/react";

function Export() {
  return (
    <RequiresCapability baseUrl="https://service.example.com" cap="bulk-export" fallback={<UpdateNotice />}>
      <BulkExportButton />
    </RequiresCapability>
  );
}

function Status() {
  const { capabilities, error, loading } = useCapabilities("https://service.example.com");
  // ...
}
```

`RequiresCapability` accepts `cap`, `operation`, and `minVersion`. It renders children only when every given requirement is met. Otherwise it renders `fallback` (default `null`), including while loading.

The package provides no styles and no UI text.

## License

Dual licensed under MIT or Apache-2.0, at your option.
