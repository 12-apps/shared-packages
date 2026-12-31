# Adopting @12-apps/consent

A server half, a table and three screens. Every secret, label, wording id and
sentence is a required argument: a default could silently change what a buyer
agreed to, or stop an old mail's link from working.

The peers, each optional, with the lowest version that works:

| peer | from | needed by |
|---|---|---|
| `@12-apps/wiring` | 1.9.0 | the server half and its manifests. An older adapter drops the raw answers of the sign-up tick and of a closed store |
| `@12-apps/ui` | 6.246.0 | the three screens |
| `@tanstack/react-query` | 5.0.0 | the three screens |
| `react` | 19.0.0 | the three screens |

## 1. The table

`prisma/consent.prisma` is one model, `MarketingConsent` on
`marketing_consents`, scalars only. Copy it and its baseline the way your host
copies any plugin's (`pnpm --filter @12-apps/consent prisma:sync` for the
partial, the plugin-migration sync for the migration).

- **The foreign keys are yours.** `user_id` and `client_id` are by-value
  scalars. Add both in a migration of your own, `ON DELETE CASCADE`, so an erased
  account or store takes its consents along. The package never deletes a row.
- **The baseline is replay-safe.** A host that already has the table, with rows,
  runs it and nothing changes: every statement is `IF NOT EXISTS`, with the names
  below. A later column will be a migration of its own.

### The table is a contract

A host may read `marketing_consents` with SQL of its own, for example to pick
who receives a mail. So these stay stable across every 1.x release:

| what | value |
|---|---|
| table | `marketing_consents` |
| columns | `id`, `user_id`, `client_id`, `channel`, `granted_at`, `source`, `wording_version`, `revoked_at`, `revoked_source`, `updated_at` |
| an active consent | `channel = 'EMAIL' AND revoked_at IS NULL` |
| `channel` | `EMAIL` |
| `source` | `SIGNUP`, `CHECKOUT`, `ACCOUNT` |
| `revoked_source` | `ACCOUNT`, `UNSUBSCRIBE_LINK`, `LIST_UNSUBSCRIBE`; null exactly while `revoked_at` is |
| one row per | (`user_id`, `client_id`, `channel`), unique |
| the index such a read uses | `marketing_consents_active_idx` on (`client_id`, `user_id`) where `revoked_at IS NULL` |

Read the table freely; write it only through `grantMarketingConsent` and
`revokeMarketingConsent`, which keep the first dates and write the audit row.

## 2. The ports

```ts
import * as consent from '@12-apps/consent';

const writes: consent.ConsentWritePorts<Tx> = {
  transaction: (work) => prisma.$transaction((tx) => work(tx)),
  audit: (tx, row) => tx.myAuditTable.create({ data: row }), // the SAME transaction
  wording: { grant: 'my-wording-id', revoke: 'my-withdrawal-id' },
};

const reads: consent.ConsentReadPorts = {
  reads: async () => consentReads,           // see below
  gateOn: (clientId) => storeAsks(clientId), // does this store ask for consent?
};
```

- `transaction` runs the work in one transaction, and a throw undoes it. To grant
  inside an order's own transaction, pass a port that calls `work(tx)` with it.
- `ConsentReads.marketingConsent.findMany` selects a `client` relation (`slug`,
  `name`, `marketingConsentEnabled`). A host whose schema has that relation
  passes its Prisma client as it is. The package's own model has none, so a host
  on the bare partial answers with two reads: the consents, then their stores.
- `gateOn` is asked before every grant from a route and never before a revoke.

## 3. Secrets and labels: keep them for ever

```ts
import { createTokenSigner } from '@12-apps/consent/token';

const unsubscribe = createTokenSigner({ secret: () => mySecret(), label: 'my-app:marketing-unsubscribe:v1' });
const signupTick = createTokenSigner({ secret: () => mySecret(), label: 'my-app:marketing-signup:v1' });
```

- An unsubscribe token has **no expiry**: it sits in mails already delivered.
  Change its secret or its label and every one of those links stops working, and
  a buyer who cannot unsubscribe is a legal problem. Pin both in a test, with a
  literal token.
- The sign-up tick lives ten minutes (the `signup_marketing` cookie), so a change
  there costs at most the sign-ups in flight.
