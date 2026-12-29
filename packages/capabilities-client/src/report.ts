import { SpanStatusCode, trace } from "@opentelemetry/api";
import type { CapabilitiesError } from "./errors.js";

/**
 * Writes an error of this client once to the console and to the active span.
 * `warn` is for a failure that the caller does not see, because a cached copy is served.
 */
export function report<E extends CapabilitiesError>(error: E, level: "error" | "warn" = "error", message = error.message): E {
  const span = trace.getActiveSpan();
  span?.recordException(error);
  span?.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
  const context = span?.spanContext();
  const ids = context && { trace_id: context.traceId, span_id: context.spanId };
  console[level](message, { code: error.traceCode, error, ...ids });
  return error;
}

// A React render calls documentUrl again and again. A flag, not the URL, so no credentials are kept.
let invalidBaseUrlReported = false;

/** `report` for an invalid base URL: only the first one is written. */
export function reportInvalidBaseUrl<E extends CapabilitiesError>(error: E): E {
  if (!invalidBaseUrlReported) report(error);
  invalidBaseUrlReported = true;
  return error;
}

export function resetInvalidBaseUrlReport(): void {
  invalidBaseUrlReported = false;
}
