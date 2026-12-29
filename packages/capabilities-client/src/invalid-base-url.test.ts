import { trace, type Span } from "@opentelemetry/api";
import { describe, expect, it, vi } from "vitest";
import { CapabilitiesError, clearCapabilitiesCache, documentUrl, InvalidBaseUrl, InvalidDocumentUrl } from "./index.js";

describe("documentUrl with an invalid base URL", () => {
  it("throws a typed error and logs once without credentials", () => {
    clearCapabilitiesCache();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const fail = (): unknown => {
        try {
          return documentUrl("https://user:secret@");
        } catch (error) {
          return error;
        }
      };
      const errors = [fail(), fail()];
      expect(errors[0]).toBeInstanceOf(CapabilitiesError);
      expect(errors[0]).toMatchObject({ code: "invalid_base_url" });
      expect(log).toHaveBeenCalledTimes(1);
      // Expands errors, so non-enumerable fields (message, stack, cause) are checked too.
      const seen = JSON.stringify([errors, log.mock.calls], (_key, value: unknown) =>
        value instanceof Error
          ? Object.fromEntries(Object.getOwnPropertyNames(value).map((name) => [name, Reflect.get(value, name)]))
          : value,
      );
      expect(seen).not.toContain("secret");
      clearCapabilitiesCache();
      fail();
      expect(log).toHaveBeenCalledTimes(2);
    } finally {
      log.mockRestore();
    }
  });

  it("records on the active span on every call", () => {
    clearCapabilitiesCache();
    const span = { recordException: vi.fn(), setStatus: vi.fn(), spanContext: () => ({ traceId: "t", spanId: "s" }) };
    const active = vi.spyOn(trace, "getActiveSpan").mockReturnValue(span as unknown as Span);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(() => documentUrl("nope")).toThrow();
      expect(() => documentUrl("nope")).toThrow();
      expect(span.recordException).toHaveBeenCalledTimes(2);
      expect(span.setStatus).toHaveBeenCalledTimes(2);
      expect(log).toHaveBeenCalledTimes(1);
    } finally {
      active.mockRestore();
      log.mockRestore();
    }
  });

  it("reports a bad path as invalid_document_url, and a base that cannot be a base as invalid_base_url", () => {
    clearCapabilitiesCache();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(() => documentUrl("https://host.test", "http://[")).toThrow(InvalidDocumentUrl);
      expect(log).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ error: expect.objectContaining({ code: "invalid_document_url" }) }));
      expect(() => documentUrl("localhost:8080")).toThrow(InvalidBaseUrl);
    } finally {
      log.mockRestore();
    }
  });
});
