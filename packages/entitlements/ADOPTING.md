# Adopting `@12-apps/entitlements` in another project

A step-by-step **integration playbook**. For concepts and the API reference see
[`README.md`](./README.md); this is the "how do I wire it into my app, my DB and
my CI" guide.

The library is **framework-free, DB-free and billing-free**. You supply three
things — a feature catalog, plan definitions, and a `source` that maps a tenant
id to its entitlement state — and you get layered gating, quotas, 402-vs-403
denial semantics and a browser snapshot. Nothing about the host leaks into the
core.

---

## 1. Declare your feature catalog

Model every plan-gated capability as a feature key, and decide two things per
feature: **is it a quota**, and **what happens to existing data when it is
revoked**.

```ts
// lib/entitlements/features.ts
import { defineFeatures } from '@12-apps/entitlements';

export const FEATURES = defineFeatures({
  'exports.bulk':      { onRevoke: 'hide',    description: 'Bulk export' },
  'webhooks.outbound': { onRevoke: 'disable', description: 'Outbound webhooks' },
  'seats.included':    { kind: 'quota', onRevoke: 'readonly' },
  approvals:           { onRevoke: 'disable', defaultWhenEntitled: false },
  'records.read':      { retainWhenRestricted: true },
} as const);

export type AppFeature = (typeof FEATURES.list)[number];
```

Rules of thumb:

- A feature key is a wire to a **code gate**. Plans compose existing keys; they
  can never mint new ones.
- `onRevoke` is a promise to your users that a downgrade destroys nothing.
  Choose it when you add the feature, not when the first tenant downgrades.
- `retainWhenRestricted` is how dunning degrades instead of bricking. At minimum
  keep the tenant's read paths and their own billing page open.
- **The catalog may not be empty**, and `defineFeatures({})` throws. An empty
  catalog is not a lockout: every key resolves `not-supported`, the browser
  snapshot is `{}`, and `withEntitlement` renders a `not-supported` page
  UNLOCKED on purpose — so declaring nothing *opens* every plan-gated page.
  `createEntitlements` refuses one too, for a registry it did not build.

## 2. Define your plans

```ts
// lib/entitlements/plans.ts
import { definePlans } from '@12-apps/entitlements';
import { FEATURES } from './features';

export const PLANS = definePlans(FEATURES, {
  solo:  { entitlements: { 'records.read': true, 'seats.included': 1 } },
  team:  { extends: 'solo', entitlements: { 'webhooks.outbound': true,
                                            'seats.included': 5 } },
  scale: { extends: 'team', entitlements: { 'exports.bulk': true, approvals: true,
                                            'seats.included': 'unlimited' } },
} as const);
```

Declaration order is cheapest → richest and drives every `requiredPlan`. Author
in code, seed to DB rows if your backoffice edits them — the same shape
`@12-apps/rbac` uses for role templates.

**No prices here.** Price, currency, interval and provider ids belong to your
billing tables. Keeping them out is what makes the layer reusable, and it is
also what lets you snapshot a subscriber's entitlements independently of the
plan catalog (see §7).

## 3. Implement the source port (the DB seam)

The only genuinely app-specific part. Union of up to four things:

```ts
// lib/entitlements/source.ts
import type { EntitlementSource } from '@12-apps/entitlements';
import { PLANS } from './plans';

export const source: EntitlementSource<AppFeature> = {
  async load(tenantId) {
    const tenant = await db.client.findUnique({
      where: { id: tenantId },
      select: {
        entitlementOverrides: true,
        featureSettings: true,
        subscription: { select: { planKey: true, entitlements: true, status: true } },
      },
    });

    const sub = tenant?.subscription;
    return {
      // Prefer the SNAPSHOT stored on the subscription over the live catalog —
      // see §7. Fall back to the catalog for tenants with no subscription row.
      plan: sub?.entitlements ?? (sub ? PLANS.get(sub.planKey).entitlements : {}),
      planKey: sub?.planKey ?? null,
      overrides: tenant?.entitlementOverrides ?? {},
      settings: tenant?.featureSettings ?? {},
      status: toLifecycleStatus(sub?.status),
    };
  },
};

/** YOUR billing states → the library's three generic ones. */
function toLifecycleStatus(status?: string) {
  if (status === 'canceled' || status === 'unpaid') return 'suspended' as const;
  if (status === 'past_due') return 'restricted' as const;
  return 'active' as const;
}
```

