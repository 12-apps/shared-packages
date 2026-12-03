/**
 * The ports: the only things the core knows about the outside world.
 *
 * A sink is anything that takes a finished record. Adding one needs no
 * change to the core or to any caller: the host passes it in the `sinks`
 * list it builds in one place.
 *
 * A sink that can ALSO answer questions exposes a `reader`. Only the
 * database sink does. Console, file and Sentry sinks cannot be queried and
 * do not pretend to: `readerOf(sink)` answers `null` for them.
 */
import type {
  AttemptOutcome,
  CorrelationRef,
  IntegrationAttempt,
} from './types';

export interface IntegrationLogSink {
  /** Shown in `recorder.stats().bySink`; unique within one recorder. */
  readonly name: string;
  /**
   * Store one record. May be sync or async; may throw or never settle — the
   * recorder isolates each sink with a timeout and counts what went wrong.
   */
  write(record: IntegrationAttempt): Promise<void> | void;
  /** Present only on a sink whose store can be queried (the database). */
  readonly reader?: IntegrationLogReader;
}

/** Filters shared by `list` and `failureSummary`. */
export interface AttemptFilters {
  readonly integration?: string;
  readonly operation?: string;
  readonly outcome?: AttemptOutcome | readonly AttemptOutcome[];
  readonly tenantId?: string;
  /** Inclusive lower bound on `startedAt`. */
  readonly from?: Date;
  /** Exclusive upper bound on `startedAt`. */
  readonly to?: Date;
}

export interface TimelineOptions {
  /** Defaults to 200, capped at {@link MAX_TIMELINE_LIMIT}. */
  readonly limit?: number;
  /** `asc` (default): oldest first. `desc`: newest first — the latest attempts on the first page. */
  readonly order?: 'asc' | 'desc';
  /** The `nextCursor` of the previous page (same `order`). */
  readonly cursor?: string | null;
  /** Only this tenant's attempts: ids are not unique across tenants. */
  readonly tenantId?: string;
}

export interface Timeline {
  readonly correlation: CorrelationRef;
  /** In the requested order: by start, then attempt number, then id. */
  readonly attempts: readonly IntegrationAttempt[];
  /** True when more attempts matched than this page returned. */
  readonly truncated: boolean;
  /** Null on the last page. */
  readonly nextCursor: string | null;
}

export interface ListOptions {
  /** The `nextCursor` of the previous page. */
  readonly cursor?: string | null;
  /** Defaults to 50, capped at {@link MAX_PAGE_SIZE}. */
  readonly limit?: number;
}

export interface AttemptPage {
  /** Newest first. */
  readonly items: readonly IntegrationAttempt[];
  /** Null on the last page. */
  readonly nextCursor: string | null;
}

/** The window a summary covers. Required: an unbounded aggregate is refused. */
export interface SummaryWindow {
  readonly from: Date;
  readonly to: Date;
}

/** The outcomes a failure summary counts: every one but `ok`. */
export type FailureOutcome = Exclude<AttemptOutcome, 'ok'>;

export interface FailureGroup {
  readonly integration: string;
  readonly operation: string;
  /** `null` when the failing attempts carried no structured error. */
  readonly errorClass: string | null;
  /**
   * The outcome every attempt of the group shares. Part of the group key, so
   * a delivery WE refused never shares a row with the provider failing the
   * same operation with the same error class.
   */
  readonly outcome: FailureOutcome;
  readonly count: number;
  readonly lastSeen: Date;
}

export interface FailureSummaryOptions {
  /** Defaults to 50, capped at {@link MAX_SUMMARY_GROUPS}. */
  readonly limit?: number;
}

/** The read side. Implemented by the database sink only. */
export interface IntegrationLogReader {
  timeline(correlation: CorrelationRef, options?: TimelineOptions): Promise<Timeline>;
  list(filters?: AttemptFilters, options?: ListOptions): Promise<AttemptPage>;
  /** Most recent first, then most frequent. */
  failureSummary(
    window: SummaryWindow,
    filters?: Omit<AttemptFilters, 'from' | 'to' | 'outcome'>,
    options?: FailureSummaryOptions,
  ): Promise<readonly FailureGroup[]>;
}

export const MAX_TIMELINE_LIMIT = 500;
export const MAX_PAGE_SIZE = 200;
export const MAX_SUMMARY_GROUPS = 200;
/** The widest window a failure summary may aggregate over: 7 days. */
export const MAX_SUMMARY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** The reader a sink offers, or `null` when its store cannot be queried. */
export function readerOf(sink: IntegrationLogSink): IntegrationLogReader | null {
  return sink.reader ?? null;
}
