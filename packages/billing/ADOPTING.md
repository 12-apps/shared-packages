# Adopting `@12-apps/billing`

A host adopts this package in passes, and each one is independently useful: the
isomorphic domain first (no ports, no config beyond two numbers), then the
collection binding, then the HTTP surface, and the plan screen. Nothing forces
the later ones.

## 1. The domain

Replace hand-rolled period arithmetic and status ageing with the package's, and
keep your numbers where they are:

```ts
// lib/billing/status.ts — your policy, the package's mechanism
import { createBillingLifecycle } from "@12-apps/billing";

/** Days after a cycle's due date before the customer is penalised at all. */
export const GRACE_DAYS = 7;
/** Days after the SAME due date before the account is suspended outright. */
export const SUSPEND_AFTER_DAYS = 30;

const lifecycle = createBillingLifecycle({
  graceDays: GRACE_DAYS,
  suspendAfterDays: SUSPEND_AFTER_DAYS,
});

export const { effectiveStatus, daysWithoutPaying, graceEndsAt, suspendsAt } = lifecycle;
```

The file that used to hold the algorithm now holds only the decision, which is
the shape every one of these adoptions converges on.

`createBillingLayer` is the same move with two tables instead of two numbers:

```ts
const billingLayer = createBillingLayer<EntitlementMap<AppFeature>, LifecycleStatus>({
  lifecycle,
  lifecycleByStatus: { trialing: "active", active: "active", past_due: "restricted", unpaid: "suspended", canceled: "active" },
  keepsItsTier: { trialing: true, active: true, past_due: true, unpaid: true, canceled: false },
  defaultTier: () => ({ planKey: DEFAULT_PLAN_KEY, plan: { ...PLANS.get(DEFAULT_PLAN_KEY).entitlements } }),
  frozenTier: (entitlements) => toEntitlementMap(FEATURES, entitlements),
});
```

Both tables must name every status; an omission throws at construction rather
than defaulting a state you never considered into one you did.

### Pricing per unit

Where the host multiplies a unit count by a price by hand, hand both to
`createUnitPricing({ currency }).cycle(...)` and persist the charge it returns
as it is: its `lines`, its `units` and its `idempotencyKey` (a unique index on
the key is what makes a retried job charge once). A host that also bills
usage composes the two with `createUsagePricing().compose({ base:
units.base(input), ... })`. A `null` from `cycle`, `base` or `prorate`, and a `NONE` from `nextCharge`,
mean nothing is due: a total of 0 (a 100% promotion, a fixed amount off
floored at 0, a price of 0) is never a charge, so never send a zero amount to
the provider. A unit joining a paid year calls `prorate`, with
the host's time zone. A change of plan or period goes through
`scheduleChange`, `undoChange` and `nextCharge` on the terms the host stores,
and the subscribe and switch flows run `createRootGuard({ isRoot })` first.
See the README's "Pricing per unit".

## 2. Collection

`createSubscriptionCollection` binds the payments package's cycle collector to
your platform merchant. You supply the two stores:

```ts
const collection = createSubscriptionCollection({
  payments,                       // () => Promise<{ gateway, credentials }>
  merchant: PLATFORM_MERCHANT,    // kind: "PLATFORM" — never a tenant's own account
  enabled: platformCollectionEnabled,
  cycles: async () => cycleStore(await getPrismaClient()),
  instruments: lookupInstrument,
});
```

`cycles` is a **factory**, called per collection, because a host builds its
store over a database client it resolves lazily. `enabled` is checked first and
early: a deployment with no platform account should do nothing quietly rather
than throw once per customer deep inside the gateway.

`collection.collectByCard(cycleId, options?)` takes the collector's own
`CardCollectionOptions` (`installments`, `cardholderPresent`) and hands them
through unchanged; omitted, it is one payment, merchant-initiated. Charge in
instalments THROUGH this binding — never by rebuilding the collection from
`createCycleCollector` in the host.

## 3. The card-on-file surface

Adopt through `@12-apps/wiring/consumer` and bind `http`. The four descriptors
mount under whatever prefix you give them:

| method | path | |
|---|---|---|
| `GET` | `/card` | display metadata only |
| `POST` | `/card/session` | open a vault session |
| `POST` | `/card` | finish one (`{ sessionId }`) |
| `DELETE` | `/card` | take every card off file |

Three obligations come with it.

**`copy` is required, in full.** Every rejection this surface can produce needs
a sentence and a status code in your words. A blank message or a 2xx status
fails at construction.

**The guard stays in your route file.** The package resolves nothing about who
is calling; it reads `request.actor.ownerId` and no more. Keeping the guard
written where a coverage gate can read it is the point — a route whose
authorization hid behind a helper reads as unprotected to the gate, and to the
next person opening the file.

**`findTarget` must resolve from your own row.** The subscription id it returns
is stamped into provider metadata by `begin` and demanded back by `complete`;
resolving it from anything the request influenced would defeat the check that
stops one owner attaching a card to a stranger's subscription.

A host that keeps one route file per endpoint (because its coverage gates read
guards out of route files) still adopts: mount by hand from the assembled
aggregate, and pin `unclaimedRoutes(wired.routes, claimed)` to `[]` in a unit
test. That pin is what turns "a version bump shipped a descriptor this host
never mounted" from a silent 404 into a red test.

## 4. The plan screen

Install `react` and `@12-apps/ui` (6.182.0 or newer) beside this package; both
are optional peers. Then render `PlanBillingScreen` from
`@12-apps/billing/react`, or bind it once through
`@12-apps/billing/manifest/web`. The host owns:

- **the read**: map its subscription and charge rows to `BillingAccount`, with
  every figure already computed (`nextCharge`, `scheduleChange` and the unit
  pricing of section 1 are where they come from);
- **the words and formatters**: `PlanBillingWords`, `formatMoney`, `formatDate`;
- **the callbacks**: reject when an act did not happen, show the message there,
  and pass the new `account` when it did;
- **the card form**, the charge-status block and the identity row, as `slots`;
- **the route and the permission**: the package declares neither.

The props are listed in the [README](./README.md#the-plan-screen).

## What this package will never take from you

Anything a second platform would answer differently: the windows, the ladder,
the gate tables, the copy, the status codes, the guard, the schema. If you find
yourself wanting a default for one of them, that is the seam working — the
value is a decision, and a decision with a default is a decision nobody made.
