import { AsyncLocalStorage } from "node:async_hooks";
import { context, ROOT_CONTEXT, trace, type Context, type TextMapPropagator, type Tracer } from "@opentelemetry/api";
import { vi, type Mock } from "vitest";

export const TRACE_ID = "1".repeat(32);
export const SPAN_ID = "2".repeat(16);

export interface FakeSpan {
  spanContext: () => { traceId: string; spanId: string; traceFlags: number };
  setAttribute: Mock;
  setStatus: Mock;
  recordException: Mock;
  end: Mock;
}

export const fakeSpan = (): FakeSpan => ({
  spanContext: () => ({ traceId: TRACE_ID, spanId: SPAN_ID, traceFlags: 1 }),
  setAttribute: vi.fn(),
  setStatus: vi.fn(),
  recordException: vi.fn(),
  end: vi.fn(),
});

/** Replaces the global tracer. It keeps each span it starts, in order. */
export function fakeTracer() {
  const spans: FakeSpan[] = [];
  const startSpan = vi.fn(() => {
    const span = fakeSpan();
    spans.push(span);
    return span;
  });
  vi.spyOn(trace, "getTracer").mockReturnValue({ startSpan } as unknown as Tracer);
  return { startSpan, spans };
}

/** A propagator that writes the span id of the given context into `traceparent`. */
export const fakePropagator: TextMapPropagator = {
  inject(ctx, carrier, setter) {
    const span = trace.getSpan(ctx)?.spanContext();
    setter.set(carrier, "traceparent", `00-${span?.traceId}-${span?.spanId}-01`);
  },
  extract: (ctx) => ctx,
  fields: () => ["traceparent"],
};

/**
 * Registers a context manager that keeps the active context in AsyncLocalStorage, like
 * the one the OpenTelemetry SDK registers. Tests need it to activate a span the way a
 * real app does, across awaits.
 */
export function useAsyncLocalStorageContext(): void {
  const storage = new AsyncLocalStorage<Context>();
  context.setGlobalContextManager({
    active: () => storage.getStore() ?? ROOT_CONTEXT,
    with: (ctx, fn, thisArg, ...args) => storage.run(ctx, fn, thisArg, ...args),
    bind: (ctx, target) => storage.run(ctx, () => target),
    enable() {
      return this;
    },
    disable() {
      return this;
    },
  });
}
