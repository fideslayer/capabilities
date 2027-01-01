import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCapabilitiesCache, documentUrl, loadCapabilities } from "./index.js";
import { CapabilitiesLoadError, InvalidBaseUrl } from "./errors.js";

beforeEach(() => clearCapabilitiesCache());
afterEach(() => vi.unstubAllGlobals());

describe("credentials stay out of URLs, messages and requests", () => {
  it("drops credentials from the base and from an absolute path", () => {
    expect(documentUrl("https://user:pass@host.test/registry")).toBe("https://host.test/registry/api-docs/openapi.json");
    expect(documentUrl("https://svc.test", "https://user:pass@other.test/x")).toBe("https://other.test/x");
  });

  it("throws http without credentials in the message or the request", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response("down", { status: 503 }));

    const error = await loadCapabilities("https://user:pass@cred.test", { fetch: fetchMock }).catch((caught) => caught);

    expect(error).toBeInstanceOf(CapabilitiesLoadError);
    expect((error as Error).message).toContain("HTTP 503");
    expect((error as Error).message).not.toContain("user:pass");
    expect(String(fetchMock.mock.calls[0][0])).not.toContain("user:pass");
  });
});

describe("invalid URLs throw a typed error without the value", () => {
  it("throws InvalidBaseUrl for an invalid path, without the path", () => {
    let message = "";
    try {
      documentUrl("https://svc.test", "http://[");
    } catch (caught) {
      message = (caught as Error).message;
    }
    expect(message).not.toContain("http://[");
    expect(() => documentUrl("https://svc.test", "http://[")).toThrow(InvalidBaseUrl);
  });

  it("throws synchronously from loadCapabilities for an invalid path", () => {
    expect(() => loadCapabilities("https://svc.test", { path: "http://[" })).toThrow(InvalidBaseUrl);
  });
});