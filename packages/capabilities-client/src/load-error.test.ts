import { trace } from "@opentelemetry/api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCapabilitiesCache, loadCapabilities } from "./index.js";
import { notModified } from "./test-support/fixtures.test.helpers.js";

beforeEach(() => clearCapabilitiesCache());

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("loadCapabilities errors", () => {
  it("throws with the status when nothing is cached", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response("down", { status: 503 }));

    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const span = trace.wrapSpanContext({ traceId: "1".repeat(32), spanId: "2".repeat(16), traceFlags: 1 });
    vi.spyOn(trace, "getActiveSpan").mockReturnValue(span);
    const record = vi.spyOn(span, "recordException");

    await expect(loadCapabilities("https://empty.test", { fetch: fetchMock })).rejects.toThrow("HTTP 503");
    expect(log.mock.calls[0][1]).toMatchObject({ trace_id: "1".repeat(32), span_id: "2".repeat(16) });
    expect(record).toHaveBeenCalledOnce();
  });

  it("throws a clear error for 304 when nothing is cached", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(notModified());

    await expect(loadCapabilities("https://304.test", { fetch: fetchMock })).rejects.toThrow("304 with no cached copy");
  });

  it.each([
    ["network", () => Promise.reject(new TypeError("offline"))],
    ["parse", () => Promise.resolve(new Response("<html>"))],
  ] as const)("throws a CapabilitiesLoadError of kind %s", async (kind, fetch) => {
    await expect(loadCapabilities(`https://${kind}.test`, { fetch })).rejects.toMatchObject({ kind });
  });
});