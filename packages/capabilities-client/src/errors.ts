/** Every error class and error message of this client lives in this file. */
import { trace } from "@opentelemetry/api";

/** Base of every error of this client. Its message ends with its trace code. */
export class CapabilitiesError extends Error {
  /** The trace id of the active OpenTelemetry span, or a random code when no span is active. */
  readonly traceCode: string;
  constructor(problem: string, nextStep: string, options?: ErrorOptions) {
    const span = trace.getActiveSpan()?.spanContext();
    const code = span?.traceId ?? Math.random().toString(16).slice(2, 10);
    super(`${problem}. ${nextStep} (code ${code})`, options);
    this.traceCode = code;
  }
}

/** The step of a load that failed. */
export type CapabilitiesLoadErrorKind = "network" | "http" | "not-modified" | "parse";

type Message = [problem: string, nextStep: string];

const loadMessages: Record<CapabilitiesLoadErrorKind, (status?: number) => Message> = {
  network: () => ["network error", "Check the connection and that the service is up"],
  http: (status) => [`HTTP ${status}`, "Check the baseUrl and path, and that the service is up"],
  "not-modified": () => ["304 with no cached copy", "Check that no proxy adds If-None-Match"],
  parse: () => ["invalid JSON", "Check that the path points to the OpenAPI JSON document"],
};

/** A failed load of the OpenAPI document. An abort of the caller's signal is never wrapped in this class. */
export class CapabilitiesLoadError extends CapabilitiesError {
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
    const [problem, nextStep] = loadMessages[kind](options.status);
    super(`Failed to load capabilities from ${url}: ${problem}`, nextStep, { cause: options.cause });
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
export class InvalidCapabilitiesDocument extends CapabilitiesError {
  override readonly name = "InvalidCapabilitiesDocument";
  constructor(
    /** The `source` of `parseCapabilities`. From `loadCapabilities`, the document URL without its query. */
    readonly source: string,
    /** The part that is not usable. `paths` may be missing, but must be an object when present. */
    readonly field: "document" | "info" | "paths",
  ) {
    const problem = field === "paths" ? "is not an object" : "is missing or not an object";
    super(
      `Invalid OpenAPI document from ${source}: ${field} ${problem}`,
      "Serve an OpenAPI object with an info object, and paths as an object or not at all",
    );
  }
}

/** `baseUrl` or `path` does not make a URL. The values are not in the message: they can carry a secret. */
export class InvalidBaseUrl extends CapabilitiesError {
  override readonly name = "InvalidBaseUrl";
  constructor() {
    super("Invalid capabilities URL", "Pass an absolute baseUrl, for example https://api.example.com");
  }
}

/** A failure that no other class of this client covers. */
export class UnknownCapabilitiesError extends CapabilitiesError {
  override readonly name = "UnknownCapabilitiesError";
  constructor(cause: unknown) {
    super("Failed to load capabilities", "Retry, and report the code if it fails again", { cause });
  }
}

/** The warning for a failed refresh that serves the cached copy. */
export const REFRESH_FAILED_MESSAGE = "capabilities refresh failed, serving cached copy";

/** Keeps an error of this client as it is, and wraps any other value. */
export const toCapabilitiesError = (value: unknown): CapabilitiesError =>
  value instanceof CapabilitiesError ? value : new UnknownCapabilitiesError(value);
