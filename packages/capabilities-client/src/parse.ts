import semver from "semver";

export interface Capabilities {
  /** The service SemVer from `info.version`, or undefined when missing. */
  readonly version: string | undefined;
  /** True when an `operationId` exists in the document. */
  has(operationId: string): boolean;
  /** True when a name exists in the top-level `x-capabilities` list. */
  hasCapability(name: string): boolean;
  /** True when `version` is a valid SemVer and is >= `minVersion`. */
  satisfies(minVersion: string): boolean;
}

const HTTP_METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Builds the capability set from an OpenAPI document. Pure, no I/O. */
export function parseCapabilities(doc: unknown): Capabilities {
  const root = isObject(doc) ? doc : {};
  const info = isObject(root.info) ? root.info : {};
  const version = typeof info.version === "string" ? info.version : undefined;

  const operationIds = new Set<string>();
  for (const item of Object.values(isObject(root.paths) ? root.paths : {})) {
    if (!isObject(item)) continue;
    for (const method of HTTP_METHODS) {
      const operation = item[method];
      if (isObject(operation) && typeof operation.operationId === "string") {
        operationIds.add(operation.operationId);
      }
    }
  }

  const names = new Set<string>(
    Array.isArray(root["x-capabilities"])
      ? root["x-capabilities"].filter((name): name is string => typeof name === "string")
      : [],
  );

  return {
    version,
    has: (operationId) => operationIds.has(operationId),
    hasCapability: (name) => names.has(name),
    satisfies: (minVersion) => {
      const current = version === undefined ? null : semver.valid(version);
      const wanted = semver.valid(minVersion);
      return current !== null && wanted !== null && semver.gte(current, wanted);
    },
  };
}
