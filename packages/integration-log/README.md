# @12-apps/integration-log

Every attempt against an external integration, recorded and diagnosable.

When a call to a payment provider, a carrier, a fiscal service or a messaging
channel fails, the question is *what was sent, what came back, and what else
happened to this payment*. This package records each attempt — an outbound
call or an inbound delivery — with its request, response, timing, outcome and
the caller's correlation ids, and fans it out to the sinks a host chooses.

```
record(attempt) ──▶ validate ─▶ sample ─▶ REDACT ─▶ cap ─▶ [ console, file, Sentry, database, … ]
                                                               └─ database.reader: timeline / list / failureSummary
```

## Non-negotiables

- **Never breaks the caller.** `record()` returns at once and never throws.
  Sinks run in a microtask nobody awaits, each isolated with its own timeout;
  every failure is counted in `recorder.stats()`, never propagated.
- **Never persists a secret.** Redaction runs once, in the core, before
  fan-out — a sink cannot receive an unredacted record. It is deny-by-default
  (authorization and bearer headers, API keys, tokens, secrets, passwords,
  card numbers, CVV, tax ids, phone numbers, e-mail addresses, credential
  query parameters, JWTs, provider secret keys, opaque high-entropy tokens),
  callers may add rules, and nothing can remove one. Values become typed
  markers that keep their shape: `[redacted:card:len=16:last4=4242]`.
- **Bounded.** Failures are never sampled out; successes are sampled at a
  configurable rate (default 1). Bodies are capped at record time (16 KiB by
  default). Retention is 24 hours for successes and 48 hours for failures by
  default, overridable per integration, and turned into an `expiresAt` on
  every row so the prune is one indexed delete. A hanging sink cannot grow
  memory: past `maxInFlight` pending records, new ones are dropped and counted.

## Entry points

| import | what |
|---|---|
| `@12-apps/integration-log` | the core: `createIntegrationRecorder`, the attempt types, `createRedactor`, policy helpers (`resolvePolicy`, `shouldKeep`, `expiresAtFor`, `isExpired`, `retentionCutoffs`, `capBody`), `readerOf`. No database, framework or Node builtin. |
| `@12-apps/integration-log/sinks` | `createConsoleSink`, `createSentrySink` (takes a Sentry-like client), `createPrismaIntegrationLog` (duck-typed delegates; returns `{ sink, reader, prune }`). |
| `@12-apps/integration-log/file` | `createFileSink` — append-only JSONL, rotation-safe (Node only). |
| `@12-apps/integration-log/query` | the read-side types, limits and `IntegrationLogQueryError`. |
| `@12-apps/integration-log/manifest` | the wiring manifest: the Prisma partial and its migrations. |

## Recording

```ts
import { createIntegrationRecorder } from '@12-apps/integration-log';
import { createConsoleSink } from '@12-apps/integration-log/sinks';

const recorder = createIntegrationRecorder({
  sinks: [createConsoleSink()],
  redaction: { keys: ['x-merchant-key'] }, // added to the base rules
});

// 1. One-shot exchanges: wrap any fetch-like port.
const providerFetch = recorder.wrapFetch(fetch, {
  integration: 'acme-pay',
  operation: 'charge.create',
  correlation: { payment: paymentId, order: orderId },
  tenantId,
});

// ...or record one you made yourself.
recorder.recordExchange(meta, { startedAt, request, response, error });

// 2. A multi-attempt walk (retries, failover): attempts are numbered for you.
const walk = recorder.startWalk({ integration: 'acme-pay', operation: 'charge.create', correlation });
walk.record({ startedAt, response: { status: 502 } });
walk.record({ integration: 'other-pay', startedAt, response: { status: 201 } });

// 3. An inbound delivery (a webhook).
recorder.recordInbound({ integration: 'acme-pay', operation: 'webhook.charge' }, { startedAt, request, response: { status: 200 } });
```

**Metadata only.** Bodies are optional everywhere. For an integration whose
bodies are someone's words (a messaging channel), pass `captureBodies: false`
to `wrapFetch`, or simply give no `body` — method, URL, headers, status,
timing and outcome are still recorded.

**Outcomes.** `ok`, `refused` (the counterparty answered and declined: a
4xx), `failure` (a 5xx, a network error), `timeout` (an abort, a 408/504).
Helpers derive it from the status and the error when the caller does not
say; every outcome but `ok` is a failure for sampling and retention.

## Reading

Only the database sink can be queried. Console, file and Sentry sinks are not,
and `readerOf(sink)` answers `null` for them.

```ts
const log = createPrismaIntegrationLog({
  attempts: prisma.integrationAttempt,
  correlations: prisma.integrationAttemptCorrelation,
});
await log.reader.timeline({ kind: 'payment', value: paymentId });      // ordered, across integrations
await log.reader.list({ integration: 'acme-pay', outcome: ['failure', 'timeout'] }, { limit: 50 });
await log.reader.failureSummary({ from, to });                          // by integration + operation + error class
await log.prune();                                                       // host-scheduled
```

Every read is bounded: the timeline returns at most 500 attempts (and says
when it truncated), pages are keyset-paginated and capped at 200, the
failure summary refuses a window wider than 7 days and returns at most 200
groups.

`recorder.stats()` reports `received`, `recorded`, `sampledOut`, `dropped`,
`correlationRejected`, `written`, `sinkFailed`, `sinkTimedOut`, `inFlight`
and per-sink counters; `prune()` returns how many rows it deleted.

Wiring a host (sink selection, the partial, the prune job): [ADOPTING.md](./ADOPTING.md).
