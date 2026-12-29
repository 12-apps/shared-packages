# Payments platform (`packages/payments/*`)

A portable, vendor-agnostic payments platform, self-contained in this folder
and split along the server/browser boundary into two workspace packages —
deliberately shaped so it can later become a standalone application
(payments microservice + microfrontend) without restructuring:

| package                   | contents |
| ------------------------- | -------- |
| `@12-apps/payments-backend`  | normalized charge/refund/webhook domain, per-provider adapters (PagBank, Stone, InfinitePay, Stripe, Itau), the gateway, merchant-scoped credential settings (masking, verify, single active provider), fetch-native HTTP handlers, storage ports with in-memory + Prisma implementations, and the OWNED Prisma schema fragment + migration |
| `@12-apps/payments-frontend` | plug-and-play MUI components for the payment surfaces — `PaymentProviderSettings` (per-provider config page) and `CheckoutFlow` / `createPaymentFlows().Checkout` (the buyer checkout: Pagamento as the one payment list, then the confirmation, host-composed through ports + design-system slots; see `ADOPTING.md` §3) — plus the headless hooks/clients they build on |

Everything payment-related lives here: code, HTTP surface, UI, database
schema, and migration. Hosts mount it; they don't re-implement any of it.

## Why it is agnostic (the five seams)

1. **Adapter contract** (`PaymentProviderAdapter`) — every provider implements
   `createCharge` / `getCharge` / `refund` / `verifyCredentials` /
   `webhook.verify`+`parse` / `clientConfig`. Provider vocabulary never
   escapes the adapter; a new vendor is one adapter + one registry entry.
2. **Normalized domain** — one `ChargeStatus` lifecycle, one `DeclineReason`
   taxonomy, integer-cents `Money`, and a capability matrix that gates
   operations before adapters are called.
3. **Storage ports** (`CredentialStore`, `ChargeStore`, `WebhookInbox`,
   `ProviderConfigStore`) — the package is database-free at its core; this
   repo wires the provided Prisma adapters, tests wire memory.
4. **Client tokenization abstraction** — `PUBLIC_KEY` (in-page encryption),
   `SDK` (Stripe.js-style), `REDIRECT` (hosted checkout), `NONE` — the real
   frontend difference between vendors, switched on by the components.
5. **Merchant scoping** (`MerchantRef`: `PLATFORM` | `TENANT`) — the platform
   charging its tenants and each tenant charging its own buyers share one
   code path; credentials resolve per merchant.

## Backend quick start

```ts
import {
  createPaymentsGateway, createPaymentsHttp, createSettingsService,
  credentialStoreFrom, defineProviders,
  createPrismaChargeStore, createPrismaProviderConfigStore, createPrismaWebhookInbox,
} from '@12-apps/payments-backend';
import { stoneProvider } from '@12-apps/payments-backend/providers/stone';
import { infinitePayProvider } from '@12-apps/payments-backend/providers/infinitepay';
import { stripeProvider } from '@12-apps/payments-backend/providers/stripe';

const providers = defineProviders({
  stone: stoneProvider(), infinitepay: infinitePayProvider(), stripe: stripeProvider(),
} as const);
// $transaction is REQUIRED — the active-provider switch must be atomic.
const configStore = createPrismaProviderConfigStore(
  prisma.paymentProviderConfig, cipher, prisma.$transaction,
);
// allowStubMode defaults to FALSE — never enable it in production.
const settings = createSettingsService(providers, configStore);
const gateway = createPaymentsGateway({
  providers,
  credentials: credentialStoreFrom(configStore),
  charges: createPrismaChargeStore(prisma.paymentCharge),
  webhooks: createPrismaWebhookInbox(prisma.paymentWebhookEvent),
  onWebhookEvent: async (event, charge) => { /* mark order paid, notify, ... */ },
});
export const paymentsHttp = createPaymentsHttp({
  gateway, settings, charges,
  // REQUIRED: the buyer never chooses the price. Look the order up
  // server-side and return the amount YOU computed.
  resolveChargeRequest: async (merchant, draft) => {
    const order = await loadOrder(merchant, draft.orderRef);
    return {
      reference: order.id,
      amount: { amountCents: order.totalCents, currency: 'BRL' },
      method: draft.method,
      customer: { ...order.customer, ...draft.customer },
      card: draft.card,
    };
  },
});
```

