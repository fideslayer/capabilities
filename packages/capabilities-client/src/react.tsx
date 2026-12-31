import { useEffect, useState, type ReactNode } from "react";
import { toCapabilitiesError, type CapabilitiesError } from "./errors.js";
import { cachedCapabilities, loadCapabilities, type Capabilities } from "./index.js";

export interface CapabilitiesState {
  capabilities: Capabilities | undefined;
  error: CapabilitiesError | undefined;
  loading: boolean;
}

// Starts from the cached value, so a remount does not show loading again.
// cachedCapabilities throws InvalidBaseUrl synchronously, during render: React does not
// put it in `error`.
const initialState = (baseUrl: string): CapabilitiesState => {
  const capabilities = cachedCapabilities(baseUrl);
  return { capabilities, error: undefined, loading: capabilities === undefined };
};

/**
 * Loads the capabilities of `baseUrl`. Ignores results after unmount or a `baseUrl` change.
 * A load failure lands in `error`, wrapped by `toCapabilitiesError`. It passes no signal,
 * so it never aborts.
 */
export function useCapabilities(baseUrl: string): CapabilitiesState {
  const [state, setState] = useState<CapabilitiesState>(() => initialState(baseUrl));

  useEffect(() => {
    let active = true;
    setState(initialState(baseUrl));
    loadCapabilities(baseUrl).then(
      (capabilities) => {
        if (active) setState({ capabilities, error: undefined, loading: false });
      },
      (error: unknown) => {
        if (active) {
          setState({
            capabilities: undefined,
            error: toCapabilitiesError(error),
            loading: false,
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [baseUrl]);

  return state;
}

export interface RequiresCapabilityProps {
  baseUrl: string;
  /** A name from `x-capabilities`. */
  cap?: string;
  /** An `operationId` that must exist. */
  operation?: string;
  /** A SemVer the service version must reach. */
  minVersion?: string;
  fallback?: ReactNode;
  children?: ReactNode;
}

/** Renders children when every given requirement is met. Otherwise renders `fallback`, also while loading. */
export function RequiresCapability({
  baseUrl,
  cap,
  operation,
  minVersion,
  fallback = null,
  children,
}: RequiresCapabilityProps) {
  const { capabilities } = useCapabilities(baseUrl);
  const met =
    capabilities !== undefined &&
    (cap === undefined || capabilities.hasCapability(cap)) &&
    (operation === undefined || capabilities.has(operation)) &&
    (minVersion === undefined || capabilities.satisfies(minVersion));

  return <>{met ? children : fallback}</>;
}
