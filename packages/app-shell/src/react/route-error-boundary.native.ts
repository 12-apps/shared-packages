/**
 * The shell's route error boundary on React Native: the web's screen, words and
 * `route-error` test id.
 *
 * An app is one bundle, so there is no newer build to load and every button on
 * the screen tries the same page again.
 */
import {
  buildShellRouteErrorBoundary,
  type ShellRouteErrorBoundaryConfig,
} from './route-error-boundary-core';

export type { RouteCrashReporter, ShellRouteErrorBoundaryConfig } from './route-error-boundary-core';

/** Build the boundary. Call it ONCE, at module scope (the shell factory does). */
export function createShellRouteErrorBoundary(config: ShellRouteErrorBoundaryConfig) {
  return buildShellRouteErrorBoundary(config);
}
