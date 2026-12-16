# Compatibility rules

These rules apply to services and to clients that use this contract.

## Versioning

- A service uses SemVer in `info.version`.
- An additive change keeps the same major version.
- A breaking change needs a major version bump.
- A breaking change includes removing an `operationId` or a name in `x-capabilities`.

## Support window

- A client supports the current major version of the service.
- A client also supports the previous major version for a set period.
- The team sets that period per release. It is not fixed in this document.

## Testing

- CI tests a client against the oldest supported service version.
- The service publishes its OpenAPI document for each version under test.
- A client change that fails on the oldest version is not merged.

## Client behavior

- A client checks a capability before it shows a feature.
- A client shows "update the service" when a capability is missing.
- A client does not crash when a capability is missing.
