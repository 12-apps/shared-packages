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
  Sinks run in a microtask nobody awaits, each isolated with its own timeout
  and given its own deep-frozen copy of the record; every failure is counted
  in `recorder.stats()`, never propagated. Redaction is linear: every value
  pattern is anchored and bounded. An object body (or a JSON string up to
  1 MiB) is redacted by its keys first, walking at most 20,000 nodes and
  twice the body cap in string characters, and only then capped, so a huge
  sibling field never strips a card's id or holder of their card context.
  Any other string body past twice its cap is cut to its head BEFORE it is
  scanned as text. Three 5 MB bodies cost a few tens of milliseconds.
- **Never persists a secret.** Redaction runs once, in the core, before
  fan-out — a sink cannot receive an unredacted record. It is deny-by-default
  (authorization and bearer headers, API keys, tokens, secrets, passwords,
  card numbers, CVV, tax ids, phone numbers, e-mail addresses, credential
  query parameters, JWTs, provider secret keys, opaque high-entropy tokens),
  callers may add rules, and nothing can remove one. ONE key classifier
  judges header names, JSON keys, form keys (`card[cvc]` included), query
  parameters and the `name=value`, `"name": "value"`, `name: value` and
  `<name>value</name>` shapes inside free text; any key ending in `key`,
  `auth`, `pass` or `pin` is a secret unless it is a known look-alike
  (`idempotency-key`, `publishable_key`, `bypass`). OAuth's `code` is a
  secret in a query string, a form, or a JSON body with OAuth siblings
  (`grant_type`, `redirect_uri`, `code_verifier`); elsewhere `code` is an
  error code and stays. `sign` and `didi-header-sign`, 99Food's request
  and webhook signatures, are secrets everywhere. A card number is found inside a longer digit run
  and in printed groups, and the short groups after it (CVV, expiry) go
  with it. Provider object ids (`pi_…`, `ch_…`, `evt_…`) are ids and stay;
  client secrets (`…_secret_…`) and secret keys do not. Values become typed
  markers that keep their shape: `[redacted:card:len=16:last4=4242]`.
- **Bounded.** Failures are never sampled out; successes are sampled at a
  configurable rate (default 1). Bodies are capped at record time (16 KiB by
  default). Retention is 24 hours for successes and 48 hours for failures by
  default, overridable per integration, and turned into an `expiresAt` on
  every row, counted from when the attempt was RECORDED (a `startedAt` in
  the future cannot keep a row forever), so the prune is an indexed delete.
  A hanging sink cannot grow memory: successes stop at 80% of `maxInFlight`
  pending records and failures at the bound, so a burst of successes never
  crowds out a failure; what does not fit is dropped and counted. Durations
  and attempt numbers are clamped to the INT4 columns.

## Entry points

| import | what |
|---|---|
| `@12-apps/integration-log` | the core: `createIntegrationRecorder`, the attempt types, `createRedactor`, the policy defaults and types, `IntegrationLogConfigError`, `readerOf`. No fan-out, sink delivery or policy internal, so nothing here hands a sink an unredacted record. No database, framework or Node builtin. |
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
bodies are someone's words (a messaging channel), set
`policy.integrations[name].captureBodies = false`: it applies to `record`,
`recordExchange`, `recordInbound`, walks and `wrapFetch` alike (which then
does not even clone the response). Method, URL, headers, status, timing and
outcome are still recorded. `policy.integrations[name].redaction` adds rules
for that integration only, on top of the base and the global rules.

**`meta`.** Any attempt may carry up to 16 small scalar facts — an inbound
delivery's verdict, say: `meta: { verdict: 'refused', reason: 'bad_signature' }`.
Keys are id-shaped, values are strings of at most 256 characters, numbers or
booleans, and each goes through the same redaction as a body (an `api_key`
becomes a marker). Anything else is dropped and counted in
`stats().metaRejected`.

**`wrapFetch` reads bounded.** It reads a response clone up to twice the body
cap and at most five seconds, then cancels the clone; it never reads a
`text/event-stream`. A long-lived stream is never read to its end.

**Outcomes.** `ok`, `refused` (the counterparty answered and declined: a
4xx), `failure` (a 5xx, a network error), `timeout` (an abort, a 408/504).
Helpers derive it from the status and the error when the caller does not
say; every outcome but `ok` is a failure for sampling and retention. The
error class is `http_4xx_auth` (401/403), `http_4xx`, `http_5xx`, `timeout`
(an abort, `ETIMEDOUT`, a 408/504) or `network` (`ECONNRESET`,
`ENOTFOUND`, …), read through the error's `cause` chain; the cause's
message is kept in the message.

**What redaction does not catch.** A phone number or a tax id written
without punctuation in free text is removed only when it is certain: an
11-digit CPF or 14-digit CNPJ whose check digits hold, and a phone number
written with its `+` country code. A bare 10- or 11-digit phone number in a
sentence is NOT removed: no rule tells it from an order number without
removing those too. Put people's details under a named key (`phone`,
`document`), where the key decides. A string body that is not JSON and is past twice the
cap (or JSON past 1 MiB, or JSON the caller or `wrapFetch` cut short) is
judged as text: `name=value`, `"name": "value"` and `<name>value</name>`
shapes are judged by their key, and inside `"card": {…}` (any key holding
`card` or `cartao`) by the card rules too: its `id`, `holder`, `name`,
`number` and expiry go, its brand and last digits stay. The span ends at
its closing brace, or at the end of a text cut before it. Nested
`<card><id>` XML is not given card context.

## Reading

Only the database sink can be queried. Console, file and Sentry sinks are not,
and `readerOf(sink)` answers `null` for them.

```ts
const log = createPrismaIntegrationLog({
  attempts: prisma.integrationAttempt,
  correlations: prisma.integrationAttemptCorrelation,
});
await log.reader.timeline({ kind: 'payment', value: paymentId });      // ordered, across integrations
await log.reader.timeline(ref, { order: 'desc', cursor, tenantId });    // the next page: `nextCursor`
await log.reader.list({ integration: 'acme-pay', outcome: ['failure', 'timeout'] }, { limit: 50 });
await log.reader.failureSummary({ from, to });                          // by integration + operation + error class + outcome
await log.prune({ batchSize: 1000, maxBatches: 100 });                 // host-scheduled: { deleted, done }
```

Every read is bounded: the timeline returns at most 500 attempts per page
(and a `nextCursor` when there is more), filtered by `tenantId` when given, pages are keyset-paginated and capped at 200, the
failure summary refuses a window wider than 7 days and returns at most 200
groups.

`recorder.stats()` reports `received`, `recorded`, `sampledOut`, `dropped`,
`correlationRejected`, `metaRejected`, `written`, `sinkFailed`,
`sinkTimedOut`, `inFlight` and per-sink counters. An invalid attempt counts
as `dropped`, never as `sampledOut`; a rejected Sentry send counts as
`sinkFailed`. `prune()` returns how many rows it deleted and whether it
reached the end.

Wiring a host (sink selection, the partial, the prune job): [ADOPTING.md](./ADOPTING.md).
