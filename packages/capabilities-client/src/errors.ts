/** The document is not a usable OpenAPI document. */
export class InvalidCapabilitiesDocument extends Error {
  override readonly name = "InvalidCapabilitiesDocument";
  constructor(
    readonly source: string,
    readonly field: string,
  ) {
    super(`Invalid OpenAPI document from ${source}: ${field} is missing or not an object`);
  }
}
