# @12-apps/payments-backend

The server half of the payments surface: a provider-agnostic gateway, the
adapters behind it, the credential and charge stores, the webhook pipeline, and
the background reconciliation that catches what a webhook missed.

Six providers ship today — **PagBank**, **Stripe**, **Stone**,
**InfinitePay**, **Itaú** (Pix only, over mTLS) and **Pix manual** (the store's
own Pix key as a static code, confirmed by hand) — behind one adapter contract.
Adding a seventh is a catalog entry and an adapter; it is not a change to any
host.

### Charges only the store can confirm

A provider whose `capabilities.confirmation` is `MANUAL` (Pix manual) is never
told it was paid: nothing calls back, and its `getCharge` answers PENDING
forever. The host settles it through the gateway instead:

- `gateway.confirmManualCharge(merchant, provider, id)` — someone saw the money
  arrive. PENDING → PAID in one compare-and-set (`ChargeStore.transitionPending`),
  then the gateway's `onWebhookEvent` runs exactly as for a provider webhook, so
  the host settles the order the one way it knows. Over a charge already PAID
  it re-runs the handler (the recovery after a failed settlement).
- `refuseManualCharge` / `expireManualCharge` — "não recebi", or the store's
  window lapsed. PENDING → CANCELED / EXPIRED; refused over a confirmed charge.
- `refreshCharge` reads the stored snapshot for such a charge and never writes.
- `ChargeOptions.confirmation: 'AUTOMATIC'` (also on `RaiseChargeRequest` and
  `buyerCheckoutConfig`) leaves these providers out, for a lane nobody watches.

## The rule this package exists to enforce

**A host keeps mounts and config. Everything else is the package's.**

That means the host supplies who is calling (the resolved actor and its
permission ids), where the data lives (the DB seam), and its own commercial
policy — plan ceilings, retry ladders, the words a buyer reads. The package
owns the mechanism: which API to call, how to shape the request, how to read
the response, when a charge may be reused, what a webhook meant, and the
double-charge rules around retrying.

If a host finds itself parsing a provider payload, mapping a status, branching
on a vendor's name, or restating a vendor's hostname, that code belongs here.

## Where to start

**[`../ADOPTING.md`](../ADOPTING.md)** is the integration guide — database,
backend wiring, frontend wiring, migrating an existing PagBank integration,
completing a live adapter, and consuming the package from another repository.
Read it before wiring anything; this file is only the orientation.

The two mounts it points you at:

- `mountPayments` — the provider credential/settings surface, given host auth,
  tenant resolution and the DB seam.
- `createPaymentFlowsBE` — the buyer checkout.

## A few exports worth knowing by name

These are the seams hosts most often re-implement by accident:

