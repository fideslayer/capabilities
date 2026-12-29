import { InvalidBaseUrl, InvalidDocumentUrl } from "./errors.js";
import { reportInvalidUrl } from "./report.js";

/**
 * Resolves the document path under `baseUrl`, keeping any path prefix:
 * `https://host/registry` + `/api-docs/openapi.json` -> `https://host/registry/api-docs/openapi.json`.
 * The base credentials, query and fragment are dropped. Leading slashes in `path` are ignored, so `//host/x` resolves to `host/x` under the base.
 * A bad `baseUrl` throws {@link InvalidBaseUrl}, a bad `path` throws {@link InvalidDocumentUrl}. Only the first of each is logged.
 */
export function documentUrl(baseUrl: string, path = "/api-docs/openapi.json"): string {
  let base: URL;
  try {
    base = new URL(baseUrl);
    base.username = base.password = ""; // the URL is logged
    base.search = "";
    base.hash = "";
    if (!base.pathname.endsWith("/")) base.pathname += "/";
    new URL(".", base); // throws for a base such as `localhost:8080`
  } catch {
    throw reportInvalidUrl(new InvalidBaseUrl()); // no cause: it can hold the raw input
  }
  try {
    return new URL(path.replace(/^\/+/, ""), base).toString();
  } catch {
    throw reportInvalidUrl(new InvalidDocumentUrl());
  }
}
