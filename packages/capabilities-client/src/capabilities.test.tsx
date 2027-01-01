// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import { clearCapabilitiesCache, loadCapabilities } from "./index.js";
import { CapabilitiesLoadError, InvalidBaseUrl } from "./errors.js";
import { RequiresCapability, useCapabilities } from "./react.js";
import { doc, jsonResponse } from "./test-support/fixtures.test.helpers.js";

const BASE = "https://svc.test";

beforeEach(() => {
  clearCapabilitiesCache();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("loadCapabilities", () => {
  it("loads a document with 150 operations in one request", async () => {
    const paths = Object.fromEntries(Array.from({ length: 150 }, (_, i) => [`/items/${i}`, { get: { operationId: `op${i}` } }]));
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(jsonResponse({ ...doc, paths }));
    const caps = await loadCapabilities("https://large.test", { fetch: fetchMock });
    expect(caps.has("op0")).toBe(true);
    expect(caps.has("op149")).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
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

  it("useCapabilities reports an invalid base URL without fetching", () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useCapabilities("https://u:p@"));

    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeInstanceOf(InvalidBaseUrl);
    expect(String(result.current.error)).not.toContain("u:p");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("RequiresCapability calls onError once with the load error", async () => {
    const failure = new TypeError("offline");
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(failure));
    const onError = vi.fn();

    render(
      <RequiresCapability baseUrl="https://fail-cb.test" cap="bulk-export" fallback={<p>fallback</p>} onError={onError}>
        <p>child</p>
      </RequiresCapability>,
    );

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    const reported = onError.mock.calls[0][0];
    expect(reported).toBeInstanceOf(CapabilitiesLoadError);
    expect((reported as CapabilitiesLoadError).cause).toBe(failure);
    expect(screen.getByText("fallback")).toBeTruthy();
  });

  it("RequiresCapability calls onError for an invalid base URL", () => {
    const onError = vi.fn();

    render(
      <RequiresCapability baseUrl="https://u:p@" fallback={<p>fallback</p>} onError={onError}>
        <p>child</p>
      </RequiresCapability>,
    );

    expect(onError).toHaveBeenCalledTimes(1);
    expect(String(onError.mock.calls[0][0])).not.toContain("u:p");
    expect(screen.getByText("fallback")).toBeTruthy();
  });

  it("gives a typed error when loading fails", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new TypeError("offline")));
    const { result } = renderHook(() => useCapabilities("https://typed.test"));
    await waitFor(() => expect(result.current.error).toBeInstanceOf(CapabilitiesLoadError));
  });
});
