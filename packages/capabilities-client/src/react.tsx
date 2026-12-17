import { useEffect, useState, type ReactNode } from "react";
import { cachedCapabilities, loadCapabilities, type Capabilities } from "./index.js";

export interface CapabilitiesState {
  capabilities: Capabilities | undefined;
  error: Error | undefined;
  loading: boolean;
}

/** Loads the capabilities of `baseUrl`. Ignores results after unmount or a `baseUrl` change. */
export function useCapabilities(baseUrl: string): CapabilitiesState {
  const [state, setState] = useState<CapabilitiesState>(() => {
    const cached = cachedCapabilities(baseUrl);
    return cached
      ? { capabilities: cached, error: undefined, loading: false }
      : { capabilities: undefined, error: undefined, loading: true };
  });

  useEffect(() => {
    let active = true;
    const cached = cachedCapabilities(baseUrl);
    setState(cached
      ? { capabilities: cached, error: undefined, loading: false }
      : { capabilities: undefined, error: undefined, loading: true });
    loadCapabilities(baseUrl).then(
      (capabilities) => {
        if (active) setState({ capabilities, error: undefined, loading: false });
      },
      (error: unknown) => {
        if (active) {
          setState({
            capabilities: undefined,
            error: error instanceof Error ? error : new Error(String(error)),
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
