import * as Sentry from '@sentry/node';
import Transport from 'winston-transport';

import { holdsCredential } from './credential-fields';
import { queryRedactorFor } from './redact-query';

/**
 * Error reporting for the one environment nobody can attach a debugger to.
 *
 * ## Why this exists
 *
 * A production failure used to leave exactly one trace: a line on stdout inside
 * a container, which dies with it and is reachable only over SSH. So the only
 * way to learn WHY a buyer's checkout broke was to reason about the source and
 * guess — and a run of four consecutive wrong diagnoses on FUT-669 is what that
 * costs. The line that would have ended it on the first try (`[payments] order
 * creation failed: the provider returned no hosted-checkout URL`) existed the
 * whole time; nobody could read it.
 *
 * ## Why it hangs off the LOGGER rather than each call site
 *
 * `createFeatureLogger` is already the funnel — every feature's `log.error`
 * goes through one Winston instance, tagged with its `feature`. Attaching here
 * means a new module is covered the moment it logs, with nothing to remember.
 * The alternative (a `captureException` beside every throw) is a rule that
 * decays the first time someone forgets it.
 *
 * ## It is OFF unless a DSN is set
 *
 * No DSN, no transport, no network: dev, CI and every test run stay silent and
 * offline. Enabling is a deployment decision (`SENTRY_DSN` from Doppler), never
 * a code one, which is also what keeps a test suite from filling an issue
 * tracker with its own deliberate failures.
 */

/** Fields we never send, whatever a logger was handed. */
const PII_KEYS = new Set([
  'taxId',
  'tax_id',
  'cpf',
  'document',
  'email',
  'phone',
  'phone_number',
  'buyerEmail',
  'buyerPhone',
  'buyerName',
  'customer',
  'card',
  'token',
  'authorization',
  'password',
  'secret',
]);

/**
 * Strip anything that identifies a BUYER before it leaves the building.
 *
 * Not defensive decoration — the leak it prevents is documented in this repo:
 * `ProviderRequestError` retains the provider's parsed response body, which on
 * a PagBank rejection carries the payer's name, e-mail and CPF. `charge.ts`
 * already stringifies errors (`reason()`) for exactly this reason, and a
 * reporter that re-serialized the object would undo that care on every call
 * site that has not adopted it yet.
 *
 * Redacts by KEY at any depth rather than pattern-matching values: a CPF is
 * eleven digits, and so are plenty of ids worth keeping. A field that holds a
 * URL or a query string is redacted inside, by PARAMETER name (`./redact-query`),
 * and a request header that is a credential goes whole (`./credential-fields`).
 */
export function scrub(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => scrub(item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    out[key] = scrubField(key, item, depth);
  }
  return out;
}

function scrubField(key: string, item: unknown, depth: number): unknown {
  if (PII_KEYS.has(key) || holdsCredential(key)) return '[redacted]';
  if (typeof item === 'string') return queryRedactorFor(key)?.(item) ?? item;
  return scrub(item, depth + 1);
}

/**
 * The `extra` that names the parts of an event that were left out. It carries
 * the package's name so that it is never a host's own key.
 */
const LEFT_OUT = '@12-apps/observability-backend:left_out';

/**
 * The one step every event passes on its way out, an error or a transaction.
 *
 * `sdkProcessingMetadata` is passed through by reference: the SDK reads it
 * after this hook and deletes it before sending. It holds live scopes and the
 * client, so walking it costs time on each event and could run a getter that
 * throws. `request.cookies` is dropped: it is the cookie header again, parsed,
 * with every value in clear.
 *
 * A part that cannot be read is left out, so nothing throws from here. On a
 * throw the SDK drops the event and reports the failure in one of its own,
 * which skips this step and carries the scope's extras, tags and user in clear.
 *
 * The event then names those parts, or a fault in this step would strip every
 * event and nobody would know. Only the name: the error's text may hold data.
 */
function scrubEvent<T extends Sentry.Event>(event: T): T {
  const { sdkProcessingMetadata, ...sent } = event;
  const leftOut: string[] = [];
  const scrubbed = Object.fromEntries(
    Object.entries(sent).flatMap(([key, part]) => scrubPart(key, part, leftOut)),
  ) as unknown as T;
  delete scrubbed.request?.cookies;
  if (leftOut.length > 0) scrubbed.extra = { ...scrubbed.extra, [LEFT_OUT]: leftOut };
  return sdkProcessingMetadata ? { ...scrubbed, sdkProcessingMetadata } : scrubbed;
}

/** The scrubbed part, or nothing and its name in `leftOut`. */
function scrubPart(key: string, part: unknown, leftOut: string[]): [string, unknown][] {
  try {
    return [[key, scrubField(key, part, 0)]];
  } catch {
    leftOut.push(key);
    return [];
  }
}

/**
 * A breadcrumb, redacted when it is recorded.
 *
 * When an event processor throws, the SDK reports that failure in an event of
 * its own, which carries the breadcrumbs and never reaches `beforeSend`.
 *
 * Only the strings directly in `data`, where the SDK puts a call's URL and
 * query. The rest may be a live object (a `console` breadcrumb holds what was
 * logged): walking it inside the host's own call could run a getter that throws.
 *
 * The SDK calls this inside the host's `addBreadcrumb` with nothing to catch a
 * throw, so data that cannot be read is replaced, never passed on as it came.
 */
function scrubBreadcrumb(breadcrumb: Sentry.Breadcrumb): Sentry.Breadcrumb {
  if (!breadcrumb.data) return breadcrumb;
  return { ...breadcrumb, data: scrubBreadcrumbData(breadcrumb.data as Record<string, unknown>) };
}

