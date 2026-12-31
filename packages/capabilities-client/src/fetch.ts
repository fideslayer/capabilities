import { context, trace } from "@opentelemetry/api";
import { CapabilitiesError, CapabilitiesLoadError, loadStep, REFRESH_FAILED_MESSAGE, toCapabilitiesError } from "./errors.js";
import type { LoadOptions } from "./index.js";
import { readCapabilities, type Capabilities } from "./parse.js";
import { report } from "./report.js";
import { markFailed, startRequestSpan } from "./span.js";

interface CacheEntry {
  etag: string | undefined;
  capabilities: Capabilities;
}

/** The last good document of each URL. */
export const cache = new Map<string, CacheEntry>();

/**
 * Fetches one document and stores it in `cache`. Sends the stored ETag as `If-None-Match`.
 * Runs in a client span. A failure that serves the cached copy still sets error status on the span.
 */
export async function fetchCapabilities(url: string, opts: LoadOptions): Promise<Capabilities> {
  const last = cache.get(url);
  const { origin, pathname } = new URL(url);
  const safeUrl = origin + pathname; // for logs and errors: opts.path can carry a secret query
  const headers: Record<string, string> = {};
  if (last?.etag) headers["If-None-Match"] = last.etag;
  const span = startRequestSpan(url, headers);

  // The request span is active for the whole load: an error of this client takes its
  // trace code, report() records on it, and an app's own fetch instrumentation sees it
  // instead of starting a second client span for the same request.
  const load = async (): Promise<Capabilities> => {
    try {
      const request = () => (opts.fetch ?? fetch)(url, { headers, signal: opts.signal });
      const res = await loadStep("network", safeUrl, opts.signal, request);
      span.setAttribute("http.response.status_code", res.status);
      if (res.status === 304 && last) return last.capabilities;
      if (res.status === 304) throw new CapabilitiesLoadError("not-modified", safeUrl, { status: 304 });
      if (!res.ok) throw new CapabilitiesLoadError("http", safeUrl, { status: res.status });
      const body: unknown = await loadStep("parse", safeUrl, opts.signal, () => res.json());
      const entry: CacheEntry = {
        etag: res.headers.get("ETag") ?? undefined,
        capabilities: readCapabilities(body, safeUrl),
      };
      cache.set(url, entry);
      return entry.capabilities;
    } catch (error) {
      if (opts.signal?.aborted) throw error;
      const failure = toCapabilitiesError(error);
      // report() records the failure on the active request span.
      if (!last) throw report(failure);
      report(failure, "warn", REFRESH_FAILED_MESSAGE);
      return last.capabilities;
    }
  };

  try {
    return await context.with(trace.setSpan(context.active(), span), load);
  } catch (error) {
    // report() already recorded a failure of this client on the active request span.
    // An abort and anything else that escapes gets its status here.
    if (!(error instanceof CapabilitiesError)) markFailed(span, error);
    throw error;
  } finally {
    span.end();
  }
}
