export type CapabilitiesErrorCode = "invalid_document_url" | "not_modified_without_cache" | "http_status";

export class CapabilitiesError extends Error {
  readonly code: CapabilitiesErrorCode;

  constructor(code: CapabilitiesErrorCode, message: string) {
    super(message);
    this.name = "CapabilitiesError";
    this.code = code;
  }
}

// The message holds no URL, path or cause: either may carry credentials.
export const invalidDocumentUrl = () =>
  new CapabilitiesError(
    "invalid_document_url",
    "Invalid capabilities document URL: check the path option and that baseUrl is an http(s) URL",
  );
