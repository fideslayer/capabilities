import { context, propagation, SpanStatusCode } from "@opentelemetry/api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { allowTraceHeaders, clearCapabilitiesCache, loadCapabilities } from "./index.js";
import { abortAwareFetch, doc, jsonResponse } from "./test-support/fixtures.test.helpers.js";
import { fakeTracer, useAsyncLocalStorageContext } from "./test-support/span.test.helpers.js";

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

describe("request span errors", () => {
  it("sets error status and records the exception on a network failure", async () => {
    const { spans } = fakeTracer();
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("offline"));

    await expect(loadCapabilities("https://net-span.test", { fetch: fetchMock })).rejects.toMatchObject({ kind: "network" });

    expect(spans[0].setStatus).toHaveBeenCalledWith({ code: SpanStatusCode.ERROR, message: expect.stringContaining("network error") });
    expect(spans[0].recordException).toHaveBeenCalledWith(expect.objectContaining({ kind: "network" }));
    expect(spans[0].end).toHaveBeenCalledOnce();
  });

  it("sets error status when a failed refresh serves the cached copy", async () => {
    const { spans } = fakeTracer();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse(doc, '"v1"'));
    fetchMock.mockResolvedValueOnce(new Response("down", { status: 503 }));

    const first = await loadCapabilities("https://stale-span.test", { fetch: fetchMock });
    expect(await loadCapabilities("https://stale-span.test", { fetch: fetchMock })).toBe(first);

    expect(warn).toHaveBeenCalledOnce();
    expect(spans[1].setAttribute).toHaveBeenCalledWith("http.response.status_code", 503);
    expect(spans[1].setStatus).toHaveBeenCalledWith({ code: SpanStatusCode.ERROR, message: expect.stringContaining("HTTP 503") });
    expect(spans[1].recordException).toHaveBeenCalledOnce();
    expect(spans[1].end).toHaveBeenCalledOnce();
  });

  it("sets error status without an exception on an abort", async () => {
    const { spans } = fakeTracer();
    const fetchMock = abortAwareFetch(() => jsonResponse(doc));

    await expect(loadCapabilities("https://abort-span.test", { fetch: fetchMock, signal: AbortSignal.abort() })).rejects.toThrow("aborted");

    expect(spans[0].setStatus).toHaveBeenCalledWith({ code: SpanStatusCode.ERROR });
    expect(spans[0].recordException).not.toHaveBeenCalled();
    expect(spans[0].end).toHaveBeenCalledOnce();
  });

  it("records the parse failure on the span", async () => {
    const { spans } = fakeTracer();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response("<html>"));

    await expect(loadCapabilities("https://parse-span.test", { fetch: fetchMock })).rejects.toMatchObject({ kind: "parse" });

    expect(spans[0].setStatus).toHaveBeenCalledWith({ code: SpanStatusCode.ERROR, message: expect.stringContaining("invalid JSON") });
    expect(spans[0].recordException).toHaveBeenCalledWith(expect.objectContaining({ kind: "parse" }));
    expect(spans[0].end).toHaveBeenCalledOnce();
  });
});