import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCapabilitiesCache, loadCapabilities } from "./index.js";
import { abortAwareFetch, doc, jsonResponse, notModified } from "./test-support/fixtures.test.helpers.js";

beforeEach(() => clearCapabilitiesCache());

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("loadCapabilities", () => {
  it("reuses the cached document on 304 and sends If-None-Match", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse(doc, '"v1"'));
    fetchMock.mockResolvedValueOnce(notModified());

    const first = await loadCapabilities("https://reuse.test", { fetch: fetchMock });
    const second = await loadCapabilities("https://reuse.test", { fetch: fetchMock });

    expect(second).toBe(first);
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({});
    expect(fetchMock.mock.calls[1][1]?.headers).toEqual({ "If-None-Match": '"v1"' });
    expect(fetchMock.mock.calls[0][0]).toBe("https://reuse.test/api-docs/openapi.json");
  });

  it("shares one request between concurrent plain calls", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(doc));
    vi.stubGlobal("fetch", fetchMock);
    const url = "https://shared.test";
    const [a, b] = await Promise.all([loadCapabilities(url), loadCapabilities(url)]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
  });

  it("does not let one caller's abort reject another caller", async () => {
    const fetchMock = abortAwareFetch(() => jsonResponse(doc));
    vi.stubGlobal("fetch", fetchMock);
    const signal = AbortSignal.abort();
    const [aborted, plain] = await Promise.allSettled([
      loadCapabilities("https://abort.test", { signal }),
      loadCapabilities("https://abort.test"),
    ]);
    expect(aborted.status).toBe("rejected");
    expect(plain.status).toBe("fulfilled");
  });

  it("keeps the last good value on a network error", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse(doc, '"v1"'));
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));

    const first = await loadCapabilities("https://offline.test", { fetch: fetchMock });
    const second = await loadCapabilities("https://offline.test", { fetch: fetchMock });

    expect(second).toBe(first);
    expect(second.has("listFlows")).toBe(true);
  });

  it("keeps the last good value on a non-OK status", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse(doc, '"v1"'));
    fetchMock.mockResolvedValueOnce(new Response("down", { status: 503 }));

    const first = await loadCapabilities("https://503.test", { fetch: fetchMock });
    expect(await loadCapabilities("https://503.test", { fetch: fetchMock })).toBe(first);
  });

  it("rejects an aborting caller even when a cached copy exists", async () => {
    const fetchMock = abortAwareFetch(() => jsonResponse(doc, '"v1"'));
    await loadCapabilities("https://abort-cached.test", { fetch: fetchMock });
    const opts = { fetch: fetchMock, signal: AbortSignal.abort() };

    await expect(loadCapabilities("https://abort-cached.test", opts)).rejects.toThrow("aborted");
  });

  it("loads a document of 120 operations with one request", async () => {
    const paths = Object.fromEntries(Array.from({ length: 120 }, (_, i) => [`/items/${i}`, { get: { operationId: `op${i}` } }]));
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ ...doc, paths }));

    const caps = await loadCapabilities("https://many.test", { fetch: fetchMock });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(caps.has("op0")).toBe(true);
    expect(caps.has("op119")).toBe(true);
  });
});