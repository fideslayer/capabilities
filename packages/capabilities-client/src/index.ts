import { CapabilitiesLoadError, InvalidBaseUrl, loadStep, toCapabilitiesError } from "./errors.js";
import { parseCapabilities, readCapabilities, type Capabilities } from "./parse.js";
import { report, reportInvalidBaseUrl, resetInvalidBaseUrlReport } from "./report.js";
export { parseCapabilities, type Capabilities };
export { CapabilitiesError, CapabilitiesLoadError, InvalidBaseUrl, InvalidCapabilitiesDocument, UnknownCapabilitiesError } from "./errors.js";
export type { CapabilitiesErrorCode, CapabilitiesLoadErrorKind } from "./errors.js";

export interface LoadOptions {
  /** Path of the OpenAPI document, relative to the base URL. */
  path?: string;
  fetch?: typeof fetch;
  signal?: AbortSignal;
}

interface CacheEntry {
  etag: string | undefined;
  capabilities: Capabilities;
}

const cache = new Map<string, CacheEntry>();
// Concurrent calls for one URL share a request, so many gated components cost one fetch.
const inflight = new Map<string, Promise<Capabilities>>();

/**
 * Resolves the document path under `baseUrl`, keeping any path prefix:
 * `https://host/registry` + `/api-docs/openapi.json` -> `https://host/registry/api-docs/openapi.json`.
 * The base credentials, query and fragment are dropped. Leading slashes in `path` are ignored, so `//host/x` resolves to `host/x` under the base. An invalid value throws {@link InvalidBaseUrl}. Only the first such failure is reported.
 */
export function documentUrl(baseUrl: string, path = "/api-docs/openapi.json"): string {
  try {
    const base = new URL(baseUrl);
    base.username = base.password = ""; // the URL is logged
    base.search = "";
    base.hash = "";
    if (!base.pathname.endsWith("/")) base.pathname += "/";
    return new URL(path.replace(/^\/+/, ""), base).toString();
  } catch {
    throw reportInvalidBaseUrl(new InvalidBaseUrl()); // no cause: it can hold the raw input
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

async function fetchCapabilities(url: string, opts: LoadOptions): Promise<Capabilities> {
  const last = cache.get(url);
  const { origin, pathname } = new URL(url);
  const safeUrl = origin + pathname; // for logs and errors: opts.path can carry a secret query
  const headers: Record<string, string> = {};
  if (last?.etag) headers["If-None-Match"] = last.etag;

  let entry: CacheEntry;
  try {
    const request = () => (opts.fetch ?? fetch)(url, { headers, signal: opts.signal });
    const res = await loadStep("network", safeUrl, opts.signal, request);
    if (res.status === 304 && last) return last.capabilities;
    if (res.status === 304) throw new CapabilitiesLoadError("not-modified", safeUrl, { status: 304 });
    if (!res.ok) throw new CapabilitiesLoadError("http", safeUrl, { status: res.status });
    const body: unknown = await loadStep("parse", safeUrl, opts.signal, () => res.json());
    entry = {
      etag: res.headers.get("ETag") ?? undefined,
      capabilities: readCapabilities(body, safeUrl),
    };
  } catch (error) {
    if (opts.signal?.aborted) throw error;
    const failure = toCapabilitiesError(error);
    if (!last) throw report(failure);
    report(failure, "warn", "capabilities refresh failed, serving cached copy");
    return last.capabilities;
  }

  cache.set(url, entry);
  return entry.capabilities;
}

/** Empties the module cache. Intended for tests. */
export function clearCapabilitiesCache(): void {
  cache.clear();
  inflight.clear();
  resetInvalidBaseUrlReport();
}
