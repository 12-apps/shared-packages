/**
 * The reporter a host binds for `reportError` (FUT-6996): the one seam that lets
 * a caught error leave a device the Sentry browser SDK cannot run on.
 *
 * Unbound is the default, and it means "today's path": on the web `reportError`
 * goes to the Sentry browser SDK as it always did, and on React Native, where
 * this package's SDK does not run, it does nothing. A host binds a reporter
 * once, at boot (a native host hands it its own Sentry, or a log); binding
 * `null` unbinds. Module state, like the rest of this package's reporting: one
 * reporter per JavaScript realm.
 *
 * Plain TypeScript with no import, so the native build of `./report` reaches
 * nothing but this file.
 */

/** What a caller attaches to a report: scrubbed by the web path, handed as is to a bound reporter. */
export type ReportDetail = Record<string, unknown>;

/** A reporter the host binds: receives every `reportError` call, error and detail as given. */
export type ErrorReporter = (error: unknown, detail?: ReportDetail) => void;

let bound: ErrorReporter | null = null;

/** Bind the host's reporter, or unbind it with `null`. */
export function bindErrorReporter(reporter: ErrorReporter | null): void {
  bound = reporter;
}

/** The reporter the host bound, or null. */
export function boundErrorReporter(): ErrorReporter | null {
  return bound;
}

/**
 * Hand a report to the bound reporter; false when none is bound. The root's
 * `reportError` asks this first, so a bound reporter takes over on the web
 * too, and an unbound port leaves the Sentry path exactly as it was.
 */
export function reportedByHost(error: unknown, detail?: ReportDetail): boolean {
  if (!bound) return false;
  bound(error, detail);
  return true;
}
