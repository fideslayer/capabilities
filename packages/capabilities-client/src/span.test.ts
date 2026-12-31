import { context, propagation, SpanKind } from "@opentelemetry/api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { allowTraceHeaders, clearCapabilitiesCache, loadCapabilities } from "./index.js";
import { doc, jsonResponse, notModified } from "./test-support/fixtures.test.helpers.js";
import { fakePropagator, fakeTracer, SPAN_ID, TRACE_ID, useAsyncLocalStorageContext } from "./test-support/span.test.helpers.js";

beforeEach(() => {
  clearCapabilitiesCache();
  allowTraceHeaders([]);
  useAsyncLocalStorageContext();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  propagation.disable();
  context.disable();
});

describe("request span", () => {
  it("records method, url.path and status, and ends the span", async () => {
    const { startSpan, spans } = fakeTracer();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(doc));

    await loadCapabilities("https://user:pw@span.test", { fetch: fetchMock, path: "/docs?key=secret" });

    expect(startSpan).toHaveBeenCalledWith("GET", {
      kind: SpanKind.CLIENT,
      attributes: { "http.request.method": "GET", "url.path": "/docs" },
    });
    expect(spans[0].setAttribute).toHaveBeenCalledWith("http.response.status_code", 200);
    expect(spans[0].end).toHaveBeenCalledOnce();
    const onSpan = JSON.stringify([startSpan.mock.calls, spans[0].setAttribute.mock.calls]);
    expect(onSpan).not.toMatch(/secret|pw/);
  });

  it("injects the trace context of the request span into the headers", async () => {
    fakeTracer();
    propagation.setGlobalPropagator(fakePropagator);
    allowTraceHeaders(["https://inject.test"]);
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(doc));

    await loadCapabilities("https://inject.test", { fetch: fetchMock });

    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({ traceparent: `00-${TRACE_ID}-${SPAN_ID}-01` });
  });

  it("sends no trace headers to an origin that is not allow-listed", async () => {
    fakeTracer();
    propagation.setGlobalPropagator(fakePropagator);
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(doc));

    await loadCapabilities("https://other-origin.test", { fetch: fetchMock });

    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({});
  });

  it("keeps the span without an error status when 304 serves the cached copy", async () => {
    const { spans } = fakeTracer();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse(doc, '"v1"'));
    fetchMock.mockResolvedValueOnce(notModified());

    const first = await loadCapabilities("https://304-span.test", { fetch: fetchMock });
    expect(await loadCapabilities("https://304-span.test", { fetch: fetchMock })).toBe(first);

    expect(spans[1].setAttribute).toHaveBeenCalledWith("http.response.status_code", 304);
    expect(spans[1].setStatus).not.toHaveBeenCalled();
    expect(spans[1].end).toHaveBeenCalledOnce();
  });
});