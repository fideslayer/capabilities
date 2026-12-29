import { describe, expect, it } from "vitest";
import { documentUrl } from "./index.js";
import { parseCapabilities } from "./parse.js";
import { doc } from "./fixtures.test.helpers.js";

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