| export | answers |
|---|---|
| `pagbankApiBase(environment)` | PagBank's Orders API host. **Required argument** — a helper that guesses when asked about "no environment" is one that can route money at the wrong host silently. |
| `reconcilePendingCharges` | the sweep that re-reads charges the provider never called back about, so a dropped webhook does not strand a paid order |
| `createPrismaChargeStore` | the charge store the gateway and the sweep share |
| `classifyReversalEvent` | which reversal shape a delivery is — chargeback, whole refund, `PARTIAL_REFUND` (the rest of the payment stands), dispute |
| `WebhookReactorPorts.recordPartialRefund` | what a host does when PART of a charge went back (FUT-8477). Optional and must be idempotent; without it a part never parks the payable. `uncertain` means a person must look. `ChargeStore.recordRefundPart` (in both shipped stores) counts each part once |
| `supportsPartialRefund(caps, method)` | whether a provider refunds PART of a charge paid with that method (FUT-4571): `partialRefunds` (every method) or `partialRefundMethods` (PagBank: card only, Pix stays manual). Read the pair through it, never the boolean alone |
| `chargeStillFree(snapshot, rows)`, `refundRowsOfCharge(store, charge)` | how much of ONE charge can still go back (FUT-9338): captured, returned, on the way and free, from the stored snapshot and every refund row of the charge under ONE reference, read in one statement on the host's transaction; a charge refunded under two references needs the rows of both. With `unknown`, do not send by itself. It sees only this package's records: a host with money returned outside them takes the LOWER of `freeCents` and what it still owes |
| `chargeDeadlinePassed`, `pixChargePayable`, `hostedChargePayable` | whether a charge already raised is still payable |
| `gateway.captureCharge` | takes the money an AUTHORIZED charge only holds, and persists the PAID it answers (FUT-4082); `UnsupportedOperationError` where the provider cannot |
| `gateway.quoteInstallments` | the provider's own price for a card charge in 2..12, the buyer paying the interest (FUT-4382) — what to show before paying; a typed `refusal` where the provider quotes none |
| `gateway.resolveAttempt` | what became of an earlier `charge`, without ever charging (FUT-9770): the charge, the proof that there is none, or why nobody can say. See below |
| `attemptIdempotencyKey` | the per-attempt key that keeps a repriced order from being handed the old amount |
| `spreadTenders(bills, tenders)` | which part of each tender pays each bill when one payment settles several (FUT-8072): exact to the cent on both sides, in the order given. Tenders come net of change; a total that does not match, or an amount that is not whole cents, is a typed `refusal` with nothing spread |
| `createCaptureRecompose({ stores })`, `judgeCapture` | a Pix sale with lines written off after its charge was raised (FUT-1262), after the payment: the total rewritten to the live one, a partial over-capture recorded and alerted, a full write-off refunded whole (recorded when it cannot be) |

### Asking about an earlier attempt (FUT-9770)

`gateway.resolveAttempt(merchant, { idempotencyKey, reference })` asks what an
earlier `charge` with that key left behind. It NEVER charges, on any path. Use
it where the money is no longer wanted (the card is gone, the plan ended) and a
charge whose answer was lost must still be settled; to charge again, call
`charge` with the same key. `reference` is the one the charge was made with.

| `answer` | means |
|---|---|
| `CHARGE` | the stored charge, in whatever state: paid, open or refused. Read `charge.snapshot.status`. One that only the provider had is stored first |
| `NO_CHARGE` | proven: no attempt recorded under the key left a charge. As with `NO_ATTEMPT`, another process may be mid-charge: look at the age of your own row before you let it go |
| `NO_ATTEMPT` | nothing is recorded under the key, and no provider was asked. Never the answer when you pass `calls`. NOT proof: an attempt is recorded only once the provider answers, so another process may be mid-charge. Decide by the age of your own row |
| `CANNOT_SAY` | not an answer about the money: do not charge. `reason` says what may settle it. Log `provider`, `message` and, when something was thrown, `error`: a failed lookup is NOT sent to `onProviderFailure` |

| `reason` of a `CANNOT_SAY` | when | what may settle it |
|---|---|---|
| `LOOKUP_FAILED` | the lookup failed or timed out, or the provider is searched by date and your attempt ledger did not return `createdAt` | asking again later |
| `CHARGE_NOT_SAVED` | the provider has the charge and your charge store refused it; `message` names its id | asking again once the store takes it |
| `PROVIDER_UNREGISTERED`, `PROVIDER_NOT_CONNECTED` | the provider is not in this gateway, or the merchant disconnected it or turned it off | asking again once it is back |
| `REFERENCE_MISMATCH` | the attempt was made with another reference | asking with that reference |
| `LOOKUP_UNSUPPORTED` | the provider has no lookup by reference | a person |
| `CONFIRMED_BY_HAND` | only the store can confirm this provider's charges | a person |
| `NO_CHARGE_ID` | the attempt created a charge and recorded no id for it | a person |
| `ATTEMPT_UNPROVEN` | an attempt is recorded that proves neither a charge nor the lack of one | a person |
| `ANOTHER_KEYS_CHARGE` | the charge found is stored under another key; it is never returned | a person |
| `MORE_THAN_ONE_CHARGE` | two charges each have, or can still take, the money; `message` names them and none is stored. With `calls`, also a charge found beside a stored decline | a person |

