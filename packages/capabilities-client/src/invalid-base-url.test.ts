import { describe, expect, it, vi } from "vitest";
import { CapabilitiesError, clearCapabilitiesCache, documentUrl } from "./index.js";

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
    } finally {
      log.mockRestore();
    }
  });
});