The HTTP handlers are WHATWG `Request → Response` functions — mount them in
Next.js route handlers today; run them as a standalone service later. The
HOST owns auth and merchant attribution (it passes `{ merchant }` per call).
A webhook route may also pass `{ merchant, onWebhookEvent }`: that handler runs
after the gateway's own, for THAT delivery only, and a throw marks the delivery
FAILED like the gateway's would. A replay (`replayWebhooks`) runs the gateway's
handler alone.

## Frontend quick start

```tsx
import {
  createPaymentFlows, createPaymentsSettingsClient, PaymentProviderSettings,
  PT_BR_CHECKOUT_VIEW_COPY, PT_BR_PAYMENT_LIST_COPY,
} from '@12-apps/payments-frontend';

// Settings page (admin):
<PaymentProviderSettings client={createPaymentsSettingsClient({ baseUrl: '/api/payments' })} />

// Checkout page (buyer) — Pagamento is the one payment list:
const flows = createPaymentFlows({
  useCart, ports, copy,                                  // see ADOPTING.md §3
  usePaymentList: () => ({ copy: PT_BR_PAYMENT_LIST_COPY }),
});
<flows.Checkout />
```

Both are theme-inheriting MUI; hosts that want their own pixels use the
exported headless hooks (`useCreateCharge`, `useChargeStatus`) and clients
instead.

### Money taken in person: `@12-apps/payments-frontend/tender-split`

"How was it paid?" for a bill settled at the counter, the table or the door,
with no provider involved. The tenders are cards: tapping splits the bill
equally among the tapped ones (the leftover cent goes to the last), a typed
amount stays fixed until its card is removed, and the tender flagged
`givesChange` reports change instead of refusing an amount above the bill.

```tsx
import { TenderSplit } from '@12-apps/payments-frontend/tender-split';
import { TENDER_SPLIT_COPY } from '@12-apps/payments-frontend/locales';

<TenderSplit
  tenders={[
    { id: 'CASH', label: hostCopy.cash, icon: <CashIcon />, givesChange: true },
    { id: 'PIX', label: hostCopy.pix, icon: <PixIcon /> },
  ]}
  totalCents={bill}
  copy={TENDER_SPLIT_COPY[locale]}
  locale={locale}
  currency="BRL"
  onConfirm={({ legs, changeCents }) => settle(legs)}
  onCancel={close}
/>
```

Everything is required config: the tenders, their names and glyphs, the words,
the locale and the currency. It renders no dialog chrome, so a host puts it in
its own dialog, sheet or page. In `legs`, the last tender that was only tapped
carries no amount. It is "the rest", divided against the total the host's
server composes. See `src/tender-split/math.ts`.

Pass `pinActions` when the split sits in something that scrolls, such as a
dialog on a phone: cancel and confirm stick to the foot of the scroller, on the
theme's `background.paper`. In a split under 400px wide they stack full width
with the confirm on top. The Tab order stays cancel, confirm, and a control
reached by Tab scrolls clear of the pinned foot. It is off by default. On a dialog
or sheet that keeps its dark lift, also pass `surface="raised"`; the default,
`flat`, is for a page or a flat paper.

The panel keeps what is picked and typed to itself. Pass `picks` and `onPicks`
when the host needs it: to say which tender passed the bill, to put an amount
back, or to unmount the panel and bring it back as it was. `readTenderSplit`
reads the picks as the panel does, given what the panel gives it: only the
picks whose tender is still in `tenders`, and `priceOf` when a tender has its
own `priceCents`.

```tsx
const [picks, setPicks] = useState<TenderPick<Tender>[]>([]);

<TenderSplit {...split} picks={picks} onPicks={setPicks} />
```

`onPicks` alone only reports. Without either, nothing changes.

Three more props are for a host that puts the split in its own screen. All are
optional, and without them the panel is what it was:

- `beforeActions` is a node the panel draws just above cancel and confirm: a
  question the host asks before it confirms. It scrolls with the cards and
  never sits in the pinned foot.
- `headingStacksBelow` is the card's inner width, in px (without its padding and
  border), under which a tender's glyph goes over its name instead of beside it.
  It is 120 when omitted. A host with names of two words passes more, such as
  160.
