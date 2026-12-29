import { describe, expect, it, vi } from "vitest";
import { cachedCapabilities, documentUrl, InvalidBaseUrl, loadCapabilities } from "./index.js";
import { InvalidCapabilitiesDocument } from "./errors.js";
import { parseCapabilities } from "./parse.js";
import { doc, jsonResponse } from "./test-support/fixtures.test.helpers.js";

describe("documentUrl", () => {
  it("keeps the base path prefix", () => {
    expect(documentUrl("https://host.test/registry")).toBe("https://host.test/registry/api-docs/openapi.json");
    expect(documentUrl("https://host.test/registry/", "/spec.json")).toBe("https://host.test/registry/spec.json");
    expect(documentUrl("https://host.test")).toBe("https://host.test/api-docs/openapi.json");
  });

  it("keeps the path prefix when the base has a query or fragment", () => {
    expect(documentUrl("https://host.test/registry?t=1")).toBe("https://host.test/registry/api-docs/openapi.json");
    expect(documentUrl("https://host.test/registry#top")).toBe("https://host.test/registry/api-docs/openapi.json");
    expect(documentUrl("https://u:p@host.test/registry")).toBe("https://host.test/registry/api-docs/openapi.json");
  });

  it("resolves a protocol-relative path under the base prefix", () => {
    expect(documentUrl("https://host.test/registry", "//other.test/x")).toBe("https://host.test/registry/other.test/x");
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
    expect(parseCapabilities({ info: {} }).version).toBeUndefined();
    expect(parseCapabilities({ info: {} }).satisfies("1.0.0")).toBe(false);
    expect(parseCapabilities({ info: { version: "not-semver" } }).satisfies("1.0.0")).toBe(false);
  });

  it("throws a typed error that names the source and the bad field", () => {
    expect(() => parseCapabilities(null)).toThrow(InvalidCapabilitiesDocument);
    expect(() => parseCapabilities({}, "https://x.test/spec")).toThrow("from https://x.test/spec: info is missing");
    expect(() => parseCapabilities({ info: {}, paths: [] })).toThrow("paths is not an object");
  });

  it("surfaces a malformed document with its URL when nothing is cached", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse({ message: "not found" }));

    await expect(loadCapabilities("https://bad.test", { fetch: fetchMock })).rejects.toThrow(
      "from https://bad.test/api-docs/openapi.json: info is missing",
    );
    const message = expect.stringContaining("from https://bad.test/api-docs/openapi.json: info is missing");
    expect(log).toHaveBeenCalledWith(message, expect.objectContaining({ trace_id: expect.any(String) }));
    log.mockRestore();
  });

  it("logs the error when it returns the cached copy", async () => {
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse(doc)).mockResolvedValueOnce(jsonResponse({}));
    await loadCapabilities("https://stale.test", { fetch: fetchMock });

    expect((await loadCapabilities("https://stale.test", { fetch: fetchMock })).version).toBe("2.4.0");
    expect(log).toHaveBeenCalledWith("capabilities refresh failed, serving cached copy", {
      url: "https://stale.test/api-docs/openapi.json",
      error: expect.any(InvalidCapabilitiesDocument),
    });
    log.mockRestore();
  });

  it("keeps a query in opts.path out of the logs", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse({}));

    await expect(loadCapabilities("https://query.test", { path: "spec?key=s3cret", fetch: fetchMock })).rejects.toThrow();
    expect(fetchMock.mock.calls[0][0]).toBe("https://query.test/spec?key=s3cret");
    expect(JSON.stringify(log.mock.calls)).not.toContain("s3cret");
    log.mockRestore();
  });

  it("throws InvalidBaseUrl without the value", () => {
    expect(() => cachedCapabilities("s3cret")).toThrow(InvalidBaseUrl);
  });

  it("compares versions by SemVer", () => {
    const caps = parseCapabilities(doc);

    expect(caps.satisfies("2.3.9")).toBe(true);
    expect(caps.satisfies("2.4.0")).toBe(true);
    expect(caps.satisfies("2.4.1")).toBe(false);
    expect(caps.satisfies("bogus")).toBe(false);
  });
});
