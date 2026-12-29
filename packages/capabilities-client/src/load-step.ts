import { CapabilitiesLoadError, type CapabilitiesLoadErrorKind } from "./errors.js";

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