- `initialPick` is `{ tender, focus? }`: the panel opens with that tender
  picked for the whole bill, as one tap leaves it, and `onPicks` reports it
  once. The focus goes to its amount, or to the confirm with
  `focus: 'confirm'`. It is read at the mount only, and a tender that is not in
  `tenders` picks nothing. When the host holds `picks` and they are not empty at
  the mount, it does nothing at all: no pick, no `onPicks`, no focus, so the
  panel comes back as it was. What counts is what the host holds: a held pick
  whose tender is no longer in `tenders` is not drawn, and still stops the
  initial pick, so the panel opens with nothing picked. Drop it from `picks` to
  get the initial pick. A host that mounts the panel again with `[]`, also after
  the person removed every pick, gets the initial pick again.

The same import draws the panel in a React Native app: the `react-native`
condition takes a build made of `@12-apps/ui`, with the same props, answers,
words and cents. Install the peers `@12-apps/ui` and `react-native` there. Two
things are the host's on a device:

- `icon` is a native node, such as `<Icon name="QrCode" color="primary" />`
  from `@12-apps/ui/icons`.
- With `pinActions` the panel scrolls its own cards and keeps the actions under
  them, so give it a bounded height (a sheet's body) and no scroller around it.

### A short capture: option C (FUT-612)

When a capture arrives short of the total, `/status` answers the host's token with a `shortfall` beside it (`checkoutStatusBody`, `{ totalCents, paidCents, dueCents, paidMethod, resolution }`). When the whole amount arrived but an item ran out, it answers a `stockGone` instead. `<CheckoutFlow>` reads both from the same poll and shows them on its confirmation step. The package wires the buyer's two acts itself. `payDifference` raises the balance order with `POST { method, taxId? }`, answered `{ data: <order> }`. `requestShortRefund` asks for the capture back with `POST` and is answered like `/status`. On the server, the host returns it through `refundCaptureOnRequest`.

The host only says where its routes are, as whole paths with `:ref` for the order. It sets `shortPaymentRoutes: { payDifference, refund }` on `CheckoutTransport`, or passes `<CheckoutFlow shortPaymentRoutes>` when it mounts the flow by hand. Both routes default to `<baseUrl>/orders/:ref/pay-difference` and `<baseUrl>/orders/:ref/short-refund`. A `payDifference` or `requestShortRefund` port passed to the flow still wins. A decline sends no fact, so it keeps today's screen.

**Sending a `shortfall` means mounting both routes, or passing both ports.** The checkout client always carries the two calls. Once `/status` states a shortfall, the flow offers "pay the difference" and "cancel and refund", and a host that mounted neither leaves those buttons answering 404.

A refused or offline refund is shown under the two actions, which stay usable for a retry. The refusal shows the server's `error`, or the transport's own `offline` sentence when the request never reached the server.

`resolution` says where the short stands:

- `null` while the buyer can still act.
- `REFUND_PENDING` once a refund was asked and is not back yet, whether a provider series is still retrying it or a person at the store will finish it.
- `REFUNDED` once the capture went back.
- `SETTLED` only when the store collected the difference itself, off the platform, and confirmed. A buyer who paid the difference through the checkout must be answered a plain `PAID` with no shortfall. Otherwise they lose the ordinary paid receipt and read "A loja recebeu o valor que faltava".

### Sizes are rem, through the theme (density)

Every size a frontend component draws, whether font, height, width, padding, gap, radius or offset, goes through `src/components/rem.ts`: `sxRem(px)` in `sx`, and `rem(theme, px)` / `rems(theme, …)` in a theme callback. Each one returns `theme.typography.pxToRem(px)`. The 1px hairline border is the one literal left.

The reason is density (owner, 2026-11-05: "tem que ser rem — se não for rem quebra a densidade"). A host's density mode sets the type scale, and only sizes written relative to it move with it. A `'14px'` literal stays put while the text around it shrinks. This is the same rule `@12-apps/ui/tokens` follows (FUT-2585). It is spelled out locally because this package may not import `@12-apps/ui`.

Code written before FUT-4432 still carries px literals (`panel-tokens.ts` and older components). They are debt, not precedent: converting a file you touch is welcome, and new code never adds one.

## Database (self-contained)

`backend/prisma/payments.prisma` and `backend/prisma/migrations/` are OWNED
by `@12-apps/payments-backend`: three FK-free tables scoped by
`(merchant_kind, merchant_id)` — provider configs (encrypted credential
blob), charges (idempotency uniques), webhook inbox (dedup triple). Prisma has
no cross-package import, so the host's prisma folders hold committed **COPIES**
of these files — never symlinks, which Prisma's migration walk skips, `turbo
prune` dangles and `npm pack` drops. The package stays the only author: no
payment model is hand-written into the application, and a copy that drifts is a
red gate rather than a divergence.
`pnpm --filter @12-apps/payments-backend prisma:sync` writes/repairs the
partial; `prisma:sync:check` is the CI drift gate. Migrations are copied by the
host, which finds them structurally under `backend/prisma/migrations/`.

## Guarantees the gateway owns

- Charge idempotency: merchant-scoped keys, same-process single-flight,
  atomic `(merchant, idempotencyKey)` uniqueness at the store, and the key
  forwarded to providers with native idempotency.
- Webhook idempotency: inbox dedup on `(merchant, provider, eventId)`.
- Forward-only status: no regressions, no contradictory terminal overwrites.
- Fail-closed webhooks: live merchants without a webhook secret reject every
  delivery; for a provider whose deliveries are unsigned (InfinitePay, Itau),
  `verify` re-asks the provider and rejects whatever it does not confirm. The
  one branch that skips verification is stub mode, and every
  adapter reaches it through the same `stubDeliveryTrusted` predicate — a
  SANDBOX credential on a deployment that explicitly granted stub mode, and
  nothing else.
- Charge identity never crosses merchants (create conflicts throw; upserts
  are ownership-scoped).
- **Money is server-authoritative**: the browser sends a draft carrying a
  method and payment instruments — never `amount` or `reference`. The host's
  required `resolveChargeRequest` derives those from its own records, so a
  tampered client cannot underpay or attach a payment to another order.
- **Stub mode can never reach production**: it is a construction-time option
  (`allowStubMode`, default off), applies only to SANDBOX configs, is absent
  from the settings payload type, and is re-decided on every credential
  read — the stored `stub` column is never trusted on its own, so a row
  written by a dev deployment cannot fake payments on a live one. Resolve
  the option with `resolveStubMode(process.env)`: it demands an explicit
  `PAYMENTS_STUB=1` and THROWS in `NODE_ENV=production`. Do not infer it
  from an unrelated variable — inferring it is what let an unsigned webhook
  authenticate itself (FUT-696).
- **A sandbox connection takes no money on a live deployment**: wrap the
  credential store with `liveOnlyCredentials(store, process.env, providers)`.
  While `PAYMENTS_LIVE_DEPLOYMENT=1`, every connection whose routed credentials
  are SANDBOX on an adapter declaring `simulatedSandbox` (PagBank, Itaú: their
  sandbox moves no money) leaves `providerChain` and `defaultProvider`, so the
  buyer config carries no method from it and the charge walk never reaches it;
  a store whose every connection is such a sandbox reads as one with none
  connected. A provider with one host for both modes, or whose key picks test
  or live with no stored environment behind it (InfinitePay, Stone, Stripe), is never
  dropped: a row stored as SANDBOX there can take real money. The settings
  view says the same: `sandboxRefused` on each such masked config (pass
  `liveDeployment: process.env` to `createSettingsService`). A credential read that throws anything
  but `CredentialsError` propagates. Absent means not live, so dev, e2e and
  review boxes keep sandbox. Not `NODE_ENV`: review boxes run `production` too.
- **One active provider, enforced end to end**: `ProviderConfigStore`
  requires an atomic `setActiveProvider` (no sequential fallback exists),
  the Prisma adapter implements it in a transaction, and a partial unique
  index allows at most one enabled config per merchant — so a racing enable
  fails loudly instead of leaving two providers live, and a failed write
  cannot silently take checkout offline by leaving none.

## Connecting providers

Adapters declare `authMode`: `credentials` (paste API keys — the current
default for all four) or `oauth` (merchant clicks Connect and authorizes on
the provider's site). The settings UI switches between a credential form and
a connection card automatically; tokens carry a queryable `expiresAt` and a
dedicated `RECONNECT_REQUIRED` state so lapsed authorizations prompt a
reconnect rather than looking like bad credentials.

See `OAUTH.md` for the flow, what the host must build, and the per-vendor
documentation links.

See `ADOPTING.md` for wiring, the PagBank migration path, and completing a
live adapter.
