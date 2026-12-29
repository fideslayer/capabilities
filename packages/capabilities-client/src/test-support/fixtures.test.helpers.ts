import { vi } from "vitest";

export const doc = {
  openapi: "3.1.0",
  info: { title: "Example", version: "2.4.0" },
  paths: {
    "/flows": { get: { operationId: "listFlows" } },
    "/flows/{id}": { delete: { operationId: "deleteFlow" } },
  },
  "x-capabilities": ["bulk-export", 42],
};

export const jsonResponse = (body: unknown, etag?: string) =>
  new Response(JSON.stringify(body), { status: 200, headers: etag ? { ETag: etag } : {} });

export const notModified = () => new Response(null, { status: 304 });

/** A fetch mock that rejects when the caller's signal is already aborted. */
export const abortAwareFetch = (response: () => Response) =>
  vi.fn<typeof fetch>((_url, init) =>
    init?.signal?.aborted
      ? Promise.reject(new DOMException("aborted", "AbortError"))
      : Promise.resolve(response()),
  );
