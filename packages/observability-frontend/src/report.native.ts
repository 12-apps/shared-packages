/**
 * The `react-native` build of `@12-apps/observability-frontend/report`
 * (FUT-6996): the same names as the web build (`report.ts`), with no browser
 * SDK behind them.
 *
 * `reportError` hands the error and its detail to the reporter the host bound
 * with `bindErrorReporter` (a native host binds its own Sentry, or a log), and
 * does nothing until one is bound, so a shared data helper can report from a
 * device without knowing which one it runs on. Its closure is `report-port.ts`
 * alone: no `window`, no `@sentry/react`, no React.
 */
import { boundErrorReporter, type ReportDetail } from "./report-port";

export {
  bindErrorReporter,
  type ErrorReporter,
  type ReportDetail,
} from "./report-port";

/** Report a caught, unexpected error through the host's reporter; a no-op until one is bound. */
export function reportError(error: unknown, detail?: ReportDetail): void {
  boundErrorReporter()?.(error, detail);
}
