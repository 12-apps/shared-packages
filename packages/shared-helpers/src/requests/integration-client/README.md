# Integration client

`createIntegrationClient` is the one client an outbound HTTP integration goes
through. It retries only when a retry cannot repeat a side effect, honours
`Retry-After`, times out each attempt and the whole call, and fails with a typed
`IntegrationError`.

```ts
import { createIntegrationClient, IntegrationError } from '@12-apps/shared-helpers/requests/integration-client';

const acme = createIntegrationClient({
  name: 'acme-pay',
  baseUrl: 'https://api.acme.test/v1',
  fetch: recordedFetch, // the host's fetch, already recorded (see below)
  headers: () => ({ authorization: `Bearer ${token()}` }),
  timeoutMs: 10_000,
  totalTimeoutMs: 30_000,
  retry: { maxAttempts: 3, baseDelayMs: 250, maxDelayMs: 10_000 }, // the default
});

const { status, headers, data } = await acme.request<{ id: string }>({
  method: 'POST',
  path: '/charges',
  json: { amount: 1000 },
  idempotencyKey: orderId, // sent as Idempotency-Key; makes the POST retryable
});
```

The same exports are on `@12-apps/shared-helpers/requests`, but that barrel also
loads `apiFactory`, which replaces undici's global dispatcher at import. The
`/requests/integration-client` subpath has no import-time side effect.

## Request

`request({ method, path, query?, headers?, json? | form? | body?, idempotencyKey?, timeoutMs? })`
returns `{ status, headers, data }`. Any method and any auth header. `json`
sets `content-type: application/json`, `form` sends
`application/x-www-form-urlencoded`, `body` is sent as is (no streams: a retry
sends it again). A JSON response is parsed; any other body comes back as text,
an empty one as `undefined`.

## When it retries

| method | retried on |
|---|---|
| GET, HEAD, PUT, DELETE, OPTIONS | a network error, a timeout, 408, 429, 5xx |
| POST, PATCH (any other method) with `idempotencyKey` | the same |
| POST, PATCH without a key | only a connect error: `ECONNREFUSED`, `ENOTFOUND`, `EAI_AGAIN`, `UND_ERR_CONNECT_TIMEOUT`, anywhere in the `cause` chain. The request never left. |

A connect error is one of the `connectErrorCodes` option's codes (default
`DEFAULT_CONNECT_ERROR_CODES`, the four above). A host whose own reader
counts more codes as never sent (`EHOSTUNREACH`, `ENETUNREACH`, a refused TLS
certificate) passes its list, which replaces the default. Name only codes
raised before a byte of the request is written: a code like `ECONNRESET` can
follow a request that arrived.

A **refusal before the provider** is retried like a connect error, whatever
the method, with the same backoff. That is an answer the option
`refusedBeforeProvider({ status, headers })` says came from a CDN or firewall
in front of the provider and not from the provider itself. A host knows its
provider's shape: an HTML 403 where the API answers JSON, for example (iFood's
Akamai edge, FUT-5389). Without the option, every non-2xx is the provider's
own answer, and a predicate that throws counts as false.

Any other 4xx is never retried. A timeout on a POST without a key is not
retried: the request may have arrived.

The wait is exponential backoff with full jitter (a uniform wait up to
`baseDelayMs * 2^(n-1)`, capped by `maxDelayMs`), or the response's
`Retry-After` (seconds or an HTTP-date), also capped by `maxDelayMs`. No
attempt and no wait runs past `totalTimeoutMs`: the last attempt is cut short
at the deadline, and a wait that would cross it ends the call instead.

## Failure

Every non-2xx after the retries, every network error and every timeout throws
`IntegrationError` with `integration`, `method`, `path` (never the query
string), `kind` (`timeout`, `network` or `http`), `attempts`, `status`,
`providerCode` (a JSON body's `error.code`, else its `code`), `body` (trimmed,
at most 2 KB) and the original `cause`.

## Logging is the host's fetch

The client builds no logger. Pass the `fetch` the host already records, for
example `@12-apps/integration-log`'s `recorder.wrapFetch(fetch, meta)`: every
attempt, retries included, is then one recorded exchange. To number the
attempts of one call, `onAttempt({ integration, attempt, method, url, status?,
error?, durationMs, willRetry })` is called once per attempt. A host that
records through a walk (`recorder.startWalk`) rather than `wrapFetch` feeds the
walk from it; use one or the other, or each attempt is recorded twice. A hook
that throws is ignored.

`sleep`, `random` and `now` are injectable for tests.
