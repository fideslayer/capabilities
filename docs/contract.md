# Contract

This page defines how a service declares its capabilities.
The contract uses the service's existing OpenAPI document.
It adds no extra route.

## Fields

| Field | Meaning |
|---|---|
| `info.version` | The service SemVer. It comes from the service package version. |
| `operationId` | One endpoint capability. Each operation counts as one capability. |
| `x-capabilities` | A list of behavior-only capability names. Use it when no endpoint exists for the behavior. |

## Example

```json
{
  "openapi": "3.1.0",
  "info": {
    "title": "Example Service",
    "version": "2.4.0"
  },
  "paths": {
    "/flows": {
      "get": {
        "operationId": "listFlows",
        "responses": { "200": { "description": "OK" } }
      }
    }
  },
  "x-capabilities": [
    "bulk-export",
    "retry-on-conflict"
  ]
}
```

## Client flow

```mermaid
sequenceDiagram
    participant App as Client app
    participant Lib as capabilities-client
    participant Svc as Service

    App->>Lib: loadCapabilities(baseUrl)
    Lib->>Svc: GET OpenAPI document (ETag)
    Svc-->>Lib: 200 document, or 304 Not Modified
    Lib-->>App: capability set (cached)
    App->>Lib: hasCapability("bulk-export")
    alt capability present
        Lib-->>App: true
        App->>App: enable feature
    else capability missing
        Lib-->>App: false
        App->>App: disable feature and show "update the service"
    end
```

## Rules

- A capability name is lowercase letters and digits in words joined by single hyphens. Example: `v2-export`.
- The pattern `^[a-z0-9]+(-[a-z0-9]+)*$` applies to `x-capabilities` names only, not to `operationId`. It matches the whole name, ASCII only.
- This page is the one definition of the rule. The Rust crate `capabilities-manifest` implements it, and every client must follow it.
- An `operationId` is never reused for a different behavior.
- A capability name is never reused for a different behavior.
- A service removes a capability only in a new major version.
- The document is an object, and `info` is an object.
- `paths` may be missing. When present, it is an object.
- `capabilities-manifest` writes a document that meets these two rules. `capabilities-client` rejects a document that breaks them.