That `toLifecycleStatus` function is the entire billing seam. The library never
learns what `past_due` means.

## 4. Build the engine

A **module singleton**, like `@12-apps/rbac`'s.

```ts
// lib/entitlements/engine.ts
import { createEntitlements } from '@12-apps/entitlements';

export const entitlements = createEntitlements({
  features: FEATURES,
  plans: PLANS,
  source,
  usage: {
    // ⚠️ Keep this a port. The library must never write this query.
    count: (tenantId, feature) => USAGE_COUNTERS[feature](tenantId),
  },
  cache: redisEntitlementCache,
});
```

**Invalidate on every write** that could change the answer — plan change,
override edit, tenant toggle, subscription status transition:

```ts
await db.subscription.update({ ... });
await entitlements.invalidate(clientId);   // ← never skip this
```

### Tenants in a tree (optional)

If your tenants nest and the plan lives on the root, give the engine your tree
and answer the root's plan on the source:

```ts
export const entitlements = createEntitlements({
  // ...as above
  tree: {
    // null for a standalone tenant or a root.
    rootOf: (tenantId) => findRootId(tenantId),
    // Every tenant below the root, at any depth; never the root itself.
    descendantsOf: (rootId) => findDescendantIds(rootId),
  },
});

const source: EntitlementSource<AppFeature> = {
  async load(tenantId) {
    // ONE statement: the tenant's row joined to its root's plan row.
    const row = await loadTenantWithRootPlan(tenantId);
    return {
      plan: toEntitlementMap(row.plan),
      planKey: row.planKey,
      overrides: toEntitlementMap(row.overrides),
      settings: toSettingsMap(row.settings),
      status: row.status,
      // Absent for a standalone tenant, a root, or a tenant you decide still
      // answers from its own plan. `null` only when the tenant must inherit
      // and no root plan was found: the engine then throws
      // InheritedPlanMissingError instead of resolving a free plan.
      ...(row.inherits ? { inheritedPlan: row.rootPlan ?? null } : {}),
    };
  },
};
```

Which tenants inherit is your decision; the package only applies it. On a write
to the root's plan or status, drop the whole subtree and report what failed:

```ts
const { failed } = await entitlements.invalidateSubtree(rootId);
for (const { tenantId, error } of failed) reportCacheError(tenantId, error);
```

`createApiEntitlements` takes the same `tree` option and passes it to its engine.

## 5. Wrap a guard for your routes / actions

One thin wrapper, used by every route handler, server action and page.

```ts
// lib/entitlements/guards.ts
import { EntitlementRequiredError, QuotaExceededError } from '@12-apps/entitlements';

export async function requireEntitlement(feature: AppFeature, opts: { clientId: string }) {
  try {
    await entitlements.require(opts.clientId, feature);
  } catch (e) {
    if (e instanceof EntitlementRequiredError) throw new PaymentRequiredError(e.toPayload());
    throw e;
  }
}
```

Map both errors to **402**, with `toPayload()` as the body, so the client can
render an upsell that names the right plan.

### Check order

```
session → tenant membership → entitlement (402) → permission (403)
```

Entitlement first: plans are public marketing information, so nothing leaks, and
"upgrade to Pro" is a more useful message than "forbidden". Sequential, never
intersecting — see the README.

## 6. CI enforcement — fail the build on an ungated surface

The load-bearing safety net, and the same technique an RBAC coverage gate uses:
walk every route handler and server action, and fail CI unless each one calls an
accepted guard or is listed, with a reason, in a human-owned exclusions file.

1. Enumerate the guard identifiers that count (`requireEntitlement`, plus your
   RBAC guards).
2. Walk `app/api/**/route.ts` HTTP exports and `**/*actions.ts` server actions.
3. **Attribute guards per exported symbol, not per file** — otherwise a new
   ungated action piggybacks on a guarded sibling.
4. Strip comments and string literals before matching, so a guard named only in
   a `// TODO` never satisfies the gate.
5. Exclusions live in one protected file with a per-entry reason.

If you already have such a gate for permissions, **generalize it once** to serve
both: it is the same per-symbol attribution problem, and two near-identical
walkers will drift.

## 7. Snapshot entitlements on the subscription (if you bill)

Editing the Pro plan must not silently change what existing Pro tenants have.
Store the resolved map **on the subscription** at subscribe time, and read it in
`source.load` in preference to the live catalog (§3).

