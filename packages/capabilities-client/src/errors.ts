export type CapabilitiesErrorCode = "invalid_base_url";

export const INVALID_BASE_URL_MESSAGE =
  "capabilities: baseUrl is not an absolute URL; pass one such as https://host/registry";

/** An error of this client. It holds no URL and no original error, because both can carry credentials. */
export class CapabilitiesError extends Error {
  readonly code: CapabilitiesErrorCode;

  constructor(code: CapabilitiesErrorCode, message: string) {
    super(message);
    this.name = "CapabilitiesError";
    this.code = code;
  }
}
