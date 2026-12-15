/**
 * `@12-apps/observability-frontend/report`: `reportError` alone, for a module
 * that runs on every device (FUT-6996).
 *
 * The root entry installs browser handlers (`window`'s `error` and
 * `unhandledrejection`) and lazily loads `@sentry/react`, so a React Native
 * bundle cannot take it. A screen's data helper needs only to report a caught,
 * unexpected error, so this entry carries exactly that, and its `exports` entry
 * names two builds:
 *
 * - the web build (this file) IS the root's `reportError`: same function, same
 *   Sentry path, same buffer while the SDK loads, so nothing changes for a web
 *   caller whichever entry it imports;
 * - the `react-native` build (`report.native.ts`) calls the reporter the host
 *   bound with `bindErrorReporter`, and does nothing until one is bound.
 *
 * Both builds read the same port (`report-port.ts`): a host that binds a
 * reporter on the web takes over the root's `reportError` too, and an unbound
 * port is today's behaviour on both.
 */
export { reportError } from "./index";
export {
  bindErrorReporter,
  type ErrorReporter,
  type ReportDetail,
} from "./report-port";