An attempt that stopped with no answer is answered only by a later check of the
SAME provider, by the same reference, that found no charge. A refusal, a skip or
another provider's check recorded after it speaks for its own attempt alone. With
no charge stored or recorded under the key, every stop left open is asked about.
One charge that has or can take the money is the answer, even when another
provider cannot say. A declined or refunded one is the answer only when nothing
else is left that cannot say.

`charge` reads the same attempts. When your ledger does not return `createdAt`
and the provider is searched by date (Stripe), it stops with
`AmbiguousChargeError` too while a stop is still open.

A charge already stored under the key, or an attempt recorded as `SUCCEEDED` or
`ADOPTED`, ends the ask first, as it does in `charge`: no open stop is asked
about. So a `CHARGE` that is open or expired does not prove that no money was
taken. An earlier stop at another provider, never asked about, may hold it. That
takes two processes charging with one key at the same time.

#### When you marked the call (FUT-9789)

Pass `calls: { providers, firstCallAt, lastCallAt }` when you saved, before the
call, whom you were about to charge through (see "Marking a cycle before its
charge"). A process that died mid-charge left no attempt, so what is recorded is
no longer the end of the ask:

- every provider named is asked, from the first call to the last and around now,
  whatever is recorded. With `NO_CHARGE`, no call in that time charged;
- only a stored charge that was not declined answers at once. A stored decline is
  the answer when nothing else is found. A charge found beside it is
  `MORE_THAN_ONE_CHARGE`, for a person: the key already answers the decline;
- a `NO_CHARGE` is not recorded for a provider that has no open stop, so the next
  `charge` still goes to it.

Known limit: a provider searched by date (Stripe) is searched 15 minutes to each
side of every moment it is given. The calls are given as the first and the last,
so their whole span is read, but a charge the provider stamped more than 15
minutes after `lastCallAt`, and more than 15 minutes ago, is not found. Cut your
provider calls well under 15 minutes.

It throws only when a store of yours cannot be read: unread attempts are not
"no attempt". An ask and a `charge` under one key take turns, so an ask made
during a charge answers from what the charge left. That lock is per process, as
the one between two charges is.

### A card refused as PagBank 400 (FUT-6219)

A 400 or 422 `40002` that names one of the buyer's card fields (number, expiry,
CVV, holder name, an encrypted card or a saved card PagBank refuses) now ends
the charge as a thrown `ChargeDeclinedError` with reason `INVALID_CARD`, under
every failover policy, where it used to be a `NoProviderSucceededError` after a
hop to the next provider. The original `ProviderRequestError` is its `cause`, so
`describeProviderFailure`, `providerRejectionReasons`, `providerExchangeReport`
and the activation evidence still read its status, codes and request/response.
`checkoutRefusalFor` answers it as `{ code: 'CARD_DECLINED', declineReason,
message: copy.cardRefused }`, status 400, for every thrown classified decline.

### Stub card tokens

A stub-mode card charge settles PAID unless its token is a decline marker. A
`-declined` suffix or a `tok_declined` prefix is DECLINED with `CARD_DECLINED`
(a known refusal: the walk stops and the buyer reads it). `tok_declined_unexplained`
is DECLINED with `UNKNOWN` (FUT-6217): the one refusal nobody explains, which a
`TECHNICAL_AND_DECLINE` chain cascades to the next provider and a pinned charge
returns as a plain decline.

### Cycle collection in instalments (FUT-4382)

`createCycleCollector(deps).collectByCard(cycleId, { installments })` charges
the card on file in one payment by default, exactly as before. With a count of
2..12 it re-asks the collecting provider for its price at the moment of the
charge — a total shown to the buyer earlier is never reused — raises the QUOTED
total split in that count, pinned to that provider so failover cannot move it,
and tells `CycleStore.recordRaised` the cycle's `principal` apart from the
`total` taken. The returned snapshot carries `installments` and `principal`;
the gateway's charge store does not (it keeps what the adapter answered), so
persist the split from `recordRaised`.

