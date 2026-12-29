/**
 * The React layer of `@12-apps/observability-frontend` on React Native
 * (FUT-7307): the route error boundary, under the web's name and types.
 *
 * `createObservabilityPage` is not here. Its page proves that the browser SDK
 * is live in a deployed bundle, and neither exists in an app.
 */
export { createRouteErrorBoundary } from "./error-boundary.native";
export type {
  RouteCrashFallbackProps,
  RouteErrorBoundaryConfig,
  RouteErrorBoundaryProps,
} from "./error-boundary-core";
