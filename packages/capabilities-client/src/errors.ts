/** The document is not a usable OpenAPI document. */
export class InvalidCapabilitiesDocument extends Error {
  override readonly name = "InvalidCapabilitiesDocument";
  constructor(
    readonly source: string,
    readonly field: "document" | "info" | "paths",
  ) {
    super(`Invalid OpenAPI document from ${source}: ${field} is missing or not an object`);
  }
}
