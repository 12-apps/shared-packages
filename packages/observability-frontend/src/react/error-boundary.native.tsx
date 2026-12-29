/**
 * The route error boundary on React Native (FUT-7307): the web's own
 * (`./error-boundary-core`), with the two differences an app has.
 *
 *  - A crash goes to the reporter the host bound with `bindErrorReporter`
 *    (`./report`), through the native root's noise rules and scrub.
 *  - There is no document to load again, so the fallback's `reload` mounts the
 *    route again: its state starts over and its first reads run once more.
 *
 * It draws nothing of its own: the host's `fallback` does, from the same pieces
 * on every device. Never import `../index` or `./error-boundary` here.
 */
import type { JSX } from "react";

import { reportRouteCrash } from "../index.native";
import {
  buildRouteErrorBoundary,
  type RouteErrorBoundaryConfig,
  type RouteErrorBoundaryPlatform,
  type RouteErrorBoundaryProps,
} from "./error-boundary-core";

const NATIVE: RouteErrorBoundaryPlatform = {
  reportCrash: reportRouteCrash,
  recover: (remount) => remount(),
};

/** Build the app's route error boundary. Call it ONCE, at module scope, as on the web. */
export function createRouteErrorBoundary(
  config: RouteErrorBoundaryConfig,
): (props: RouteErrorBoundaryProps) => JSX.Element {
  return buildRouteErrorBoundary(NATIVE, config);
}
