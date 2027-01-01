import semver from "semver";
import { InvalidCapabilitiesDocument, toCapabilitiesError } from "./errors.js";
import { report } from "./report.js";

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

/**
 * Builds the capability set from an OpenAPI document. Pure, no I/O. `source` names the document in errors.
 * Throws when the document or `info` is not an object, or `paths` is present and not an object. */
export function parseCapabilities(doc: unknown, source = "input"): Capabilities {
  try {
    return readCapabilities(doc, source);
  } catch (error) {
    throw report(toCapabilitiesError(error));
  }
}

/** `parseCapabilities` without the report, for a caller that reports the error itself. */
export function readCapabilities(doc: unknown, source: string): Capabilities {
  if (!isObject(doc)) throw new InvalidCapabilitiesDocument(source, "document");
  const { info, paths = {} } = doc;
  if (!isObject(info)) throw new InvalidCapabilitiesDocument(source, "info");
  if (!isObject(paths)) throw new InvalidCapabilitiesDocument(source, "paths");
  const version = typeof info.version === "string" ? info.version : undefined;

  const operationIds = new Set<string>();
  for (const item of Object.values(paths)) {
    if (!isObject(item)) continue;
    for (const method of HTTP_METHODS) {
      const operation = item[method];
      if (isObject(operation) && typeof operation.operationId === "string") {
        operationIds.add(operation.operationId);
      }
    }
  }

  const names = new Set<string>(
    Array.isArray(doc["x-capabilities"])
      ? doc["x-capabilities"].filter((name): name is string => typeof name === "string")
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