Migrating a tenant between plan versions then becomes a deliberate, auditable
write rather than an invisible side effect of a marketing change. This is the
single most common thing teams get wrong, and it is unfixable retroactively —
once tenants have drifted you cannot reconstruct what they were promised.

## 8. Wire the client

Resolve **server-side** and pass the snapshot down:

```ts
const snapshot = await entitlements.toSnapshot(clientId);
```

For an SPA, serve it over HTTP. If you already expose a permissions endpoint,
**return both from it** rather than adding a second round trip — the two are
always needed together, and one payload lets the nav resolve hide-vs-lock in a
single pass:

```ts
return Response.json({ permissions, entitlements: snapshot });
```

Then in the nav config:

```ts
interface NavItem {
  requiredPermission?: string | readonly string[];  // missing → HIDE
  requiredFeature?: AppFeature;                     // missing → SHOW, LOCKED, 🔒
}
```

Rendering them differently is the point: a hidden item teaches the user nothing,
a locked one sells. That distinction is only expressible because the layers are
separate.

## 9. Testing

- **Unit** — the resolution matrix across all four layers, quota algebra,
  plan composition, revoke policies.
- **Portability** — a toy second host with its own catalog and zero imports from
  your app. This is what proves the core stayed generic; without it the coupling
  creeps back within a release or two.
- **Integration** — against a real DB (e.g. PGlite): a gated route 402s when
  unentitled and 200s when entitled; an actor who *holds the permission* but not
  the plan gets **402, not 403** (proves the ordering is load-bearing); a
  downgrade leaves rows intact and blocks `create`.
- **Boundary** — importing the React entry pulls in no server surface.

---

## Gotchas checklist

- [ ] **Invalidate the cache on every write.** TTL is a backstop, not correctness.
      A write to a root's plan in a tenant tree uses `invalidateSubtree(rootId)`,
      and reports its `failed` ids.
- [ ] **Check-then-act is not atomic** — enforce quotas in the insert's
      transaction wherever an overage matters.
- [ ] **Never intersect permissions with entitlements** — you lose 402-vs-403
      and the upsell with it.
- [ ] **Only `not-entitled` is an upsell.** A tenant-disabled or restricted
      feature must not offer one.
- [ ] **Snapshot entitlements on the subscription** before you have subscribers,
      not after.
- [ ] **`0` means "none", not "unset"** — that is what lets a tier zero out an
      inherited quota.
- [ ] **Never `retentionWindowDays(...) ?? 0`.** `null` means keep everything;
      `0` is a full-history purge. Branch on `=== null`.
- [ ] **Declare at least one feature.** An empty catalog resolves every key
      `not-supported`, which the page gate renders UNLOCKED — it opens the app
      rather than closing it. `defineFeatures({})` and `createEntitlements`
      both refuse it.
- [ ] Keep `UsageCounter` a **port**; the moment the library writes a query it
      stops being portable.
- [ ] The CI gate must attribute guards **per exported symbol** and strip
      comments/strings, or ungated surfaces slip through.
- [ ] `retainWhenRestricted` on at least the read paths, or dunning bricks
      accounts you are still trying to collect from.

---

## 10. Or: mount the whole surface (`createApiEntitlements` + `createWebEntitlements`)

Steps 3–8 wire the ENGINE by hand. Since the surface factories landed, a host
can instead mount both halves and keep only config:

```ts
// server — Hono host (other frameworks: adapt `api.routes`, ~40 lines)
import { entitlementsRouter, PT_BR_ENTITLEMENTS_MESSAGES } from '@12-apps/entitlements/hono';

const { app: entitlements, api } = entitlementsRouter({
  features: FEATURES,
  plans: PLANS,                               // or `null`, explicitly, for no ladder
  source: { load: loadTenantState },          // your DB seam (step 3)
  usage: usageRegistry,                       // createUsageRegistry(...) — audited at boot
  defaultPlanKey: 'solo',                     // must be a tier the ladder declares
  pricing: PRICING_ROWS,                      // display data from YOUR billing
  formatPrice: moneyInYourCurrency,           // REQUIRED — your currency, your wording
  messages: PT_BR_ENTITLEMENTS_MESSAGES,      // REQUIRED — every sentence the surface answers with
  comparison: buildTierComparison,            // your pricing cards (each with `priceNote`)
  planChangeRequests: planRequestPort,        // your lead table, behind the port
  resolveActor: async (c) => {
    const grant = await requireTenantStaff(c);      // YOUR auth + RBAC
    return grant && {
      tenantId: grant.tenantId,
      userId: grant.userId,
      permissions: grant.permissions,               // must contain `plan:request` to ask
    };
  },
});
app.route('/api/admin/:tenantSlug', entitlements);
// api.requireEntitlement / api.requireQuota / api.engine for your own gates
```

