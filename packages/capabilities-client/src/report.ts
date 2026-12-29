import { SpanStatusCode, trace } from "@opentelemetry/api";
import type { CapabilitiesError } from "./errors.js";

/**
 * Records an error of this client on the active span, and writes it to the console unless `log` is false.
 * `warn` is for a failure that the caller does not see, because a cached copy is served.
 */
export function report<E extends CapabilitiesError>(error: E, level: "error" | "warn" = "error", message = error.message, log = true): E {
  const span = trace.getActiveSpan();
  span?.recordException(error);
  span?.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
  const context = span?.spanContext();
  const ids = context && { trace_id: context.traceId, span_id: context.spanId };
  if (log) console[level](message, { traceCode: error.traceCode, error, ...ids });
  return error;
}

// A React render calls documentUrl again and again. Error names, not URLs, so no credentials are kept.
const loggedUrlErrors = new Set<string>();

/** `report` for a URL that cannot be built: each class is written to the console once, and always to the span. */
export function reportInvalidUrl<E extends CapabilitiesError>(error: E): E {
  report(error, "error", error.message, !loggedUrlErrors.has(error.name));
  loggedUrlErrors.add(error.name);
  return error;
}

export function resetInvalidUrlReport(): void {
  loggedUrlErrors.clear();
}
