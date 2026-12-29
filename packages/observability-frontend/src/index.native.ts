/**
 * The `react-native` build of `@12-apps/observability-frontend` (FUT-7231): the
 * web root's names and types, with no browser SDK behind them.
 *
 * Everything it reports goes to the ONE reporter the host binds with
 * `bindErrorReporter` (from `./report`), usually its own native Sentry. A route
 * crash and a warning have no reporter of their own, so they arrive there too,
 * told apart by the detail:
 *
 *   - `level`: `"error"`, or `"warning"` for `reportWarning`;
 *   - `tags`: what `setObservabilityContext` set, plus `error.source` on a
 *     route crash; absent when there is nothing to tag;
 *   - `componentStack`: on a route crash that has one.
 *
 * Both of the web's `beforeSend` duties run here first, because the host's
 * reporter knows neither: the noise filter with the host's classifiers, and the
 * PII scrub, over the detail and over the error itself, which arrives with its
 * text and the errors it links and nothing else it carried (`scrub-error.ts`).
 *
 * A report never throws because of what it was given: what cannot be read is
 * replaced and the rest goes out. The reporter's own throw is the host's to see,
 * as on the web.
 *
 * ## Before a reporter is bound, a report is dropped
 *
 * As on the web before `startObservability`. The web does hold reports, but
 * only while the config and the SDK it asked for are in flight, and nothing is
 * in flight here: binding is one synchronous call at boot. The context IS kept,
 * so a shell that names the tenant first still tags what comes later.
 *
 * ## What the web does and this does not
 *
 * `startObservability` fetches no config and installs no global handler: the
 * host's native SDK owns both. Never import `./index` here, not even for a type.
 */
import { useEffect } from "react";

import type { ObservabilityApp } from "./config";
import { contextTags, knownContext, type ObservabilityContext } from "./context";
import { shouldReport, SOURCE_ROUTE_BOUNDARY, SOURCE_TAG } from "./noise";
import { boundErrorReporter, type ReportDetail } from "./report-port";
import { handOver, readOr, scrubData, textOf } from "./scrub-error";

export type { ObservabilityApp } from "./config";
export type { ObservabilityContext } from "./context";
export { DEFAULT_CONFIG_ENDPOINT } from "./config";
export {
  setErrorClassifiers,
  resetErrorClassifiersForTests,
  type ErrorClassifiers,
} from "./noise";
export { scrub } from "./scrub";
export { scrubUrl } from "./scrub-url.native";
export { setSpanTextScrubber, resetSpanTextScrubberForTests, type SpanTextScrubber } from "./span-rule";
export { SOURCE_ROUTE_BOUNDARY, SOURCE_TAG } from "./noise";

let context: ObservabilityContext = {};

/**
 * Nothing to start: there is no config to fetch and no SDK of this package's to
 * load, so a host that names no endpoint loses nothing. Kept so a module shared
 * by every device calls it without asking which one it runs on.
 */
export const startObservability: (app: ObservabilityApp, options?: { endpoint?: string }) => Promise<void> = () =>
  Promise.resolve();

/** Merge who this is into what later reports carry; see `ObservabilityContext`. */
export function setObservabilityContext(next: ObservabilityContext): void {
  context = { ...context, ...knownContext(readContext(next)) };
}

/** The context's four values. One that throws when read, or is no tag's value, is one nobody passed. */
function readContext(next: ObservabilityContext): ObservabilityContext {
  const value = <Key extends keyof ObservabilityContext>(key: Key): ObservabilityContext[Key] => {
    const item = readOr(() => next[key], undefined);
    return typeof item === "object" && item !== null ? undefined : item;
  };
  return {
    tenant: value("tenant"),
    role: value("role"),
    impersonating: value("impersonating"),
    impersonatedStore: value("impersonatedStore"),
  };
}

/** The hook form, for a shell that learns who is signed in only after a query resolves. */
export function useObservabilityContext(context: ObservabilityContext): void {
  const { tenant, role, impersonating, impersonatedStore } = readContext(context);
  useEffect(() => {
    setObservabilityContext({ tenant, role, impersonating, impersonatedStore });
  }, [tenant, role, impersonating, impersonatedStore]);
}

/** Report a crash an error boundary caught, tagged as the web tags it. */
export function reportRouteCrash(error: unknown, componentStack?: string | null): void {
  deliver(error, {
    level: "error",
    source: SOURCE_ROUTE_BOUNDARY,
    detail: componentStack ? { componentStack } : undefined,
  });
}

/** Report something that went wrong but did not throw: the reporter gets the message, at `warning`. */
export function reportWarning(message: string, detail?: Record<string, unknown>): void {
  deliver(message, { level: "warning", detail });
}

/** Report an unexpected error that a `catch` handled. */
export function reportError(error: unknown, detail?: Record<string, unknown>): void {
  deliver(error, { level: "error", detail });
}

/** Test seam: forget the context. The reporter stays bound, as on the web. */
export function resetObservabilityForTests(): void {
  context = {};
}

/** Test seam of the web's SDK; there is none here to adopt. */
export const adoptSdkForTests: (module: unknown) => void = () => undefined;

/** Test seam of the web's wait before it fetches the SDK; nothing waits here. */
export const setQuietWindowForTests: (next: { quietMs: number; capMs: number } | null) => void = () => undefined;

interface Report {
  level: "error" | "warning";
  source?: string;
  detail?: ReportDetail;
}

function deliver(error: unknown, { level, source, detail }: Report): void {
  const reporter = boundErrorReporter();
  if (!reporter) return;
  // The ORIGINAL error: a host's classifier may know it by identity.
  // One that throws on this error has not said it is noise, so the report goes out.
  const wanted = readOr(() => shouldReport(error, { text: textOf(error), source }).report, true);
  if (!wanted) return;

  const tags = { ...contextTags(context), ...(source ? { [SOURCE_TAG]: source } : {}) };
  const extra = {
    ...scrubDetail(detail),
    ...(Object.keys(tags).length > 0 ? { tags } : {}),
    level,
  };
  handOver(error, (scrubbed) => reporter(scrubbed, extra));
}

/** The detail as plain data. `scrubData` gives a string for one that could not be read at all. */
function scrubDetail(detail: ReportDetail | undefined): ReportDetail {
  const clean = scrubData(detail ?? {});
  return typeof clean === "object" ? (clean as ReportDetail) : { detail: clean };
}