```tsx
// browser
import { createWebEntitlements, PT_BR_ENTITLEMENTS_WEB_COPY } from '@12-apps/entitlements/react';

const { page: PlanPage, UpsellHost, withEntitlement } = createWebEntitlements({
  apiBase: `/api/admin/${tenantSlug}`,       // REQUIRED, and refused when blank
  canRequestPlanChange: can('plan:request'), // REQUIRED — resolved by YOUR RBAC
  copy: PT_BR_ENTITLEMENTS_WEB_COPY,         // REQUIRED — every sentence the screens render
  switchLocation: tenantSwitchLocation,      // feature -> { path, label } in YOUR routes
  plansPath: `/${tenantSlug}/planos`,
  LinkComponent: RouterLink,                 // your router's Link
});
```

Routes served (relative to the mount): `GET /entitlements` (the snapshot the
provider renders from), `GET /plan` (view + pricing cards), and — only when
`planChangeRequests` is configured — `GET|POST /plan/request`.

**The wire contract, explicitly.** Every SUCCESS body ships in the
`{ data: … }` envelope (`{ data: { plan } }`, `{ data: { snapshot } }`,
`{ data: { request, created } }`). Denials and refusals are NEVER wrapped:
402/409/404 carry `{ error, code, feature, reason, requiredPlan }` and 400/403
are plain `{ error }` bodies. The packaged react half unwraps the envelope for
you. The POST answers `request: { id, status }` only — the lead's details
(`requestedPlanKey`, `createdAt`) live on the read next door, so the
`PlanChangeRequestPort.create` you implement returns exactly that pair.
`TenantPlanView.price` is whatever your `formatPrice` returns: the package
holds no currency of its own.

**Wiring is checked at ASSEMBLY.** `createApiEntitlements` calls
`assertApiEntitlementsConfig` before it builds anything, and throws an
`EntitlementsConfigError` naming the field. A required option nobody validates
is still fail-open, so it also refuses EMPTY collections rather than reading
them as a deliberate lockout:

| refused | why it is not a lockout |
|---|---|
| an empty `features` registry | every key resolves `not-supported`, and `withEntitlement` renders a `not-supported` page UNLOCKED — an empty catalog opens every gated page rather than closing it |
| `plans` present but empty | every denial silently becomes unsellable (`requiredPlan: null`) while the surface claims to have tiers; pass `plans: null` to mean it |
| a `defaultPlanKey` outside the ladder | every unrecognised tenant lands on a tier nothing can score |
| a tier with no `pricing` row | the plan screen falls back to the raw plan key, which this surface promises a customer never sees |
| a declared quota with no `usage` | the ceiling reads `used = 0` forever and is never enforced |
| a missing `formatPrice` | the package would have to pick a currency |
| missing `messages` | the package would have to answer in another product's words — pass `PT_BR_ENTITLEMENTS_MESSAGES`, or your own `EntitlementsMessages` |

`createPlanImpact` and `createRetention` do the same for their own empty
collections — an empty `surfaces` map made the grandfathering report answer
"nobody loses anything, move the whole fleet to the cheapest tier" about a
fleet it never measured.

### A screen's own plan comparison (`PlanCompare`, `openPlanCompare`)

A plan-locked screen can open a popup that sets ITS rows side by side across
the tiers on sale, marks the tenant's own tier, and ends on the upsell prompt's
ask (FUT-5062). It reads the same `GET /plan` payload as the plan page and
draws the same matrix, so the two cannot disagree about what a tier includes.

**Give the rows a stable key.** `ComparisonLine.key` is optional on the wire,
and only a line that carries one can be picked: the dialog filters by key,
never by the translated label. Use the feature key the line describes:

```ts
// your `comparison` builder (server)
{ key: 'chat.assistant', label: messages.chatAssistant, included, detail: null }
```

**Open it** from the controlled component, or from anywhere through the upsell
channel (the `UpsellHost` you already mount renders it):

