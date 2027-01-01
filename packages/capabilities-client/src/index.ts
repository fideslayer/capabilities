import { InvalidBaseUrl } from "./errors.js";
import { parseCapabilities, type Capabilities } from "./parse.js";
import { cache, fetchCapabilities } from "./fetch.js";
import { report } from "./report.js";
export { parseCapabilities, type Capabilities };
export { CapabilitiesError, CapabilitiesLoadError, InvalidBaseUrl, InvalidCapabilitiesDocument, UnknownCapabilitiesError } from "./errors.js";
export type { CapabilitiesLoadErrorKind } from "./errors.js";
export { allowTraceHeaders } from "./span.js";

export interface LoadOptions {
  /** Path of the OpenAPI document, relative to the base URL. */
  path?: string;
  fetch?: typeof fetch;
  signal?: AbortSignal;
}

// Concurrent calls for one URL share a request, so many gated components cost one fetch.
const inflight = new Map<string, Promise<Capabilities>>();

/**
 * Resolves the document path under `baseUrl`, keeping any path prefix:
 * `https://host/registry` + `/api-docs/openapi.json` -> `https://host/registry/api-docs/openapi.json`.
 * The credentials, query and fragment of the base and of an absolute `path` are dropped, so no error message or custom `fetch` call holds them. Leading slashes in `path` are ignored, so `//host/x` resolves to `host/x` under the base.
 */
export function documentUrl(baseUrl: string, path = "/api-docs/openapi.json"): string {
  try {
    const base = new URL(baseUrl);
    base.username = base.password = ""; // the URL is logged
    base.search = base.hash = "";
    if (!base.pathname.endsWith("/")) base.pathname += "/";
    const url = new URL(path.replace(/^\/+/, ""), base);
    url.username = url.password = ""; // an absolute path can carry credentials
    return url.toString();
  } catch {
    throw report(new InvalidBaseUrl()); // no cause: it can hold the raw input
  }
}

/** Returns the cached capabilities of `baseUrl`, or undefined. No I/O. */
export function cachedCapabilities(baseUrl: string): Capabilities | undefined {
  return cache.get(documentUrl(baseUrl))?.capabilities;
}

/**
 * Fetches the OpenAPI document under `baseUrl`. Stores the ETag and sends it as `If-None-Match`.
 * `304` reuses the cached document. A failed load or an unusable document returns the last good value; with none cached, it throws.
 * An aborted `signal` rejects, even when a cached value exists.
 * Concurrent plain calls for one URL share one request; calls with `fetch` or `signal` never share.
 */
export function loadCapabilities(baseUrl: string, opts: LoadOptions = {}): Promise<Capabilities> {
  const url = documentUrl(baseUrl, opts.path);
  // Share only plain calls: a caller's own fetch or signal must not affect other callers.
  if (opts.fetch || opts.signal) return fetchCapabilities(url, opts);
  const pending = inflight.get(url);
  if (pending) return pending;
  const request = fetchCapabilities(url, opts).finally(() => inflight.delete(url));
  inflight.set(url, request);
  return request;
}

/** Empties the module cache. Intended for tests. */
export function clearCapabilitiesCache(): void {
  cache.clear();
  inflight.clear();
}
