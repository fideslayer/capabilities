import { useEffect, useRef, useState, type ReactNode } from "react";
import { InvalidBaseUrl, toCapabilitiesError, type CapabilitiesError } from "./errors.js";
import { cachedCapabilities, loadCapabilities, type Capabilities } from "./index.js";

export interface CapabilitiesState {
  capabilities: Capabilities | undefined;
  error: CapabilitiesError | undefined;
  loading: boolean;
}

// One shared instance: a new Error per effect run would make onError fire again.
const invalidBaseUrl = new InvalidBaseUrl();

// Starts from the cached value, so a remount does not show loading again.
const initialState = (baseUrl: string): CapabilitiesState => {
  try {
    const capabilities = cachedCapabilities(baseUrl);
    return { capabilities, error: undefined, loading: capabilities === undefined };
  } catch {
    // The TypeError carries the raw baseUrl, which can hold credentials, so it is not kept.
    return { capabilities: undefined, error: invalidBaseUrl, loading: false };
  }
};

/** Loads the capabilities of `baseUrl`. Ignores results after unmount or a `baseUrl` change. */
export function useCapabilities(baseUrl: string): CapabilitiesState {
  const [state, setState] = useState<CapabilitiesState>(() => initialState(baseUrl));

  useEffect(() => {
    let active = true;
    const initial = initialState(baseUrl);
    setState(initial);
    if (initial.error) return;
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
  /** Called once per load error, such as a failed fetch or an invalid `baseUrl`. */
  onError?: (error: Error) => void;
  children?: ReactNode;
}

/** Renders children when every given requirement is met. Otherwise renders `fallback`, also while loading. */
export function RequiresCapability({
  baseUrl,
  cap,
  operation,
  minVersion,
  fallback = null,
  onError,
  children,
}: RequiresCapabilityProps) {
  const { capabilities, error } = useCapabilities(baseUrl);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  useEffect(() => {
    if (error) onErrorRef.current?.(error);
  }, [error]);
  const met =
    capabilities !== undefined &&
    (cap === undefined || capabilities.hasCapability(cap)) &&
    (operation === undefined || capabilities.has(operation)) &&
    (minVersion === undefined || capabilities.satisfies(minVersion));

  return <>{met ? children : fallback}</>;
}
