import { context, propagation, SpanKind, SpanStatusCode, trace, type Span } from "@opentelemetry/api";
import { CapabilitiesError } from "./errors.js";

/** Origins that receive trace headers. None by default: injection is opt-in per origin. */
const allowedOrigins = new Set<string>();

/**
 * Replaces the allow-list of origins that receive trace headers, such as `traceparent`
 * with a registered OpenTelemetry propagator. A cross-origin service must allow those
 * headers in its CORS rules before it is listed: a service without them fails the
 * preflight, and the load fails.
 */
export function allowTraceHeaders(origins: Iterable<string>): void {
  allowedOrigins.clear();
  for (const origin of origins) allowedOrigins.add(origin);
}

/**
 * Starts the client span of one document GET. The span carries the method, `url.path`
 * without the query, and `http.response.status_code` once the response arrives. Writes
 * the span's trace context into `headers`, but only for an origin on the allow-list.
 */
export function startRequestSpan(url: string, headers: Record<string, string>): Span {
  const { origin, pathname } = new URL(url); // no query or credentials: they can carry a secret
  const span = trace.getTracer("capabilities-client").startSpan("GET", {
    kind: SpanKind.CLIENT,
    attributes: { "http.request.method": "GET", "url.path": pathname },
  });
  // The span's own context, not the ambient one: the caller's parent may have ended
  // before this async load reports. Trace headers go only to allow-listed origins.
  if (allowedOrigins.has(origin)) {
    propagation.inject(trace.setSpan(context.active(), span), headers);
  }
  return span;
}

/** Sets error status on the span. Only an error of this client is recorded as an exception; an abort sets the status alone. */
export function markFailed(span: Span, error: unknown): void {
  if (!(error instanceof CapabilitiesError)) {
    span.setStatus({ code: SpanStatusCode.ERROR });
    return;
  }
  span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
  span.recordException(error);
}