function scrubBreadcrumbData(data: Record<string, unknown>): Record<string, unknown> {
  try {
    return Object.fromEntries(
      Object.entries(data).map(([key, item]) => [key, typeof item === 'string' ? scrubField(key, item, 0) : item]),
    );
  } catch {
    return { unreadable: true };
  }
}

/** Whether reporting is configured for this process. */
export function sentryEnabled(): boolean {
  return Boolean(process.env['SENTRY_DSN']);
}

/**
 * Start the SDK. Safe to call more than once and a no-op without a DSN, so the
 * caller never has to ask whether reporting is on.
 *
 * Deliberately NOT exported: {@link sentryTransport} is the only way in, which
 * keeps "reporting is initialised" and "reporting is attached to the logger"
 * from becoming two states that can disagree.
 */
function initSentry(): void {
  if (!sentryEnabled() || Sentry.getClient()) return;
  Sentry.init({
    dsn: process.env['SENTRY_DSN'],
    environment: process.env['SENTRY_ENVIRONMENT'] ?? process.env['NODE_ENV'] ?? 'production',
    release: process.env['SENTRY_RELEASE'],
    // Traces cost money per span and answer a different question (how slow),
    // while this exists to answer "what threw". Opt in per deployment.
    tracesSampleRate: Number(process.env['SENTRY_TRACES_SAMPLE_RATE'] ?? 0),
    // The SDK's own PII switch, held OFF regardless of DSN: it is what decides
    // whether a request body and the visitor's IP ride along with an event. It
    // does NOT hold back the request's cookies and headers: `scrubEvent` does.
    sendDefaultPii: false,
    beforeBreadcrumb: scrubBreadcrumb,
    beforeSend: scrubEvent,
    // Sentry does not run `beforeSend` for a transaction.
    beforeSendTransaction: scrubEvent,
  });
}

/** The shape Winston hands a transport (`info`), narrowed to what we read. */
interface LogInfo {
  level: string;
  message: unknown;
  feature?: string;
  [key: string]: unknown;
  [key: symbol]: unknown;
}

/** Where Winston keeps a log call's extra arguments (`log.error(msg, error)`). */
const SPLAT = Symbol.for('splat');

/**
 * The real `Error` a log call carried, if any.
 *
 * `log.error('…:', error)` does NOT put the error among `info`'s values:
 * Winston folds its message into `info.message`, copies its `stack`, and keeps
 * the object itself only under the `splat` symbol, which `Object.values` never
 * lists. Reading the values alone sent every such call as a bare message, so
 * no server event carried a stack trace and uploaded source maps had nothing
 * to symbolicate (FUT-3968).
 */
function reportedError(info: LogInfo): Error | undefined {
  const isError = (value: unknown): value is Error => value instanceof Error;
  const splat = info[SPLAT];
  return Object.values(info).find(isError) ?? (Array.isArray(splat) ? splat.find(isError) : undefined);
}

/**
 * A Winston transport that forwards `error` (and `warn`) to Sentry.
 *
 * The MESSAGE is sent as a string, never the raw meta object: Winston's own
 * formatter runs `util.inspect(…, { depth: 5 })` over extra arguments, so an
 * error object passed as a second argument is precisely how a provider payload
 * would reach a third party. {@link scrub} is the second line of defence, and
 * `beforeSend` a third.
 */
class SentryTransport extends Transport {
  override log(info: LogInfo, next: () => void): void {
    setImmediate(() => this.emit('logged', info));
    // `info.level` arrives COLORIZED (the logger's format includes
    // `winston.format.colorize()`), so it reads as an escape-wrapped `error`
    // rather than a bare one. Matched by SUBSTRING rather than by stripping
    // the escape codes, which keeps a control character out of the source.
    const level = String(info.level);
    const isWarn = level.includes('warn');
    if (!level.includes('error') && !isWarn) return next();
    Sentry.withScope((scope) => {
      if (info.feature) scope.setTag('feature', info.feature);
      scope.setLevel(isWarn ? 'warning' : 'error');
      // A real Error anywhere in the extras gives Sentry a stack to group on;
      // without one an event groups by message alone, which buries distinct
      // failures under a shared prefix.
      const cause = reportedError(info);
      if (cause) {
        // The log line names WHERE it failed ("[api] route handler threw…");
        // the exception's own title is only the error's message.
        scope.setExtra('log', String(info.message));
        Sentry.captureException(cause);
      } else Sentry.captureMessage(String(info.message));
    });
    next();
  }
}

/** The transport to install, or null when reporting is off. */
export function sentryTransport(): Transport | null {
  if (!sentryEnabled()) return null;
  initSentry();
  return new SentryTransport({ level: 'warn' });
}

/**
 * Wait for queued events to reach Sentry. Call before a deliberate exit.
 *
 * The SDK batches and sends asynchronously, so `log.error(…)` followed by
 * `process.exit(1)` tears the process down with the event still in memory. That
 * silently loses exactly the report worth having most — a process that died on
 * boot leaves nothing else behind, and the crash that killed it is the whole
 * reason anyone would look.
 *
 * A no-op returning `true` when reporting is off, so a caller never has to ask
 * whether it is on. Never throws: a failure to flush must not replace the exit
 * code that describes what actually went wrong.
 */
export async function flushReporter(timeoutMs = 2000): Promise<boolean> {
  if (!sentryEnabled()) return true;
  try {
    return await Sentry.flush(timeoutMs);
  } catch {
    return false;
  }
}