`{ cardholderPresent: true }` sends the quote and the charge
customer-initiated, for the cardholder paying from a screen. A
customer-initiated charge on a stored card may need 3-D Secure or the CVV and
can come back PENDING; settlement arrives by webhook as usual.

#### Marking a cycle before its charge (FUT-9789)

A process that dies between the provider's charge and your write leaves a cycle
that reads as never charged. Replace it, and the new id is a new key: the
customer can pay twice. Give `CycleStore` the optional pair `calls`:

- `mark(cycleId, providers)` runs after every check that can skip and right
  before the provider. Save the providers and the time on the cycle's own row,
  in one statement, and return the whole mark. A mark already there is added to:
  `firstCallAt` stays, the providers are joined, and `lastCallAt` always moves
  forward, by at least a millisecond. Return `'no-longer-open'` or
  `'being-processed'` to refuse: nobody is charged, and the collector returns it
  as `skipped`. A throw charges nothing.
- `clear(cycleId, mark)` runs when the call is proven to have charged nothing and
  no other call was marked before it. Remove the mark only while the row carries
  exactly that one. If it throws, the charge's answer still comes back and the
  optional `onClearFailed(cycleId, error)` is told: log it there.

While a mark is there, do not replace the cycle. Ask `gateway.resolveAttempt`
with it as `calls` first. The providers come from `gateway.providersFor`, every
one the charge may reach: a wrapper of your gateway must pass it through, or the
charge is refused. With no `calls`, a cycle is charged exactly as before.

A marked charge reads the chain once and sends a new charge only to the
providers it marked. A chain changed in between, or a provider that became able
since, reaches nobody the mark does not name: such a provider is skipped and
reported, and the next charge marks it. A charge an earlier attempt already made
is still read back where it is. Your wrapper must pass the options of
`gateway.charge` through too (`chain` and `only`).
`credentials` should also give `providerChain`, which `credentialStoreFrom`
does. Without it a card cycle reads the chain twice, and a member of the chain
that the mark leaves out, such as one no adapter is registered for, gets no
`SKIPPED` attempt and no `onProviderFailure` report.

The gateway answers the cycle's id with any charge already stored under it, so
a retry can get back an earlier attempt at another amount or count. The
collector then records the charge id with the split that charge itself reports
(none, when it reports no count), never the new quote, and sets
`chargeMismatch` on the result. The amount is always compared; the count only
where the adapter reports it on the snapshot (`installments`), which none does
yet. Without a report, the count is recorded only for a charge this call just
raised; a stored one handed back records principal and total without a count,
with `chargeMismatch: 'count-unconfirmed'`.

The package sets no rate. A provider prices instalments by declaring
`installments: InstallmentCapability` (`maxInstallments`, `merchantInitiated`,
`quote`); one that declares none is skipped, never charged in one payment and
never charged the principal in N:

| skip | when |
|---|---|
| `installments-unsupported` | the provider quotes nothing — PagBank is refused here, before any quote or charge, until its buyer-interest contract is proven in a sandbox — or the gateway handed over has no `quoteInstallments` |
| `installments-out-of-range` | the count is not an integer in 1..12, or is past the provider's `maxInstallments` |
| `installments-merchant-initiated` | the provider splits only with the cardholder present (`merchantInitiated: false`) and the call did not pass `cardholderPresent: true` |

Each is a code, never a sentence: map it to your own copy. For tests and stub
mode, `simulatedInstallments()` is a deterministic table — 1x interest-free,
2..12 on 2.99% a month — to attach to any adapter:
`{ ...adapter, installments: simulatedInstallments() }`.

### Parked hosted links (FUT-4072)

A re-tap hands back a parked hosted link only where a fresh walk would land
first — the link's provider heads the current chain, or the providers ahead of
it are ones its walk failed over from and are still down. A link moved past is
voided, or marked superseded on its row and handed to your recorder. A link the
void finds already PAID becomes the answer, and the charge raised in its place
is retired instead — unless that one was paid too, which is recorded as
`DOUBLE_PAID` (both charge ids, for a refund) and answered with the charge paid
in this attempt. Every further moved-past link the void finds paid is recorded
`DOUBLE_PAID` against the charge answered, and reported to `onProviderFailure`.