```tsx
const { PlanCompare } = createWebEntitlements({ /* … */ });

<PlanCompare
  open={open}
  onClose={close}
  keys={['chat.line', 'chat.assistant', 'chat.own-model']}
  plan="max"                 // optional; default: the cheapest upgrade with every row
  feature="chat.assistant"   // optional; filed beside the ask
/>

// or, with no component of your own:
import { openPlanCompare } from '@12-apps/entitlements/react';
openPlanCompare({ feature: 'chat.assistant', keys: CHAT_KEYS, plan: 'max' });
```

| prop | |
|---|---|
| `keys` | the rows, by `ComparisonLine.key`, shown in the payload's order; unknown keys are ignored, and no match shows `copy.planCompare.empty` |
| `plan` | the tier to offer; a tier that is not an upgrade offers nothing |
| `feature` | the feature that prompted the ask, sent with `POST /plan/request` |

**A screen's own title and words (FUT-3921).** The popup is reusable: a screen
can word its rows itself and ask for every plan on sale, not one.

```ts
openPlanCompare({
  feature: 'reports.email',
  title: 'Reports',
  subtitle: 'What each plan does on this screen.',   // optional, under the title
  footnote: 'Only plans on sale today are listed.',   // optional, under the table
  illustration: <Mascot />,                           // optional, beside the subtitle
  rows: [
    { key: 'reports.list', label: 'Exported list' },
    { key: 'reports.email', label: 'E-mail summary' },
    { key: 'reports.email', label: 'PDF attached' },  // a key may repeat
  ],
  offer: 'each',
});
```

