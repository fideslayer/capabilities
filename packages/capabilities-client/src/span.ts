import { context, propagation, SpanKind, SpanStatusCode, trace, type Span } from "@opentelemetry/api";
import { CapabilitiesError } from "./errors.js";

/** Starts the client span of one document GET. Writes the span's trace context into `headers`. */
export function startRequestSpan(url: string, headers: Record<string, string>): Span {
  const { pathname } = new URL(url); // no query or credentials: they can carry a secret
  const span = trace.getTracer("capabilities-client").startSpan("GET", {
    kind: SpanKind.CLIENT,
    attributes: { "http.request.method": "GET", "url.path": pathname },
  });
  propagation.inject(trace.setSpan(context.active(), span), headers);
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
