import semver from "semver";
import { CapabilitiesError, INVALID_BASE_URL_MESSAGE } from "./errors.js";

export { CapabilitiesError, type CapabilitiesErrorCode } from "./errors.js";

export interface Capabilities {
  /** The service SemVer from `info.version`, or undefined when missing. */
  readonly version: string | undefined;
  /** True when an `operationId` exists in the document. */
  has(operationId: string): boolean;
  /** True when a name exists in the top-level `x-capabilities` list. */
  hasCapability(name: string): boolean;
  /** True when `version` is a valid SemVer and is >= `minVersion`. */
  satisfies(minVersion: string): boolean;
}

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

const HTTP_METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];
const cache = new Map<string, CacheEntry>();
// Concurrent calls for one URL share a request, so many gated components cost one fetch.
const inflight = new Map<string, Promise<Capabilities>>();
// A React render calls documentUrl again and again. A flag, not the URL, so no credentials are kept.
let loggedInvalidBaseUrl = false;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Builds the capability set from an OpenAPI document. Pure, no I/O. */
export function parseCapabilities(doc: unknown): Capabilities {
  const root = isObject(doc) ? doc : {};
  const info = isObject(root.info) ? root.info : {};
  const version = typeof info.version === "string" ? info.version : undefined;

  const operationIds = new Set<string>();
  for (const item of Object.values(isObject(root.paths) ? root.paths : {})) {
    if (!isObject(item)) continue;
    for (const method of HTTP_METHODS) {
      const operation = item[method];
      if (isObject(operation) && typeof operation.operationId === "string") {
        operationIds.add(operation.operationId);
      }
    }
  }

  const names = new Set<string>(
    Array.isArray(root["x-capabilities"])
      ? root["x-capabilities"].filter((name): name is string => typeof name === "string")
      : [],
  );

  return {
    version,
    has: (operationId) => operationIds.has(operationId),
    hasCapability: (name) => names.has(name),
    satisfies: (minVersion) => {
      const current = version === undefined ? null : semver.valid(version);
      const wanted = semver.valid(minVersion);
      return current !== null && wanted !== null && semver.gte(current, wanted);
    },
  };
}

/**
 * Resolves the document path under `baseUrl`, keeping any path prefix:
 * `https://host/registry` + `/api-docs/openapi.json` -> `https://host/registry/api-docs/openapi.json`.
 * The base query and fragment are dropped. Leading slashes in `path` are ignored, so `//host/x` resolves to `host/x` under the base.
 * An invalid `baseUrl` throws {@link CapabilitiesError} with code `invalid_base_url`.
 * The first such failure also logs its message to `console.error`.
 */
export function documentUrl(baseUrl: string, path = "/api-docs/openapi.json"): string {
  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    if (!loggedInvalidBaseUrl) console.error(INVALID_BASE_URL_MESSAGE);
    loggedInvalidBaseUrl = true;
    throw new CapabilitiesError("invalid_base_url", INVALID_BASE_URL_MESSAGE);
  }
  base.search = "";
  base.hash = "";
  if (!base.pathname.endsWith("/")) base.pathname += "/";
  return new URL(path.replace(/^\/+/, ""), base).toString();
}

/** Returns the cached capabilities of `baseUrl`, or undefined. No I/O. */
export function cachedCapabilities(baseUrl: string): Capabilities | undefined {
  return cache.get(documentUrl(baseUrl))?.capabilities;
}

/**
 * Fetches the OpenAPI document under `baseUrl`. Stores the ETag and sends it as `If-None-Match`.
 * `304` reuses the cached document. A network error or non-OK status returns the last good value; with none cached, it throws.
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
  const headers: Record<string, string> = {};
  if (last?.etag) headers["If-None-Match"] = last.etag;

  let entry: CacheEntry;
  try {
    const res = await (opts.fetch ?? fetch)(url, { headers, signal: opts.signal });
    if (res.status === 304 && last) return last.capabilities;
    if (res.status === 304) throw new Error(`Failed to load capabilities from ${url}: 304 with no cached copy`);
    if (!res.ok) throw new Error(`Failed to load capabilities from ${url}: HTTP ${res.status}`);
    entry = {
      etag: res.headers.get("ETag") ?? undefined,
      capabilities: parseCapabilities(await res.json()),
    };
  } catch (error) {
    if (last && !opts.signal?.aborted) return last.capabilities;
    throw error;
  }

  cache.set(url, entry);
  return entry.capabilities;
}

/** Empties the module cache. Intended for tests. */
export function clearCapabilitiesCache(): void {
  cache.clear();
  inflight.clear();
  loggedInvalidBaseUrl = false;
}
