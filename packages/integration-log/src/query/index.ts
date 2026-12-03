/**
 * `@12-apps/integration-log/query` — the read side.
 *
 * Reading is OPTIONAL and SINK-SPECIFIC. Only the database sink can answer a
 * question, and it does so through its `reader` (also on `sink.reader`):
 *
 * ```ts
 * const log = createPrismaIntegrationLog({ attempts, correlations });
 * await log.reader.timeline({ kind: 'payment', value: 'pay_123' });
 * ```
 *
 * The console, file and Sentry sinks are NOT queryable: `readerOf(sink)`
 * returns `null` for each of them, and nothing here pretends otherwise. Read
 * the JSONL file with your own tools; search Sentry in Sentry.
 */
export type {
  AttemptFilters,
  AttemptPage,
  FailureGroup,
  FailureOutcome,
  FailureSummaryOptions,
  IntegrationLogReader,
  ListOptions,
  SummaryWindow,
  Timeline,
  TimelineOptions,
} from '../core/ports';
export {
  MAX_PAGE_SIZE,
  MAX_SUMMARY_GROUPS,
  MAX_SUMMARY_WINDOW_MS,
  MAX_TIMELINE_LIMIT,
  readerOf,
} from '../core/ports';
export {
  IntegrationLogQueryError,
  compareTimeline,
  createPrismaReader,
  decodeCursor,
  encodeCursor,
} from './prisma-reader';
