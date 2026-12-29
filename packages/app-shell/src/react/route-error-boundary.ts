/**
 * The shell's route error boundary in the browser: `./route-error-boundary-core`
 * (which has the reasons), with a stale page's button loading the page again
 * past every cache.
 */
import { reloadOntoCurrentBuild } from '../core/chunk-recovery';

import {
  buildShellRouteErrorBoundary,
  type ShellRouteErrorBoundaryConfig,
} from './route-error-boundary-core';

export type { RouteCrashReporter, ShellRouteErrorBoundaryConfig } from './route-error-boundary-core';

/** Build the boundary. Call it ONCE, at module scope (the shell factory does). */
export function createShellRouteErrorBoundary(config: ShellRouteErrorBoundaryConfig) {
  return buildShellRouteErrorBoundary(config, reloadOntoCurrentBuild);
}
