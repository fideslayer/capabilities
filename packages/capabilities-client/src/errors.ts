/** The document is not a usable OpenAPI document. */
export class InvalidCapabilitiesDocument extends Error {
  override readonly name = "InvalidCapabilitiesDocument";
  constructor(
    /** The `source` of `parseCapabilities`. From `loadCapabilities`, the document URL without its query. */
    readonly source: string,
    /** The part that is missing or not an object. */
    readonly field: "document" | "info" | "paths",
  ) {
    super(`Invalid OpenAPI document from ${source}: ${field} is missing or not an object`);
  }
}