**`createChargeRaiser` resolves `{ answer, paidEarlier }`** (it used to resolve
the snapshot). `answer` is the charge to answer the buyer with. When
`paidEarlier` is `true`, `answer` is an EARLIER charge of the reference that the
buyer already paid (its status is PAID or AUTHORIZED), not one raised now. A
host must then:

- **settle** the reference with `answer` — the same settlement a webhook or a
  poll would apply, with `answer.amount` as the captured amount;
- when `answer.status` is AUTHORIZED, **capture** it first —
  `gateway.captureCharge(merchant, provider, providerChargeId)` (FUT-4082) —
  and settle only on the PAID it answers: the buyer's money is held, not yet
  taken, and an authorization left alone lapses back to the buyer while the
  reference reads paid. PagBank, Stone and Stripe capture; a provider with
  none throws `UnsupportedOperationError`, and that charge is the owner's to
  capture or refund in the provider's panel. The same holds for the charge a
  `DOUBLE_PAID` keeps;
- **show paid**;
- and **skip** everything it does with a freshly raised charge: no redirect to
  `answer.hostedCheckoutUrl`, no attaching it as the pending charge, no
  recording it as this attempt's instrument use (a "last used" stamp), and no
  refusing it as a method or amount mismatch with the request.

When `paidEarlier` is `false`, handle `answer` exactly as the snapshot the
raiser used to return. (The checkout mount does all of this itself.)

Seams the guarantees need — optional in the types for compatibility, effectively
**required**:

- `ChargeQueryStore.markSuperseded` (both shipped stores implement it). Without
  it a superseded link is never marked, so it can be offered back after the
  chain flips again and is retired on every attempt that meets it.
- `gateway.stillWalkedPast` (the shipped gateway implements it, from the attempt
  ledger and the outage breaker `health`). Without it — or without `health` —
  every re-tap during a head outage mints a fresh link and retires the last.
- `correlation.supersede` on the checkout mount, `onSuperseded` on
  `createChargeRaiser`: the record a later payment of the superseded link must
  meet in your payment handling. Make it idempotent on provider + charge id, and
  route `DOUBLE_PAID` to a refund.
- `ChargeRaiseGateway.clientConfigChain` is now required.

**Outage reuse is only as wide as the breaker's memory.** Reuse during an
outage asks the gateway's `health` whether the providers ahead are STILL out.
`createMemoryProviderHealth` is per process: a re-tap that lands on another
instance, or arrives after a restart, finds the breaker closed, walks the chain
again, and supersedes the parked link — marked on its row and recorded, never
silent, but a new link for the buyer all the same. A host running more than one
instance should pass `createSharedProviderHealth(resolve)` (FUT-4083): `resolve`
answers a store with a Redis text cache's `get`/`set`/`del`/`incrementWindow`
(or null, for the memory breaker), and every instance over it shares open,
half-open and closed.

Nothing here decides what a payment *means* to your domain. Orders, stock,
subscription cycles and the copy a buyer reads stay in the host, on its own
vocabulary.

## Webhook wire schemas

`@12-apps/payments-backend/webhook-wire` exports each provider's strict wire
schema for the payload it posts (PagBank Order and legacy notification, Stone,
Stripe, InfinitePay, Itaú Pix) and `webhookWireSchema(provider, payload)`, which
picks one by provider key (PagBank by payload shape). A host that reports or
refuses undeclared keys walks these definitions instead of keeping its own
copies. Walk them; do not `parse` a delivery with them: every documented key is
required at parse time, and a real delivery may omit one. It needs `zod` (>=4)
as a peer.

## Server-only

This package reads credentials and calls provider APIs. It is never imported
into a browser bundle; the browser half is `@12-apps/payments-frontend`, whose
subpaths are types-only where they cross the boundary.
