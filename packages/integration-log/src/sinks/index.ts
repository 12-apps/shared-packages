/**
 * `@12-apps/integration-log/sinks` — the runtime-neutral sinks.
 *
 * A host picks its sinks in ONE place, the `sinks` list it passes to
 * `createIntegrationRecorder`; adding a sink touches nothing else. The file
 * sink needs `node:fs`, so it lives on its own subpath, `./file`.
 *
 * Only the database sink is queryable (its `reader`); see `./query`.
 */
export { createConsoleSink, formatAttemptLine } from './console';
export type { ConsoleLike, ConsoleSinkOptions } from './console';
export { createSentrySink, sentryContextFor, sentryMessageFor } from './sentry';
export type { SentryCaptureContext, SentryLikeClient, SentrySinkOptions } from './sentry';
export { attemptToCreateData, createPrismaIntegrationLog } from './prisma';
export type { PrismaIntegrationLog, PrismaSinkOptions, PruneOptions, PruneResult } from './prisma';
export { rowToAttempt } from './prisma-delegates';
export type {
  IntegrationAttemptCorrelationDelegate,
  IntegrationAttemptCreateData,
  IntegrationAttemptDelegate,
  IntegrationAttemptGroupRow,
  IntegrationAttemptRow,
  IntegrationAttemptWhere,
  IntegrationLogDelegates,
} from './prisma-delegates';
