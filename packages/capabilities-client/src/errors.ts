/** Every error class and error message of this client lives in this file. */

/** The step of a load that failed. */
export type CapabilitiesLoadErrorKind = "network" | "http" | "not-modified" | "parse";

const loadMessages: Record<CapabilitiesLoadErrorKind, (status?: number) => string> = {
  network: () => "network error",
  http: (status) => `HTTP ${status}`,
  "not-modified": () => "304 with no cached copy",
  parse: () => "invalid JSON",
};

/** A failed load of the OpenAPI document. An abort of the caller's signal is never wrapped in this class. */
export class CapabilitiesLoadError extends Error {
  override readonly name = "CapabilitiesLoadError";
  /** The HTTP status, for the `http` and `not-modified` kinds. */
  readonly status: number | undefined;
  constructor(
    /** The step that failed. */
    readonly kind: CapabilitiesLoadErrorKind,
    /** The document URL without its query. */
    readonly url: string,
    options: { status?: number; cause?: unknown } = {},
  ) {
    super(`Failed to load capabilities from ${url}: ${loadMessages[kind](options.status)}`, { cause: options.cause });
    this.status = options.status;
  }
}

/** Runs one load step. A failure becomes a `CapabilitiesLoadError`; an abort stays as it is. */
export async function loadStep<T>(
  kind: CapabilitiesLoadErrorKind,
  url: string,
  signal: AbortSignal | undefined,
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new CapabilitiesLoadError(kind, url, { cause });
  }
}

/** The document is not a usable OpenAPI document. */
export class InvalidCapabilitiesDocument extends Error {
  override readonly name = "InvalidCapabilitiesDocument";
  constructor(
    /** The `source` of `parseCapabilities`. From `loadCapabilities`, the document URL without its query. */
    readonly source: string,
    /** The part that is not usable. `paths` may be missing, but must be an object when present. */
    readonly field: "document" | "info" | "paths",
  ) {
    const problem = field === "paths" ? "is not an object" : "is missing or not an object";
    super(`Invalid OpenAPI document from ${source}: ${field} ${problem}`);
  }
}
