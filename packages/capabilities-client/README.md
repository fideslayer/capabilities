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

Options: `path` (default `/api-docs/openapi.json`), `fetch`, and `signal`.

The package stores the ETag and sends `If-None-Match` on later calls, so an unchanged document costs a `304`. Concurrent calls for one URL share a request. A path prefix in the base URL is kept, such as `https://host/registry`.
On `304 Not Modified` it reuses the cached document. On a network error or non-OK status it returns the last good document. With no cached document, it throws.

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
