import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCapabilitiesCache, loadCapabilities } from "./index.js";
import { abortAwareFetch, doc, jsonResponse, notModified } from "./test-support/fixtures.test.helpers.js";

beforeEach(() => clearCapabilitiesCache());

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadCapabilities", () => {
  it("reuses the cached document on 304 and sends If-None-Match", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse(doc, '"v1"'))
      .mockResolvedValueOnce(notModified());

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
    const [a, b] = await Promise.all([
      loadCapabilities("https://shared.test"),
      loadCapabilities("https://shared.test"),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
  });

  it("does not let one caller's abort reject another caller", async () => {
    const fetchMock = abortAwareFetch(() => jsonResponse(doc));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    controller.abort();
    const [aborted, plain] = await Promise.allSettled([
      loadCapabilities("https://abort.test", { signal: controller.signal }),
      loadCapabilities("https://abort.test"),
    ]);
    expect(aborted.status).toBe("rejected");
    expect(plain.status).toBe("fulfilled");
  });

  it("keeps the last good value on a network error", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse(doc, '"v1"'))
      .mockRejectedValueOnce(new TypeError("offline"));

    const first = await loadCapabilities("https://offline.test", { fetch: fetchMock });
    const second = await loadCapabilities("https://offline.test", { fetch: fetchMock });

    expect(second).toBe(first);
    expect(second.has("listFlows")).toBe(true);
  });

  it("keeps the last good value on a non-OK status", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse(doc, '"v1"'))
      .mockResolvedValueOnce(new Response("down", { status: 503 }));

    const first = await loadCapabilities("https://503.test", { fetch: fetchMock });
    expect(await loadCapabilities("https://503.test", { fetch: fetchMock })).toBe(first);
  });

  it("throws with the status when nothing is cached", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response("down", { status: 503 }));

    await expect(loadCapabilities("https://empty.test", { fetch: fetchMock })).rejects.toThrow("HTTP 503");
  });

  it("throws a clear error for 304 when nothing is cached", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(notModified());

    await expect(loadCapabilities("https://304.test", { fetch: fetchMock })).rejects.toThrow("304 with no cached copy");
  });

  it("rejects an aborting caller even when a cached copy exists", async () => {
    const fetchMock = abortAwareFetch(() => jsonResponse(doc, '"v1"'));
    await loadCapabilities("https://abort-cached.test", { fetch: fetchMock });
    const controller = new AbortController();
    controller.abort();

    await expect(
      loadCapabilities("https://abort-cached.test", { fetch: fetchMock, signal: controller.signal }),
    ).rejects.toThrow("aborted");
  });
});
