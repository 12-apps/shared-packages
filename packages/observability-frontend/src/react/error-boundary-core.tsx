/**
 * The route error boundary itself, once for every platform: catch, report,
 * latch, clear on navigation. A platform names the two things that differ:
 *
 *  - the reporter a crash goes to when the host names none;
 *  - what the fallback's `reload` does. A page has a document to load again; an
 *    app has only the route, to mount again.
 *
 * `./error-boundary` is the web's and `./error-boundary.native` the app's. This
 * file imports neither root of the package, so each build reaches only its own.
 */
import { Component, type ErrorInfo, type JSX, type ReactNode } from "react";

/** What the host's fallback is handed when a page has crashed. */
export interface RouteCrashFallbackProps {
  /** The error React caught. Its `message` is usually the only useful part. */
  error: Error;
  /**
   * Try again: reload the document or, on React Native, where there is none,
   * mount the route again.
   *
   * On the web it is the honest retry for this failure: the common cause is a
   * chunk that no longer exists after a deploy, and re-rendering the same broken
   * tree cannot fix that — only fetching the new index can. Prefer it over
   * {@link RouteCrashFallbackProps.reset} unless you know the crash was
   * transient. A native bundle is one file, with no chunk to go missing.
   */
  reload: () => void;
  /**
   * Clear the error and re-render the children, without a network round-trip.
   *
   * Only useful when the host knows the crash was data-dependent and the data
   * has since changed; against a dead chunk it re-renders straight back into
   * the same failure.
   */
  reset: () => void;
}

export interface RouteErrorBoundaryConfig {
  /** Rendered in place of the children once a crash is caught. */
  fallback: (props: RouteCrashFallbackProps) => ReactNode;
  /**
   * Where a caught crash is reported. Defaults to this package's
   * `reportRouteCrash`, which is what you want unless the host routes
   * reporting through an adapter of its own.
   */
  onCrash?: (error: unknown, componentStack?: string | null) => void;
}

export interface RouteErrorBoundaryProps {
  /**
   * Changing this value clears the captured error — pass the routed location
   * key.
   *
   * Without it the boundary LATCHES: error state is component state, and React
   * keeps rendering the fallback until something resets it, so every subsequent
   * navigation would show the failure of a page the user has already left.
   */
  resetKey: string;
  children: ReactNode;
}

/** What a platform decides, for every boundary it builds. */
export interface RouteErrorBoundaryPlatform {
  /** Where a crash goes when the host names no `onCrash`. */
  reportCrash: NonNullable<RouteErrorBoundaryConfig["onCrash"]>;
  /** What `reload` does. `remount` clears the error, which mounts the children from scratch. */
  recover: (remount: () => void) => void;
}

interface BoundaryProps extends RouteErrorBoundaryProps, RouteErrorBoundaryConfig {
  platform: RouteErrorBoundaryPlatform;
}

interface BoundaryState {
  error: Error | null;
}

class RouteErrorBoundaryImpl extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  private readonly reset = (): void => {
    this.setState({ error: null });
  };

  private readonly reload = (): void => {
    this.props.platform.recover(this.reset);
  };

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // The console line stays, and is the one place in a SPA where it earns its
    // keep (FUT-724): support reads it back over the phone with an operator who
    // has devtools open, and it carries the component trace the stack alone
    // does not. It is not a substitute for reporting — `onCrash` on the next
    // line is that — it is a second copy for a live call.
    // eslint-disable-next-line no-console
    console.error("[route] page crashed", error, info.componentStack);
    // …and the same crash now leaves the device (FUT-717). A no-op until the app
    // is handed a DSN, or on native a reporter, so dev, CI and tests stay offline.
    const { platform, onCrash = platform.reportCrash } = this.props;
    try {
      onCrash(error, info.componentStack);
    } catch (reporterError) {
      // Thrown out of here, it would unmount the very fallback the crash needs.
      // eslint-disable-next-line no-console
      console.error("[route] crash reporter failed", reporterError);
    }
  }

  override componentDidUpdate(previous: BoundaryProps): void {
    if (this.state.error && previous.resetKey !== this.props.resetKey) {
      this.reset();
    }
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return this.props.fallback({ error, reload: this.reload, reset: this.reset });
  }
}

/** The boundary a host's config describes, on the platform it runs on. */
export function buildRouteErrorBoundary(
  platform: RouteErrorBoundaryPlatform,
  config: RouteErrorBoundaryConfig,
): (props: RouteErrorBoundaryProps) => JSX.Element {
  function RouteErrorBoundary({
    resetKey,
    children,
  }: RouteErrorBoundaryProps): JSX.Element {
    return (
      <RouteErrorBoundaryImpl {...config} platform={platform} resetKey={resetKey}>
        {children}
      </RouteErrorBoundaryImpl>
    );
  }
  RouteErrorBoundary.displayName = "RouteErrorBoundary";
  return RouteErrorBoundary;
}
