# Adopting @12-apps/integration-log

What a host does, in order. Nothing here is optional except the sinks you do
not want.

## 1. The database partial and its migration

The package ships `prisma/integration-log.prisma` (models
`IntegrationAttempt` → `integration_attempts` and
`IntegrationAttemptCorrelation` → `integration_attempt_correlations`) and
`prisma/migrations/<timestamp>_integration_log/migration.sql`. Both are
declared in `package.json` under `"wiring": { "db": … }` and in the
`./manifest` export.

- **Copy, never symlink**, the partial into the host's multi-file schema
  folder and the migration into the host's migrations folder — the same
  assembler the host uses for every other package partial. A packed tarball
  drops symlinks.
- A published `migration.sql` is immutable (Prisma checksums it). Any header
  the host's own tooling requires (a domain declaration, for instance) is the
  host's to add when it copies the file into its own tree — never by editing
  the copy that ships here.
- The tables hold no relation to host tables: `tenant_id` is a plain value
  for filtering. Both tables are additive; nothing existing changes.
- Run `prisma generate` after the copy; the host then has
  `prisma.integrationAttempt` and `prisma.integrationAttemptCorrelation`.

Skip this step entirely if the host runs no database sink.

## 2. Choose the sinks — in one place

Build ONE recorder per process, at startup, with the sinks the deployment
wants. Adding or removing a sink later touches only this list.

```ts
import { createIntegrationRecorder } from '@12-apps/integration-log';
import { createConsoleSink, createPrismaIntegrationLog, createSentrySink } from '@12-apps/integration-log/sinks';
import { createFileSink, utcDay } from '@12-apps/integration-log/file';

const db = createPrismaIntegrationLog({
  attempts: prisma.integrationAttempt,
  correlations: prisma.integrationAttemptCorrelation,
});

export const integrationLog = createIntegrationRecorder({
  sinks: [
    ...(isDev ? [createConsoleSink()] : []),
    db.sink,
    createSentrySink({ client: throttledSentry }), // failures only, by default
    // createFileSink({ path: (at) => `/var/log/app/integrations-${utcDay(at)}.jsonl` }),
  ],
  policy: {
    // Defaults shown. Failures are never sampled out, whatever the rate.
    retention: { successMs: 24 * 3600_000, failureMs: 48 * 3600_000 },
    successSampleRate: 1,
    integrations: { 'chat-channel': { successSampleRate: 0.1 } },
    maxBodyBytes: 16 * 1024,
  },
  redaction: { keys: ['x-merchant-key'] }, // ADDED to the base rules
  onSinkError: (event) => metrics.increment('integration_log.sink_error', { sink: event.sink }),
});
```

- **Sentry.** Pass the initialized SDK (anything with
  `captureMessage(message, { level, tags, contexts, fingerprint })`), or a
  throttled wrapper around it: rate limiting is the host's, since only the
  host knows its quota. Correlation ids arrive as `correlation.<kind>` tags.
- **Delegate types.** The delegates are typed structurally; the generated
  `prisma.integrationAttempt` and `prisma.integrationAttemptCorrelation`
  assign to `IntegrationLogDelegates` directly (checked against a Prisma
  7.8 generated client), with no cast.
- **Shutdown.** `await integrationLog.flush()` before exit drains pending
  writes; it is never needed on a request path.

## 3. Record

Wrap each provider's fetch port once, where the adapter is built:

```ts
const providerFetch = integrationLog.wrapFetch(fetch, (url, init) => ({
  integration: 'acme-pay',
  operation: operationFor(url, init),
  correlation: { payment: currentPaymentId() },
  tenantId: currentTenantId(),
}));
```

Use `startWalk` for a retry or failover loop, `recordInbound` in each webhook
handler, and `recordExchange` for anything already measured by hand.

Correlation kinds are your words; values must be ids. A value that looks
like a secret or a personal identifier (an e-mail, a card number) is refused
and counted in `stats().correlationRejected`, because correlation values are
stored unredacted — they are what the timeline is searched by.

For an integration whose bodies are a person's words, record metadata only:
`policy: { integrations: { 'chat-channel': { captureBodies: false } } }` on
the recorder, which every recording path honours, or no `body` at all.

Provider object ids (`pi_…`, `ch_…`, `evt_…`) are valid correlation values;
a client secret (`pi_…_secret_…`) or a secret key is refused.

## 4. Schedule the prune

```ts
// Hourly is plenty: the windows are 24 and 48 hours.
const { deleted, done } = await db.prune(); // batches of 1,000, at most 100 per call
```

Each batch is an indexed `DELETE … WHERE expires_at <= <the batch's last
row>`, so a backlog never becomes one long transaction. `done: false` means
the call stopped at `maxBatches`; the next run continues. Tune both with
`prune({ batchSize, maxBatches })`.

The correlation rows go with their attempt (`ON DELETE CASCADE`). Report
`deleted` beside `integrationLog.stats()` — written, dropped, sampled out,
sink failures — so the volume is observable.

`expiresAt` is fixed when a row is written, so a change of policy applies to
new rows only; rows already written keep the window they were given.

## 5. Read — behind your own authorization

The reader has no access concept beyond the `tenantId` filter. Mount it
behind the host's own permission check (diagnostics are usually
platform-staff only):

```ts
await db.reader.timeline({ kind: 'payment', value: paymentId }, { tenantId, order: 'desc', cursor });
await db.reader.list({ integration, operation, outcome, tenantId, from, to }, { cursor, limit });
await db.reader.failureSummary({ from, to }, { integration });
```

Bad input to a reader (an unknown cursor, a window wider than 7 days, a
non-positive limit) throws `IntegrationLogQueryError` — map it to a 400.
