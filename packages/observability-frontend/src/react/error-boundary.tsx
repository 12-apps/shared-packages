/**
 * The boundary that turns a crashed page into an error state — and into an event.
 *
 * React unmounts the entire root when an error reaches it uncaught, so without
 * one of these ANY throw below the shell — a failed chunk fetch, a page
 * component blowing up on bad data — paints a blank white screen: no chrome, no
 * message, nothing to click. Wrap the routed `<Outlet>` in one and a broken page
 * stays a broken PAGE, with the shell around it still working.
 *
 * It is in THIS package rather than in an app because it is half of the browser
 * reporting story. `window.onerror` does not see a render throw — React catches
 * it and re-throws it out of band — so an app with global handlers but no
 * boundary reports nothing for the failure mode that blanks the screen. The two
 * belong together, and shipping them apart is how one ends up missing.
 *
 * ## Configured once, not per app
 *
 * The mechanics here are universal; the *look* of a crashed page is not, and
 * neither is its language. So this module exports a factory rather than a
 * component: an app configures the fallback once and gets back a
 * `<RouteErrorBoundary resetKey={…}>` that every layout uses unchanged.
 *
 * ```tsx
 * export const RouteErrorBoundary = createRouteErrorBoundary({
 *   fallback: ({ error, reload }) => (
 *     <ErrorState message={error.message} onRetry={reload} />
 *   ),
 * });
 * ```
 */
import type { JSX } from "react";

import { reportRouteCrash } from "../index";
import {
  buildRouteErrorBoundary,
  type RouteErrorBoundaryConfig,
  type RouteErrorBoundaryPlatform,
  type RouteErrorBoundaryProps,
} from "./error-boundary-core";

export type {
  RouteCrashFallbackProps,
  RouteErrorBoundaryConfig,
  RouteErrorBoundaryProps,
} from "./error-boundary-core";

const WEB: RouteErrorBoundaryPlatform = {
  reportCrash: reportRouteCrash,
  recover: () => window.location.reload(),
};

/**
 * Build the app's route error boundary.
 *
 * Call it ONCE, at module scope, and export the result — a boundary rebuilt on
 * every render is a different component type each time, which unmounts and
 * remounts the whole subtree below it on every parent render.
 */
export function createRouteErrorBoundary(
  config: RouteErrorBoundaryConfig,
): (props: RouteErrorBoundaryProps) => JSX.Element {
  return buildRouteErrorBoundary(WEB, config);
}
