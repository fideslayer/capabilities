// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import { CapabilitiesError, clearCapabilitiesCache, documentUrl, loadCapabilities, parseCapabilities } from "./index.js";
import { RequiresCapability, useCapabilities } from "./react.js";

const doc = {
  openapi: "3.1.0",
  info: { title: "Example", version: "2.4.0" },
  paths: {
    "/flows": { get: { operationId: "listFlows" } },
    "/flows/{id}": { delete: { operationId: "deleteFlow" } },
  },
  "x-capabilities": ["bulk-export", 42],
};

const jsonResponse = (body: unknown, etag?: string) =>
  new Response(JSON.stringify(body), { status: 200, headers: etag ? { ETag: etag } : {} });

const notModified = () => new Response(null, { status: 304 });

const BASE = "https://svc.test";

beforeEach(() => {
  clearCapabilitiesCache();
});

afterEach(() => {
  cleanup();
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
    const fetchMock = vi.fn<typeof fetch>((_url, init) =>
      init?.signal?.aborted ? Promise.reject(new DOMException("aborted", "AbortError")) : Promise.resolve(jsonResponse(doc)),
    );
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

    const error = await loadCapabilities("https://304.test", { fetch: fetchMock }).catch((caught) => caught);
    expect(error).toBeInstanceOf(CapabilitiesError);
    expect(error.code).toBe("not_modified_without_cache");
    expect(error.message).toContain("304 with no cached copy");
  });

  it("throws http_status without credentials in the message", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response("down", { status: 503 }));

    const error = await loadCapabilities("https://user:pass@cred.test", { fetch: fetchMock }).catch((caught) => caught);
    expect(error).toBeInstanceOf(CapabilitiesError);
    expect(error.code).toBe("http_status");
    expect(error.message).toContain("HTTP 503");
    expect(error.message).not.toContain("user:pass");
    expect(String(fetchMock.mock.calls[0][0])).not.toContain("user:pass");
  });

  it("rejects an aborting caller even when a cached copy exists", async () => {
    const fetchMock = vi.fn<typeof fetch>((_url, init) =>
      init?.signal?.aborted
        ? Promise.reject(new DOMException("aborted", "AbortError"))
        : Promise.resolve(jsonResponse(doc, '"v1"')),
    );
    await loadCapabilities("https://abort-cached.test", { fetch: fetchMock });
    const controller = new AbortController();
    controller.abort();

    await expect(
      loadCapabilities("https://abort-cached.test", { fetch: fetchMock, signal: controller.signal }),
    ).rejects.toThrow("aborted");
  });

  it("loads a document with 150 operations in one request", async () => {
    const paths = Object.fromEntries(
      Array.from({ length: 150 }, (_, i) => [`/items/${i}`, { get: { operationId: `op${i}` } }]),
    );
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse({ ...doc, paths }));

    const caps = await loadCapabilities("https://large.test", { fetch: fetchMock });

    expect(caps.has("op0")).toBe(true);
    expect(caps.has("op149")).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("documentUrl", () => {
  it("keeps the base path prefix", () => {
    expect(documentUrl("https://host.test/registry")).toBe("https://host.test/registry/api-docs/openapi.json");
    expect(documentUrl("https://host.test/registry/", "/spec.json")).toBe("https://host.test/registry/spec.json");
    expect(documentUrl("https://host.test")).toBe("https://host.test/api-docs/openapi.json");
  });

  it("keeps the path prefix when the base has a query or fragment", () => {
    expect(documentUrl("https://host.test/registry?t=1")).toBe("https://host.test/registry/api-docs/openapi.json");
    expect(documentUrl("https://host.test/registry#top")).toBe("https://host.test/registry/api-docs/openapi.json");
  });

  it("resolves a protocol-relative path under the base prefix", () => {
    expect(documentUrl("https://host.test/registry", "//other.test/x")).toBe("https://host.test/registry/other.test/x");
  });

  it("throws invalid_document_url for an invalid path, without the path", () => {
    const error = (() => {
      try {
        documentUrl(BASE, "http://[");
      } catch (caught) {
        return caught;
      }
    })();
    expect(error).toBeInstanceOf(CapabilitiesError);
    expect((error as CapabilitiesError).code).toBe("invalid_document_url");
    expect((error as CapabilitiesError).name).toBe("CapabilitiesError");
    expect((error as Error).message).not.toContain("http://[");
  });

  it("throws invalid_document_url for a localhost:8080 base", () => {
    expect(() => documentUrl("localhost:8080")).toThrow(CapabilitiesError);
  });

  it("drops credentials from the base and from an absolute path", () => {
    expect(documentUrl("https://user:pass@host.test/registry")).toBe("https://host.test/registry/api-docs/openapi.json");
    expect(documentUrl(BASE, "https://user:pass@other.test/x")).toBe("https://other.test/x");
  });

  it("throws synchronously from loadCapabilities for an invalid path", () => {
    expect(() => loadCapabilities(BASE, { path: "http://[" })).toThrow(CapabilitiesError);
  });
});

describe("parseCapabilities", () => {
  it("collects operationIds and string x-capabilities only", () => {
    const caps = parseCapabilities(doc);

    expect(caps.version).toBe("2.4.0");
    expect(caps.has("listFlows")).toBe(true);
    expect(caps.has("deleteFlow")).toBe(true);
    expect(caps.has("missing")).toBe(false);
    expect(caps.hasCapability("bulk-export")).toBe(true);
    expect(caps.hasCapability("42")).toBe(false);
  });

  it("returns false for satisfies when the version is missing or invalid", () => {
    expect(parseCapabilities({}).version).toBeUndefined();
    expect(parseCapabilities({}).satisfies("1.0.0")).toBe(false);
    expect(parseCapabilities({ info: { version: "not-semver" } }).satisfies("1.0.0")).toBe(false);
    expect(parseCapabilities(null).has("anything")).toBe(false);
  });

  it("compares versions by SemVer", () => {
    const caps = parseCapabilities(doc);

    expect(caps.satisfies("2.3.9")).toBe(true);
    expect(caps.satisfies("2.4.0")).toBe(true);
    expect(caps.satisfies("2.4.1")).toBe(false);
    expect(caps.satisfies("bogus")).toBe(false);
  });
});

describe("react adapter", () => {
  it("useCapabilities reports loading, then the capabilities", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(doc)));

    const { result } = renderHook(() => useCapabilities(BASE));
    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.capabilities?.hasCapability("bulk-export")).toBe(true);
    expect(result.current.error).toBeUndefined();
  });

  it("useCapabilities starts from the cached value without loading", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockImplementation(() => Promise.resolve(jsonResponse(doc))));
    await loadCapabilities(BASE);

    const { result } = renderHook(() => useCapabilities(BASE));

    expect(result.current.loading).toBe(false);
    expect(result.current.capabilities?.has("listFlows")).toBe(true);
  });

  it("renders children when the capability exists", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(doc)));

    render(
      <RequiresCapability baseUrl={BASE} cap="bulk-export" operation="listFlows" minVersion="2.0.0" fallback={<p>fallback</p>}>
        <p>child</p>
      </RequiresCapability>,
    );

    expect(screen.getByText("fallback")).toBeTruthy();
    expect(await screen.findByText("child")).toBeTruthy();
    expect(screen.queryByText("fallback")).toBeNull();
  });

  it("renders fallback when one requirement is missing", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(doc)));

    render(
      <RequiresCapability baseUrl={BASE} cap="bulk-export" minVersion="3.0.0" fallback={<p>fallback</p>}>
        <p>child</p>
      </RequiresCapability>,
    );

    expect(await screen.findByText("fallback")).toBeTruthy();
    expect(screen.queryByText("child")).toBeNull();
  });

  it("renders fallback when loading fails", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new TypeError("offline")));

    render(
      <RequiresCapability baseUrl="https://fail.test" cap="bulk-export" fallback={<p>fallback</p>}>
        <p>child</p>
      </RequiresCapability>,
    );

    await waitFor(() => expect(screen.getByText("fallback")).toBeTruthy());
    expect(screen.queryByText("child")).toBeNull();
  });
});