| prop | |
|---|---|
| `keys` or `rows` | one is required at `openPlanCompare`. `rows` is `{ key, label }[]` in the screen's order, labels in the screen's own copy; the key picks the tier line that decides the marks and may repeat; a key no tier carries drops its row. (The `PlanCompare` component's props are looser, since props are merged from several places; `rows` wins when both are given) |
| `title` | the dialog's title; default `copy.planCompare.title` |
| `subtitle`, `footnote`, `illustration` | optional; nothing is drawn for one that is omitted. The package words and draws none of them: the subtitle (and picture) sit under the title above the table, the footnote under the table |
| `offer` | `'cheapest'` (default: the one ask above) or `'each'`: one `copy.planCompare.learnPlan` action per upgrade tier in the payload, a link to `plansPath?plan=<tier key>`, solid for the tier flagged `recommended` (else the last), outlined for the rest. `plan` is ignored; with no `plansPath` there is nothing to link and it falls back to `'cheapest'`; with no row compared it offers no plan, only the all-plans link |

The actions sit side by side in equal columns only while the longest label fits
on ONE line in a column; otherwise each takes the whole row, centred. A label
never wraps inside its button.

`?plan=<tier key>` is a hint to the host: this package's own plans page does
not read it, so today the action lands on the plans page. A host that routes
the plans screen may read it (to scroll to or highlight the tier).

"Your plan" is the payload's `current` tier, shown even when it is no longer on
sale; the columns are the tiers the host's `comparison` builder keeps, so a
plan off sale appears only as the tenant's own. A host `copy.planCompare`
written before `learnPlan` existed gets the en-US wording for it.

**The link adapter must forward every prop and the ref.** The "Conhecer"
action is a `Button` rendered through `LinkComponent`, and the button's look
(`className`) and its keyboard focus ring (`onFocus`, `onBlur`, `ref`, `tabIndex`
and `aria-*`) arrive as props of that link. `EntitlementsLinkProps` is the
anchor's props plus `to` and `ref`; an adapter that forwards only `to` and
`onClick` still navigates, but draws a bare link with no visible focus:

```tsx
// WRONG: drops className, the handlers and the ref
const RouterLink = ({ to, onClick, children }: EntitlementsLinkProps) => (
  <Link to={to} onClick={onClick}>{children}</Link>
);

// RIGHT: everything the surface passed reaches the router's link
const RouterLink = ({ to, children, ...rest }: EntitlementsLinkProps) => (
  <Link to={to} {...rest}>{children}</Link>
);
```

The ask is the upsell prompt's own: without `canRequestPlanChange` the dialog
names the plan and says who can ask, with no button. With no `plan`, a tenant
whose own tier already includes every compared row is told so and offered
nothing. `plansPath` adds the "all plans" link (a 40 px target). The footer
sits in the dialog's actions slot, pinned under the rows.

Layout is chosen by the width the dialog MEASURES, not by a breakpoint: a
table (160 px label floor, 88 px per tier) where it fits — three tiers from
~426 px of frame, four from ~514 — and otherwise stacked rows, each label on
its own line with the tiers' marks and names on the line under it, which
fits five tiers at 320 px. The frame scrolls sideways rather than clip.
Below the theme's `sm` breakpoint the dialog itself is the library's inset
bottom sheet. Tiers are read cheapest first, in the payload's order
(`TenantPlanPayload.comparison`).

Copy: `copy.planCompare` (`title`, `currentBadge`, `offeredBadge`, `empty`,
`alreadyIncluded`, `retry`, `closeLabel`) —
both packs carry it. It is OPTIONAL, so a hand-written `EntitlementsWebCopy`
from before it keeps compiling: a missing block falls back to the en-US pack's
(the package resolves no active locale; the host picks its pack by hand), so a
host writing its own pt-BR object should add it. The marks and column heading
are `copy.comparisonTable`'s, the ask `copy.upsell`'s.

### The money boundary, drawn precisely

`Plan`, `Subscription` and `PlanChangeRequest` are **billing models and stay in
the host**. What crosses into the package:

- the tier ladder as **config** (`definePlans` output — no price, interval or
  provider id);
- pricing **display rows** and pre-assembled comparison **cards** (strings and
  cents your billing computed — the package words them, never computes them);
- the plan-change ask through the **`PlanChangeRequestPort`** — a lead for a
  human, written to YOUR table. The package cannot write a tier, mint a charge
  or reach a provider.

The one table the machinery itself needs — `RetentionWatermark`, the
"downgrade never deletes" anchor — ships with the package
(`prisma/entitlements.prisma` + migrations, adopted via
`pnpm --filter @12-apps/entitlements prisma:sync` and the host's structural
migration copy).

⚠️ **`retention_watermarks.client_id` carries NO foreign key and NO cascade**
(the payments doctrine: a package model must not reference a table it cannot
know). Two consequences you own as the adopter: your repository layer is the
ONLY tenant boundary — every read and write of the watermark goes through the
package's `createRetention`, which scopes by `clientId` — and deleting a
tenant orphans its watermark rows. Sweep them in whatever job deletes the
tenant (`DELETE FROM retention_watermarks WHERE client_id = $1`), or accept
the orphans: they are two-column rows keyed by a tenant id that no sweep will
ever resolve a window for again.

### The coverage gate

`scripts/entitlements-coverage.mjs` (published with the package, zero
dependencies) is the page-side gate: every routed SPA page is either wrapped
in `withEntitlement("<key>", …)` or allowlisted with a reason. Point it at
your app with a JSON config:

```jsonc
// apps/admin/entitlements-coverage.config.json — paths relative to this file
{
  "routesFile": "src/routes.tsx",
  "pagesDir": "src/pages",
  "featuresFile": "../web/lib/entitlements/features.ts",
  "exceptionsFile": "entitlement-gate-exceptions.json",
  // Nullable, but NEVER omittable: `null` opts out of the check each drives,
  // while an absent key fails the run — for a completeness gate, silence must
  // be a decision, not an omission.
  "navFile": "src/shell/nav-groups.ts",
  "tenantSwitchFile": "src/lib/tenant-switch-locations.ts",
  // Optional: the <Route path="…"> whose children are the config pages the
  // tenant-switch map may point at (default "config").
  "configRoutePrefix": "config",
  // Optional: how the routes file spells its page imports; derived from
  // pagesDir's basename when omitted ("./pages/" for "src/pages"). The gate
  // fails rather than passes when the prefix parses zero routed exports.
  "routesImportPrefix": "./pages/"
}
```

```jsonc
// package.json
"entitlements:coverage": "node node_modules/@12-apps/entitlements/scripts/entitlements-coverage.mjs --config entitlements-coverage.config.json"
```

Note the file itself still imports nothing, but running it from
`node_modules` means the CI lane must install first — a caller of 12-apps/ci's
`entitlements-coverage.yml` that passed `install: false` for the vendored copy
flips that input when adopting the packaged one.

---

## 11. Migrating from 1.20.1 — the app-agnostic release

1.20.1 shipped one application's commercial policy inside a package published
as generic: its currency, its billing interval, its top tier's name, and copy
naming its own word for a tenant. Every one of those reached a silent host
through a default, so upgrading is a set of things you now have to **say**.

### What was removed

| removed | replace it with |
|---|---|
| `formatPrice` (export from `./server`) | your own function, passed as the required `formatPrice` config. The old body worded Brazilian Reais and said "free" in pt-BR at zero — reproduce it in your host verbatim if that is genuinely your currency. |
| `buildTenantPlanView(…)`'s defaulted `usage` and `priceLabel` parameters | both are positional and REQUIRED now — and the copy wave appended a seventh: `buildTenantPlanView(planKey, decisions, pricing, describe, usage, priceLabel, messages)`. Pass `{}` for no measured usage. |
| `EntitlementsActor.canRequestPlanChange` | `EntitlementsActor.permissions: readonly string[]`, which must contain `plan:request` (or whatever `planRequestPermission` names). |
| the pricing card's hardcoded `/mês` | `ComparisonTier.priceNote: string \| null` — your interval, per card, or `null`. |
| `PAYMENT_REQUIRED_MESSAGE` (export from `./server`) | the required `messages.paymentRequired` — the same words live on `PT_BR_ENTITLEMENTS_MESSAGES.paymentRequired`, and `entitlementDenialResponse(error, messages)` now takes the messages beside the error. |
| `ENTITLEMENTS_PERMISSIONS` (constant) | `entitlementsPermissions(labels)` — the ids and specs unchanged, the role-editor words now yours (pt-BR: `PT_BR_ENTITLEMENTS_PERMISSION_LABELS`). |
| `withEntitlement` (standalone export from `./react`) | `createWithEntitlement(copy.pageLock)` — or take the already-bound gate off `createWebEntitlements(...)`, which is the common path. |
| `QuotaRaceError`'s default pt-BR message | `createWithinQuota`'s required `raceMessage` (pt-BR hosts: `PT_BR_ENTITLEMENTS_MESSAGES.quotaRaceRetry`). |
| `describeLoss(loss)`'s compiled-in sentence | `describeLoss(loss, messages)` — the line is `messages.lossLine(loss)`, the host's words. |
| the hardcoded top-tier name in `formatTierBreakdown` | nothing: the ladder's own richest tier is read off `plans.list`. |

### What became required

| field | where | what happens if you omit it |
|---|---|---|
| `formatPrice` | `ApiEntitlementsConfig` | `EntitlementsConfigError` at assembly |
| `pricing` | `ApiEntitlementsConfig` | same — and it must name every tier in the ladder |
| `plans` | `ApiEntitlementsConfig` | same — pass `null` explicitly for hand-assigned maps |
| `usage` | `ApiEntitlementsConfig`, when the catalog declares a quota | same |
| `messages` | `ApiEntitlementsConfig` | same — every sentence the surface answers with (pt-BR hosts pass `PT_BR_ENTITLEMENTS_MESSAGES`) |
| `canRequestPlanChange` | `WebEntitlementsConfig` | throws from `createWebEntitlements` |
| `apiBase` non-blank | `WebEntitlementsConfig` | same |
| `copy` | `WebEntitlementsConfig` | same — every sentence the screens render (pt-BR hosts pass `PT_BR_ENTITLEMENTS_WEB_COPY`) |
| `raceMessage` | `createWithinQuota` options | typecheck failure — the 409 retry sentence, beside the `message` you already write |
| `priceNote` | every `ComparisonTier` your `comparison` builds | typecheck failure |
| `permissions` | every `EntitlementsActor` your `resolveActor` returns | typecheck failure |

### What this package now contributes back

```ts
import {
  entitlementsPermissions,
  PT_BR_ENTITLEMENTS_PERMISSION_LABELS,
} from '@12-apps/entitlements/server';

export const PERMISSIONS = composePermissions(
  // `plan:request` — this surface's own write. The labels are YOUR role
  // editor's words for it; the pack is the origin host's pt-BR.
  entitlementsPermissions(PT_BR_ENTITLEMENTS_PERMISSION_LABELS),
  YOUR_OWN_PERMISSIONS,
  …,
);
```

`entitlementsPermissions(labels)` returns plain data in `@12-apps/rbac`'s
`PermissionContribution` shape, declared locally so this package takes no
dependency on your RBAC. The labels are a required argument because they render
in your role editor — segment words are copy, not mechanism. Compose the
contribution, grant the id to whichever role may commit the tenant to a price
conversation, and hand the resolved answer to both halves: `permissions` on the
server actor, `canRequestPlanChange` in the browser.

Annotate it with `satisfies`, never with an explicit
`EntitlementPermissionContribution` annotation carrying a `string` type
argument: the interface deliberately has **no** `= string` default, because one
`string` branch absorbs every literal id in a composed union.

### Two behaviour changes, not just types

- **`createFeatureSettings(...).set()` now refuses a feature the tenant is not
  entitled to**, throwing `EntitlementRequiredError` — the same condition
  `describe()` already reported as `entitled: false` and your config panel
  already renders as a dead Switch. Map it through your existing denial
  handler. Before this, a tenant could store `true` for a feature they did not
  have; the value changed no decision while they stayed unentitled, and then
  the feature came up already ON the moment a plan change granted it — which
  is exactly what `defaultWhenEntitled: false` exists to prevent.
- **`createRetention(...).prunableRange()` now refuses a feature that is not in
  `retentionFeatures`**, matching `retentionWindowDays`. The read half always
  refused; the half that hands back a range to prune BY did not.
- **`prunableRange()` also answers `null` for a window that is not a positive
  finite number** (`0`, negative, `NaN`, `Infinity`), and writes no watermark
  when it does. See the warning below — that gap could destroy data.

### ⚠️ Never write `retentionWindowDays(...) ?? 0`

`retentionWindowDays` returns `null` to mean **keep everything**: the grant is
`unlimited`, the tenant is not entitled, or the key is not declared in this
build. Coalescing that to `0` inverts it into a full-history purge —
`windowDays: 0` puts the cutoff at `now`, so `cutoff > since` passes for every
watermark and the range handed back is everything the tenant ever wrote.

```ts
// ✗ NEVER. "Keep everything" becomes "delete everything".
const windowDays = (await retentionWindowDays(tenantId, feature)) ?? 0;
const range = await prunableRange(tenantId, feature, windowDays, now);

// ✓ Branch on null and stop. "Nothing to prune" is a normal sweep outcome.
const windowDays = await retentionWindowDays(tenantId, feature);
if (windowDays === null) return 0;
const range = await prunableRange(tenantId, feature, windowDays, now);
if (!range) return 0;
```

`prunableRange` now refuses a non-positive window itself, so the `?? 0` form no
longer deletes anything. Keep the `=== null` branch anyway: the guard is a
backstop, and the explicit branch is the only form that still reads correctly
if a window ever reaches a pruning query by some other route.

### Things to check on your side

- Any host code importing `formatPrice` from `@12-apps/entitlements/server`.
- Every `ComparisonTier` your billing assembles (the `priceNote` field).
- Every `resolveActor` and every direct `route.handle({ actor })` call.
- Your `entitlements-coverage` config: the gate now FAILS rather than passes
  when it parses zero feature keys out of `featuresFile`, or zero destinations
  out of `tenantSwitchFile`. Both were vacuous-pass paths.

### Cross-package wiring this package does NOT do for you

It exports the seam and stops there, deliberately — but the seams exist, and a
host that leaves them unwired gets silence rather than an error:

- **Notifications.** `createChannelEntitlementFilter(engine, channelFeature)`
  is the entitlements half of a per-send channel policy; install it in your
  notification router. Declare the always-on channel's feature
  `retainWhenRestricted`, or the dunning message that collects payment gates
  itself off. There is **no** packaged event for "quota exhausted" or "plan
  changed" — if you want to tell somebody, emit it from your own writer.
- **Audit.** No write on this surface is audited by the package. The plan-change
  lead is written through YOUR port, so stamp it there; a platform override or
  a tenant switch is written by YOUR repository, so stamp it there.
- **Cache invalidation.** `engine.invalidate(tenantId)` is a call the package
  cannot make for you on a plan, override or status write — only
  `createFeatureSettings.set()` invalidates, because it is the one writer this
  package owns.
- **Jobs.** Monthly quota windows need no reset job: `monthWindowStart(now, tz)`
  makes usage reset by EXCLUSION, so last month's rows simply fall out of the
  window. Retention pruning IS a job, and it is yours — the package supplies
  `retentionWindowDays` and `prunableRange`, never a sweep.
- **Realtime.** Nothing is published when a plan changes. A tenant's open tab
  keeps its snapshot until it re-reads `GET /entitlements`; if that matters,
  push your own event and have the SPA refetch.