- Give each kind of token its own label. The label is what stops a token of one
  kind from passing as another under the same secret. `label: null` signs the
  payload alone; it exists for a token a host already issued that way.
- `secret` is called at every signature. Make it throw when nothing is set, so
  nothing is ever signed with an empty key.
- **The wording ids** are stored with each consent as the proof of what the buyer
  read. A changed sentence takes a new id; an id is never used again for another
  sentence.

## 4. The routes

```ts
import { consentManifest } from '@12-apps/consent/manifest';
import { consentServerManifest } from '@12-apps/consent/manifest/server';

host.adoptServer({
  manifest: consentManifest,
  server: consentServerManifest,
  bindings: { http: { mountPath: '/api/shop', config } }, // config: ConsentApiConfig
});
```

| route | caller | answers |
|---|---|---|
| `GET /marketing-consents` | buyer | the buyer's stores, `{ tenantSlug, storeName, granted }[]` |
| `PUT /marketing-consents` | buyer | grant or revoke at one store; 403 `CONSENT_IMPERSONATED`, 404 `TENANT_NOT_FOUND`, 409 `CONSENT_NOT_ASKED` |
| `PUT /marketing-consents/signup` | anyone | 204; plants or clears the tick's cookie |
| `GET /marketing-unsubscribe` | anyone | `{ valid, storeName }`; never writes |
| `POST /marketing-unsubscribe` | anyone | revokes what the token names; 400 `UNSUBSCRIBE_BAD_TOKEN` |

The routes answer; **your adapter guards**. Before it calls `handle` it must:

1. Resolve the actor: a `ConsentBuyer` on the two account routes, 401 without
   one. `personal` is false for an impersonated session and for an agent's
   bearer. On the three public routes pass a `ConsentVisitor`, `{ userAgent }`,
   and never `null`.
2. Parse the input with the exported schemas: `accountConsentBody`,
   `signupTickBody`, `unsubscribeQuery`, `unsubscribePageBody`.
3. On `POST /marketing-unsubscribe`, ask `oneClickToken(request)` first. A string
   is a mail client's one-click (RFC 8058): parse `{ token }` with
   `unsubscribeOneClickBody` and pass `oneClick: true`. `null` is a one-click with
   no token: refuse it. `undefined` is the page's own JSON: pass
   `oneClick: false`. A cross-site check must let the one-click through, since it
   comes from a mail provider.

After creating an account, call `applySignupTick(ports, userId)`. Call it only
there: a returning buyer's sign-in never takes a tick.

## 5. The screens

They need `@12-apps/ui`, `react` and `@tanstack/react-query`, under your theme
and query client. Import each from its own subpath, lazily where the page is on a
first load; `@12-apps/consent/tick` is the light part a checkout or sign-up page
may load with itself.

Each takes its `copy` and a `transport`:

```ts
const transport = { request: myRequest, basePath: '/api/shop' };
```

`request(path, init)` resolves with the answer's `data` and rejects with an error
that carries the HTTP `status`: the unsubscribe page tells a dead link (400) from
a failure by it.

A **slot** is a component of yours that draws one styled shell. It holds no
rule: render what it is given, and put `testId` in `data-testid`. Declare it at
module level; one made inside a render mounts again at every render.

| screen | slot | what it draws |
|---|---|---|
| `./box` | `Row { testId, children }` | the row around the checkbox and its note, with your form's spacing |
| `./account-setting` | `Card { title, intro, testId, children }` | the settings card your other account settings wear |
| `./unsubscribe-page` | `Confirm { disabled, onConfirm, testId, children }` | the button that asks for the revoke |
| `./unsubscribe-page` | `Exit { to, testId, children }` | the link that leaves the page, through your router |

Besides them:

- `OrderMarketingConsent` and `SignupConsent` take `useStoreAsk(tenantSlug)`, a
  hook that answers `{ name, gateOn, signedIn }` from reads the page already made.
  Pass the same hook for the component's whole life.
- The form owns the tick, starts it unticked and sends it with its own request:
  `withMarketingConsent(order, ticked)` at a checkout,
  `sendSignupTick(transport, slug, ticked)` at a sign-up press.
- `UnsubscribePage` takes the link's `token` and `links: { news, home }`: where a
  dead link's reader can still switch the news off, and where a done one leaves
  to. It only asks; the revoke is a POST on the tap, because mail scanners open
  every link.
