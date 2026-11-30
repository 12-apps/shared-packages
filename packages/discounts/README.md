# @12-apps/discounts

The discount / promotion domain, extracted from its origin host and made
host-agnostic: an **evaluator** that decides what a cart actually pays, and an
**admin CRUD surface** shipped as wiring-contract route descriptors over a
store port.

No database, no framework, no clock, and **no baked user copy**.

## What is in the box

| entry | what it is |
|---|---|
| `@12-apps/discounts` | the engine: `evaluateDiscounts`, `previewItemDiscount`, `comboOffersForItem`, `matchCombo`, the vocabulary, the rejection copy port |
| `@12-apps/discounts/pt-BR` | the pt-BR rejection pack, imported by hand |
| `@12-apps/discounts/server` | `createApiDiscounts`, the `DiscountStore` port, the permission contribution, the MCP tools |
| `@12-apps/discounts/server/pt-BR` | the pt-BR pack for the admin surface's sentences |
| `@12-apps/discounts/manifest` | the shared wiring manifest |
| `@12-apps/discounts/manifest/server` | the `http` capability |

## The model

A discount is a **percentage** (basis points, 1..10000) or a **fixed amount**
(integer cents), scoped to the whole **order**, to **categories**, to specific
**items**, or to a **combo**, fired either **automatically** when its conditions
hold or by the buyer typing a **coupon code**. Money is integer cents
throughout; a percentage is basis points, so "12,5%" needs no decimal column
anywhere.

A fixed amount scoped to **items** or **categories** comes off **each covered
unit** — "R$ 10 off nos destaques" makes every highlighted item R$ 10 cheaper,
which is the price the menu badge shows. On the **order** it comes off once, and
on a **combo** once per application.

The evaluator is a pure function of `{ lines, rules, couponCode, now }`:

```ts
import { evaluateDiscounts } from "@12-apps/discounts";

const outcome = evaluateDiscounts({ lines, rules, couponCode, now: new Date() });
// outcome.subtotalCents, .discountTotalCents, .totalCents
// outcome.applied[]   — what removed money, frozen for the order snapshot
// outcome.lines[]     — per-line cents removed; Σ equals discountTotalCents
// outcome.rejections[] — only for what the buyer ASKED for, or lost a stack race
```

Three properties it holds to the cent, and the suite pins each:

- `Σ applied[].amountCents === discountTotalCents === Σ lines[].discountCents`;
- narrowest scope first, so an order-wide promo can never give away money an
  item-level promo already removed;
- a discounted order is never worth **less than one cent**. That is a payment
  constraint, not a pricing one — providers reject a zero-amount charge, so an
  order discounted to nothing could never be settled at all. The floor is
  applied *during* allocation, never as a post-hoc trim, which is what keeps
  the sum identity above true.

`previewItemDiscount` answers the other question — what a catalog card should
strike through *before* there is a cart — from the same rules, so a card and a
cart cannot quote different numbers.

## Combos

A **combo** is a discount scoped to a group the merchant defines: a list of
**slots**, each naming products and/or categories and how many units it needs.
The evaluator matches those slots against the cart's **units**, repeatedly, and
prices each match.

```ts
// "1 pipoca grande + 2 refrigerantes por R$ 25,00"
{
  scope: "COMBO",
  type: "BUNDLE_PRICE",
  bundlePriceCents: 2_500,
  comboRequirements: [
    { menuItemIds: ["popcorn-lg"], categoryIds: [], quantity: 1 },
    { menuItemIds: [], categoryIds: ["drinks"], quantity: 2 },
  ],
}

// "3 hambúrgueres pelo preço de 2" — one slot of three, the cheapest one free
{
  scope: "COMBO",
  type: "FREE_UNITS",
  freeUnits: 1,
  comboRequirements: [{ menuItemIds: ["burger"], categoryIds: [], quantity: 3 }],
}
```

Four rewards, and the type picks which column is read:

| type | column | the group's discount |
|---|---|---|
| `BUNDLE_PRICE` | `bundlePriceCents` | its value above the bundle price |
| `FREE_UNITS` | `freeUnits` | its N cheapest units |
| `PERCENTAGE` | `percentOffBp` | that rate off it |
| `FIXED_AMOUNT` | `amountOffCents` | that many cents off it |

The last two are the ordinary columns, doing the ordinary thing against a group
instead of against a line. The first two only mean something against a matched
group, so they are legal at `COMBO` scope and nowhere else — the write path
refuses the combination and a host's CHECK constraint should too.

Every reward is **per application**. A cart of seven burgers takes "3 for the
price of 2" twice and pays full price for the seventh; `maxComboApplications`
caps that when a merchant wants it capped.

Four decisions worth knowing before you wire it up:

- **Combos run first.** The pass order is `COMBO → ITEM → CATEGORY → ORDER`.
- **What a combo consumed is opaque to `ITEM` and `CATEGORY`.** A combo price is
  a number the merchant set deliberately; a component-targeted promotion
  stacking on top of it is a double discount. So a line of five burgers with
  three inside a combo offers exactly two burgers, at full price, to an
  item-level promotion. **`ORDER` is not blocked** and applies to the combo
  price, because an order-wide promise is about the basket, not the components.
- **One pool.** Every combo draws from the same units, so two combos can never
  both be paid for the same burger. The richer one claims them first.
- **A combo is not badged.** Its price does not exist until the other components
  are in the cart, so `previewItemDiscount` skips it. `comboOffersForItem` is
  what a card can honestly show instead — that the item takes part in a combo,
  as a label rather than a price.

A combo the cart cannot assemble is rejected `COMBO_NOT_MATCHED`, which is the
one rejection reason this package refuses to coarsen: a buyer one soda short
can finish the combo, and telling them so is the difference between a dead end
and a sale.

### What a combo is NOT, here

It is a **pricing rule**, not a catalog entity. There is no `Combo` product with
its own menu card, its own single cart line and its own order snapshot — that is
a host table with foreign keys into the host's own catalog, which is exactly why
this package declares no `db` capability. What travels is the rule; the sellable
bundle, if a host wants one, stays the host's.

## The admin surface

`createApiDiscounts({ store, copy, logger })` returns five `WireRoute` descriptors —
list, read, create, re-state, archive — each **declaring the permission it
needs** (`discounts:read` / `discounts:write`), so a host's coverage gates can
read the policy off the assembled table instead of scanning route files.

```ts
import { createApiDiscounts } from "@12-apps/discounts/server";
import { PT_BR_DISCOUNTS_SERVER_COPY } from "@12-apps/discounts/server/pt-BR";

const { routes } = createApiDiscounts({
  store,
  copy: PT_BR_DISCOUNTS_SERVER_COPY,
  logger: createFeatureLogger("discounts"),
});
```

Or, through the contract:

```ts
import { discountsManifest } from "@12-apps/discounts/manifest";
import { discountsServerManifest } from "@12-apps/discounts/manifest/server";

host.adoptServer({
  manifest: discountsManifest,
  server: discountsServerManifest,
  bindings: {
    http: { mountPath: "/api/admin/:tenantSlug", config: { store, copy, logger } },
  },
});
```

Delete is a **soft archive**, and that is a product decision: the orders that
already redeemed a discount keep their snapshot, and its redemption counter
stays readable for reporting.

### Nothing it does is silent

`logger` is **required config, with no default**, for the reason `copy` is: the
default would be a no-op, and a no-op is the exact silence it exists to end.
Every route is wrapped, and there are three outcomes:

| outcome | level | what the line names |
|---|---|---|
| a write that succeeded | `info` | the verb, the discount id, the tenant |
| a refusal this package decided (400 / 404 / 422) | `warn` | the route, the status, and for a 422 the **field** a form paints red |
| anything thrown — and it is re-thrown unchanged | `error` | the route, the tenant, the cause's message |

Every line is a **string**. A host's logger is a Winston child in practice,
whose formatter runs `util.inspect(…, { depth: 5 })` over an extra argument —
which is how a provider error's retained response body, buyer name and CPF
included, reaches a third party. The cause is folded into the sentence instead.
A line names the tenant, the route, the discount id and the field; never the
body, never a coupon code, never a name an operator typed.

The `error` case **re-throws**. A uniqueness clash, a foreign target and a dead
connection are the store's to raise in the host's own error vocabulary; a
surface that folded one into a tidy response would turn a broken database into a
refusal nobody investigates.

A host adopting through `@12-apps/wiring/consumer` already has the logger the
binder built from this package's declared namespace — pass
`assembled.loggers["@12-apps/discounts"]`. A host on no wiring passes any
`createFeatureLogger`-shaped child of its own.

The evaluator is deliberately **not** wired to it. `evaluateCart` is a pure
function called once per cart render; a logger there would file a line per
keystroke on the storefront and would need a logger threaded through a browser
bundle. A rejected coupon is already a `DiscountRejection` in the result, which
is the host's to report if it wants to.

## Bulk actions — `POST /discounts/bulk` and `bulkSlot` (FUT-4420)

"Ativar todos", "Desativar todos" and "Estender validade…" on a selection, with a report per row and
Desfazer. The package owns the route and the state; **the host draws the report**.

**Server.** `createApiDiscounts` mounts one more route, `POST /discounts/bulk`, behind `discounts:write`
(the single-row edit's permission). The body is `{ operation: "setActive" | "extendWindow" | "undo", ... }`
(`bulkDiscountsBody`), at most 500 ids, and the answer has one row per discount with a status:

| status | meaning | retryable |
|---|---|---|
| `ok` | the row changed; carries `before` and `after` | no |
| `unchanged` | it already held the value; never undone | no |
| `skipped` | the rule does not apply (no end date, a date not after the current end, ...) | no |
| `failed` | the store threw, or the row kept moving under the batch | yes |

Extending counts whole days on the store's clock (`storeTimeZone`): `days` from the current end day, or from
today when the discount already ended (it is then re-activated and the row says so, `code: "revived"`);
`endsOn` sets the new last day. Every write is conditional on the window **and the active flag** read
(`DiscountUpdateCondition.active`, new): a store that applies the write only where the row still holds
them detects a concurrent change instead of overwriting it. `undo` takes the `ok` rows with their
`before`/`after`; a row whose state is no longer `after` is left as it is (`changedSince`). `validateOnly`
reports without writing. The sentences are `DiscountsServerCopy.bulk` (optional, filled from the
package's pt-BR / en-US packs). The same route is the discounts' one bulk MCP tool, `bulkDiscounts`, which is **all-or-nothing**
(`allOrNothing` defaults to true in the tool's schema, `bulkDiscountsToolBody`; the screen's body leaves it off): every row is
planned first, and if any would be skipped or fail the answer is a 422 with every problem by row path (`ids.N`) in English, and
nothing is written. The store port has no transaction, so a row that moves between the plan and its write is still reported per
row. The host's MCP adapter must pass the tool's PARSED body (with the default) to the route. An ended discount that was paused
by hand stays paused when extended (`extendedPaused`); only an ended, active one "voltou a valer". The conditional write guards the
window and the active flag only; other columns are re-stated from the read, as the single-row PATCH does.

**Screen.** `createWebDiscounts({ bulkSlot })` takes a component rendered around the grid, inside the
screen's `CardActionsProvider`, and handed `DiscountsBulkSlotProps`: `state` (`idle | running | failed |
done`), `undoable`, `retryable`, `canRetry` (false when a `+N dias` request's outcome is unknown: it must not be sent twice), `undo()`, `retry()`, `dismiss()`, the `copy` and the grid as `children`.
Without a slot the three entries are not offered. Copy is `DiscountsWebCopy.bulk` (optional, filled in).

**Opening the create dialog from the host.** `<discounts.Screen createRequested onCreateRequestHandled={drop} />`
asks the screen for its "Novo desconto" dialog, the same one the header button opens. Once the list has loaded
it opens and `onCreateRequestHandled` fires exactly once, so the host can drop whatever carried the request (a URL
param). Re-renders while `createRequested` stays true neither reopen it nor call the handler again; without the
props nothing changes.

## Whole days, in the store's zone — `storeTimeZone`

> **Upgrading to this version: every host syncs the partial and runs migration
> `20261106140000_discount_window_in_zone` — including a host that never passes
> `storeTimeZone`.** Every write now carries `DiscountScalars.windowInZone`
> (`false` without a zone), so a store that spreads the scalars writes the
> `window_in_zone` column whether or not whole days are on; without the column
> every create and update fails. The migration is additive (default `false`)
> and safe to deploy before the code: `pnpm --filter @12-apps/discounts
> prisma:sync`, then the host's own `migrate deploy`. Map the column back into
> `DiscountRecord.windowInZone` in the same release (see below).

Início and Término are calendar DAYS, and an operator means them whole on the
store's clock (FUT-4482): Início 10/11 applies from 00:00 on the 10th, Término
20/11 until the last instant of the 20th. Only the host knows a store's zone,
so it passes it per tenant:

```ts
createApiDiscounts({
  store, copy, logger,
  storeTimeZone: async (clientId) => {
    const client = await db.client.findUnique({ where: { id: clientId }, select: { timezone: true } });
    // A tenant with no row, or no zone, is a wiring bug: say so, never answer null.
    if (!client?.timezone) throw new Error(`no time zone for tenant ${clientId}`);
    return client.timezone;
  },
});
```

With it, a write stores `startsAt` = the first instant of Início and `endsAt`
(still exclusive, so the engine is unchanged) = the first instant of the day
AFTER Término, both in that zone; Início = Término is a one-day promotion, and
only a Término before Início is refused (`copy.endsBeforeStartDay`, required
once the zone is passed). Every record answered carries `startsOn` / `endsOn`,
the days it runs on there, and the admin form and grid read those back.

**Under an unknown zone the dates are locked and everything else saves**
(review round 8, ADR 0186). A read answers EVERY row with `datesLocked: true`
and logs a warning: a `windowInZone: false` (legacy) row still carries its UTC
days in `startsOn` / `endsOn`, and a row written in the zone has none to show,
so it carries `daysUnknown: true` in their place, never guessed days — unless it
has no bounds at all, which reads as `startsOn` / `endsOn` null ("sem prazo"):
an open window needs no clock (review round 9). The form then shows the
calendar and both boxes locked — the legacy row's days in read-only boxes, in
the input's ordinary ink, and in-range days in the secondary ink; empty,
disabled boxes on a `daysUnknown` one — and one amber notice above them saying
the dates cannot change and that saving keeps them. The list says one amber
notice too, whenever any row is locked. No date rule of the form's runs on
locked boxes, so they can never block a save. Its Salvar sends
`keepWindow: true` with no dates, and the PATCH writes every other field — a
pause, a rename, a new value — over the STORED `startsAt` / `endsAt` /
`windowInZone`, without asking the zone anything. `keepWindow` sent beside a
date is refused (422 on `keepWindow`, `copy.keepWindowWithDates`): keep and
change are two answers, and dropping either in silence would lose an edit.

**A save that does not change the dates never moves them** (review round 6),
whatever the zone. Every PATCH reads the row first and compares the days it
sends with the days a read of THAT row showed — a `windowInZone: false` row's
legacy UTC days (`legacyWindowDays`), a `true` row's days in the store's zone —
and, where they are equal, writes the stored `startsAt` / `endsAt` /
`windowInZone` unchanged, under the same condition as every other
read-then-write below. So a client that sends a legacy row's days back as it
read them saves while the zone is unknown, and a legacy row saved unchanged
under a known zone stays legacy, on its exact bounds, rather than turning zoned
and growing a day; converting it is the migration's job. **Changed** days are
whole days in a known zone; with the zone unknown they are refused, on ANY row
and on a create, with a 422 on the date field and `copy.datesNeedKnownZone`
(required once the zone is passed): a day cannot be placed without the zone —
a whole-day Término is inclusive, and a legacy UTC midnight would drop it. Only
the day the server cannot place is refused, never the edit. On an edit the
screen never offers one: the dates are locked. A create has no row to read the
lock off, so the list's PAGE says it too (`datesLocked: true` on the envelope,
an empty list included): the Novo desconto form then shows the same amber
notice, the calendar and both boxes locked and empty, and a line under them
saying the promotion runs from now with no end (`window.datesLockedCreate`);
Salvar sends no dates, and the create is stored once, open-ended, answered 200
with `datesLocked`. A create that sends dates anyway still gets that
date-field 422.

**A form opened before the zone turned unknown** saves too (review round 9,
N4). With `wholeDays`, an edit whose Início and Término are the ones it opened
with sends `keepWindow` instead of the days, so the save needs no clock and
cannot be refused for dates nobody changed; under a known zone the server
wrote the stored window for equal days anyway. Only CHANGED dates get the
date-field 422 then, and putting them back saves.

A row the store answers without `windowInZone` reads as legacy, and so is
locked with its UTC days under an unknown zone. A null or blank answer for a tenant fails every route —
the function must answer a zone for every tenant it is asked about.

A copy resolver may answer a reader's locale with a pack that lacks
`endsBeforeStartDay`; that refusal then says the default rendering's sentence
(the one asserted at the mount), never `endsBeforeStarts`, which would be false
once equal days are legal.

Without it, nothing changes: UTC midnights, an exclusive Término, equal days
refused, no day fields, and `windowInZone: false` on every write.

**Each row says which clock its window is on: `windowInZone`.** The partial's
`window_in_zone` column (migration `20261106140000_discount_window_in_zone`,
additive, default `false`) is set `true` by every write made with
`storeTimeZone` — `DiscountScalars.windowInZone`, which a store that spreads the
scalars persists without a line of its own — and the store maps it back into
`DiscountRecord.windowInZone`. A read places a `true` row's days in the store's
zone and a `false` row's on UTC, exactly as the old form showed them, with or
without a zone. So a row written before the zone, or by the previous release
while two serve side by side, keeps showing the days it was given. A store that
answers no `windowInZone` while the zone is on is warned about, and its rows
read as legacy.

**Turn it on across two releases.** Release N ships the package bump, the
column and the record mapping, without `storeTimeZone`: it writes `false`, as
every release before it meant. Release N+1 passes `storeTimeZone` (and
`wholeDays: true`). During N+1's rollout the release still serving is N, whose
writes say `false` for the UTC windows they store — so no row ever holds a UTC
window under a `true` flag.

**Then migrate the legacy rows, once N has drained.** Their days already read
right; the migration makes the window the engine prices on match them — Início
whole from its 00:00 in the zone, Término now inclusive. Run it after the last
N instance stopped serving, never at N+1's boot: an N instance still serving
would keep writing `false` rows behind it (a rerun picks those up too, so a
loop run early only has to be run again).

```ts
import { LegacyWindowNotMidnightError, legacyUtcWindowToZoned } from "@12-apps/discounts/server";

// The host's own: its Prisma client, the tenant, its zone, and any logger with `warn`.
declare const db: PrismaClient;
declare const clientId: string;
declare const zone: string; // the same answer storeTimeZone gives for clientId
declare const logger: { warn(message: string): void };

const legacy = await db.discount.findMany({
  // `archivedAt: undefined` NAMES the key, which switches off the host's
  // soft-delete default (archived rows are filtered out unless the key is
  // named) — so archived rules are converted too, and read right if restored.
  where: { clientId, windowInZone: false, archivedAt: undefined },
  select: { id: true, startsAt: true, endsAt: true, windowInZone: true },
});
for (const rule of legacy) {
  let migrated;
  try {
    migrated = legacyUtcWindowToZoned(rule, zone);
  } catch (error) {
    // A bound that is not a UTC midnight — a seeded demo row (`Date.now() ± n
    // days`), a script's write — is not a window the old form stored. Skip it,
    // say so, and convert the rest; any other error (an unknown zone) aborts.
    if (!(error instanceof LegacyWindowNotMidnightError)) throw error;
    logger.warn(`discount ${rule.id} left as legacy: ${error.field} ${error.bound} is not a UTC midnight`);
    continue;
  }
  if (migrated === null) continue; // already whole days
  // The same condition in the write: a row another run converted meanwhile is left alone.
  await db.discount.updateMany({ where: { id: rule.id, windowInZone: false }, data: migrated });
}
```

**A rerun is safe in every zone**, after a partial failure, alongside a second
run, and at UTC+0, where a migrated window is still two UTC midnights: only a
`false` row is converted, and the update that converts it sets the flag. A
write that never touches the window — a redemption bumping `usage_count` and
`updated_at` — changes nothing about it, so a rule redeemed after the release
is still migrated. A `false` row whose bound is not a UTC midnight throws a
`LegacyWindowNotMidnightError` (the old form never stored one), which the loop
skips and logs; it keeps reading on its UTC days, as it always did. An unknown
zone throws a plain `Error`, which aborts.

**Rolling back from N+1 to N keeps every edit.** N runs with the zone off,
and a row N+1 flagged holds a window in the store's zone that N cannot place:
N reads it as it reads every row without a zone — the stored instants, which
still price right (the engine compares instants), shown on their UTC dates, a
few hours off the store's. A PATCH of such a row under N is never refused:

- **The dates the zone-off form showed came back unchanged** (each stored
  bound's UTC date): the stored `startsAt` / `endsAt` and `windowInZone: true`
  are written. A pause, a rename or a new value leaves the row flagged and its
  window as N+1 wrote it.
- **The dates changed:** they are stored as legacy UTC midnights with
  `windowInZone: false`, exactly as a create under N stores them, and the id is
  logged (`warn`, "stored as legacy … rerun the migration").

New rules and legacy rules save as N always saved them; a legacy row whose
days came back unchanged keeps its stored bounds byte for byte. That costs one
`store.get` per PATCH, which every PATCH makes, zone on or off.

**Then, after every rollback, rerun the migration loop** once N+1 serves again
and N has drained. The loop only ever converts `false` rows, so "run once" means
once per batch of legacy rows, not once ever: the rows N wrote during the
rollback — new rules, and flagged rules re-saved with new dates — are `false`
rows the earlier run never saw, and the rerun converts them like any other.

**The write is conditional.** Deciding from the row and then writing it is a
read-then-write: between the two, another instance can re-date or re-flag the
row, and copying the stale window over would undo that. So every PATCH that
read the row passes `DiscountStore.update` a fourth argument,
`{ window: { startsAt, endsAt, windowInZone } }` — the window and flag as read —
and the store writes only where the row still holds all three, answering
`{ applied }`. Not the flag alone: a write that copies the stored bounds would
revert a date change made under the same flag. On `applied: false` the route
reads again and decides afresh (three reads, then a conflict that names the
rule, answered 409 with `copy.windowChanged` so the operator re-opens it). In
Prisma, the conditional row write comes FIRST in the transaction, and the
targets are rewritten only once it matched, so a row the condition missed keeps
its targets as well as its window:

```ts
return db.$transaction(async (tx) => {
  const { count } = await tx.discount.updateMany({
    where: { id, clientId, ...(condition ? condition.window : {}) },
    data: scalars,
  });
  if (count !== 1) {
    if (condition) return { applied: false }; // nothing written: the targets are untouched
    throw notFound(id);
  }
  await rewriteTargets(tx, id, targets); // the join tables, only once the row matched
  return { applied: true };
});
```

A store that ignores the condition and answers nothing keeps working, and the
route warns on each such write that the race is open. A store that maps no
`windowInZone` while the zone is off is warned about too: it cannot tell a
zoned rule from a legacy one.

The web surface must be told the same thing: pass `wholeDays: true` to
`createWebDiscounts` on the host whose server passes `storeTimeZone`. With it the
form accepts Início = Término as a one-day promotion; without it the form
refuses equal days itself, as the server does, and a second tap on Início in
the calendar does nothing.

**Every copy key this feature added is optional**, on the web pack
(`window.daysUnknown*`, `window.datesLocked*`, `window.openTimeZone`, `form.calendar.*`,
`form.endsBeforeStartDay`) and on the server pack (`keepWindowWithDates`,
`windowChanged`). A host pack written before them still mounts —
`missingWebCopy` does not report them — and each missing sentence is said from
the package's own pack for the host's language (pt-BR for any `pt` tag,
`pt_BR` read as `pt-BR`; en-US otherwise). On the web the language is
`createWebDiscounts`' `locale`, or for a bare `DiscountsSurface` its `locale`
prop, then the formatters' `locale`, then the pack's `form.calendar.locale`;
on the server it is the request's locale. With none, the pack's own words
decide: it is taken for the package's pack it shares more sentences with,
en-US on a tie — so a pack written wholly by hand in Portuguese, sharing no
sentence with ours and naming no language, is filled in English. A missing
`form.calendar.locale` is the host's own tag, so an `es-ES` host's months are
Spanish while its missing sentences are English. Only `endsBeforeStartDay` and `datesNeedKnownZone` on the server
are asserted at the mount, and only once `storeTimeZone` is passed.

## Letting a host table opt in — `DiscountableCollection`

A discount points at rows this package will never see: a store's categories, its
products, and — the day a host wants it — its suppliers or its shelves. Every
question about them ("which exist", "are they this tenant's", "what is this one
filed under") is answerable only by the host, so the host DECLARES the table:

```ts
const categories: DiscountableCollection = {
  targetType: "CATEGORY",
  slug: "categories",
  label: "Categorias",          // host vocabulary, host language
  nests: true,
  ops: {
    list: (clientId) => …,      // the picker's rows
    ownsAll: (clientId, ids) => …,   // the cross-tenant guard
    parents: (clientId) => …,   // child → parent, for the ancestry walk
  },
};

createApiDiscounts({ store, copy, logger, collections: [categories, products] });
```

Three pieces of hand-written host code collapse into it:

| host code | becomes |
|---|---|
| a per-table cross-tenant `count` before every write | `ops.ownsAll`, run once per write for every dimension |
| the tenant's category tree loaded, and an ancestor walk with a cycle guard | `ops.parents` + the package's own `buildTargetPath` |
| an admin page side-loading two catalogs at `?pageSize=500` to feed a picker | `GET /discounts/targets`, one round trip |

Two things it fixes as a side effect. The ownership check now covers the ids
inside a **combo's slots** — a combo scope drops the top-level target pair and
carries its targets in the slots, so a host checking only the pair let a crafted
combo name another store's products. And the ancestry walk stops being a second
implementation: the host builds the cart lines this package prices, so both
sides now read the same `buildTargetPath`.

The check runs OUTSIDE the store's transaction, and that is enough for the leak
that matters: a catalog row's tenant never changes, so an id owned by this
tenant now cannot belong to another one by the time the write lands. The only
race left is a target deleted in between, whose outcome is a discount pointing
at a row that no longer exists — which the evaluator already tolerates.

`collections` is **optional**, and the omission is a real configuration: a host
that sells one undifferentiated thing has no dimension to register. What it
costs is stated rather than defaulted around — with nothing registered,
`GET /discounts/targets` answers `[]` and the cross-tenant check stays the
store's job.

### Why this is not a wiring capability yet

`@12-apps/wiring`'s contract folder holds http, web, mcp, db, env, jobs, email,
notifications and permissions — there is no registration or extension concept,
so promoting this would mint a new capability on two instances that are less
alike than they look: `@12-apps/entity-lifecycle` registers a collection it
DRIVES, with write ops, while this registers a catalog dimension it only
QUERIES. Abstracting one contract over both risks fitting neither. It ships
here, shaped deliberately like its sibling so the family resemblance is visible,
and a third consumer is what would earn it a place in the contract.

`DISCOUNT_TARGET_TYPES` is closed at two today. That is a boundary, not a
principle: a third dimension is expressible the moment targets are stored **by
value** (`(target_type, target_id)`) instead of as a join table per member, and
the registration is shaped so that widening the array plus registering one more
collection is the whole change.

## The schema travels too

The package ships a **composed Prisma partial** and its migrations
(`prisma/discounts.prisma`, `wiring.db`). A host syncs the partial into its
schema folder and discovers the migration structurally:

```bash
pnpm --filter @12-apps/discounts prisma:sync         # copy the partial
pnpm --filter @12-apps/discounts prisma:sync:check   # drift gate, for CI
# then the host's own migrate deploy: 20261106140000_discount_window_in_zone is
# required by every host from this version on, storeTimeZone or not
```

Three tables — `discounts`, `discount_combo_slots`, `discount_targets` — and
what makes them shippable at all is that **nothing in them names a host table**:

| the origin had | the partial has | why |
|---|---|---|
| `client Client @relation(...)` | a scalar `client_id` | this package cannot know a host's tenant model's name |
| `discount_categories` + `discount_items`, one FK each | one `discount_targets`, keyed `(target_type, target_id)` | a partial naming `product_categories` only compiles inside a host that has that table |
| the scope's targets and a combo slot's, separately | one table, told apart by a nullable `slot_id` | they are the same fact; two tables need every reverse read, ownership check and cascade written twice |

Which collections are discountable is answered at RUNTIME by a
`DiscountableCollection` registration, not by the schema. That is the whole
move, and it is `@12-apps/entity-lifecycle`'s, applied here.

**The redemption snapshot stays with the host.** `order_discounts` is a child of
the host's own order, with a cascade, and its purpose is to freeze what a buyer
received on an order the host owns. Shipping the rule and leaving the receipt is
the clean cut.

**What the by-value target costs**, stated plainly: the schema no longer
guarantees that deleting a category cannot leave a rule pointing at a ghost.
Three things carry that instead — the evaluator already tolerates an unmatched
target (it covers nothing), `DiscountableOps.ownsAll` refuses a foreign or
missing id on every write, and a host that wants the constraint back may add it
in its own migration.

### The migration adopts an existing table

Every statement is idempotent, because the first host to adopt this package
already HAS a `discounts` table from its own, earlier migration — and a package
migration sorts AFTER the host's by name, so a bare `CREATE TABLE` would fail
`migrate deploy` on every database that already has one. A fresh host gets
everything; an existing host gets only what it is missing (the three combo
columns, the two new tables, and the widened `type`/`scope`/value CHECKs);
replaying the whole folder is a no-op.

It deliberately does NOT move a host's existing target rows into
`discount_targets`. Only that host knows what its catalog tables are called, so
backfilling and dropping the old join tables is one migration in the host,
written once, sorting after this one.

`src/prisma/__tests__/migration.test.ts` applies the SQL to real Postgres
(PGlite) in all three situations — 17 cases, including the partial uniques, both
cascades, and the CHECK widening a schema diff cannot see.

## The admin screens travel too — `@12-apps/discounts/react`

```ts
// ONCE, at module scope. The members are component TYPES.
export const discounts = createWebDiscounts({
  apiBase: `/api/admin/${slug}`,
  copy: PT_BR_DISCOUNTS_WEB_COPY,   // required, no defaults
  locale: "pt-BR",
  currency: "BRL",
  currencyField: MyCurrencyField,   // currency entry is a host decision
  onError: reportToSentry,          // required — see below
  breadcrumb: [{ label: "Início", href: "/admin" }, { label: "Descontos" }],
});

// <discounts.Screen /> is the whole promotions admin.
```

What that one call replaces: a server-driven grid with eight columns, five
filter pills and a CSV/JSON export; a create/edit form whose value input and
target block both follow the toggles above them; the target pickers and the
combo builder; two card layouts; four confirmation popups; and every wire call
between them.

### Authoring a combo

The four discount types and the four scopes are not independent, and the form
is where that stops being a table in a README. It asks ONE question — what KIND
of promotion is this — and derives the pair (`src/react/form-kind.ts`):

| the operator picks | type | scope | and is then asked |
|---|---|---|---|
| Porcentagem | `PERCENTAGE` | ORDER / CATEGORY / ITEM | the rate, and what it covers |
| Valor fixo | `FIXED_AMOUNT` | ORDER / CATEGORY / ITEM | the amount, and what it covers |
| Combo | `PERCENTAGE`, `FIXED_AMOUNT` or `BUNDLE_PRICE` | `COMBO` | the groups, and which of the three rewards |
| Itens grátis | `FREE_UNITS` | `COMBO` | the products, how many, how many free |

So the offers a merchant describes map one to one onto what they fill in:

| the offer | kind | what the operator fills in |
|---|---|---|
| "leve 3, pague 2" | Itens grátis | 3 hambúrgueres, 1 free |
| "2 refrigerantes, 2 hambúrgueres e 2 batatas com 20% de desconto" | Combo | three groups of 2, and the rate |
| the same six items at R$ 5,00 off | Combo | three groups of 2, and the amount |
| "5 marmitas por R$ 120" | Combo | one group of 5 (a category mixes flavours), and the closed price |

Two consequences of asking the kind instead of the pair:

- **`COMBO` is not a scope anybody picks.** A combo covers the groups it is
  made of, so the scope toggle offers the three that are genuinely a choice.
  Offering the fourth is what let an operator build "preço de combo,
  abrangência: pedido" and have the write path refuse it.
- **A closed price is a combo's third reward, "Preço fechado" (FUT-4417).**
  `BUNDLE_PRICE` reprices the matched group whatever its items cost — which is
  what "5 marmitas por R$ 120" asks for, so the form offers it beside the rate
  and the amount, says so under the price, and previews it. It is a REWARD,
  not a kind: a rule saved as `BUNDLE_PRICE` before FUT-4417 opens as a combo
  with "Preço fechado" chosen, and the kind toggle is always the same four.
- **"Como fica no carrinho"** previews one combo under the chosen reward: what
  its items sum to (each group filled with its cheapest product, then its
  dearest) and what the buyer pays and saves, with the engine's own
  arithmetic (`src/react/combo-preview.ts`, one application, before the
  cart-level clamps). It needs the host's ITEM targets to carry
  `priceRangeCents` (the product's own price and its variations') and
  `categoryId` (only for products a buyer can add: listed, not paused); a
  host that sends neither simply gets no preview. In a form at least
  `PREVIEW_ASIDE_MIN_PX` wide (931 px: the narrowest form whose left column
  still holds the four-part kind toggle) it sits in its own column beside
  the form; narrower, it sits under the reward's field.
- **The create and edit forms open in `UsableModal`** (`size="wide"`): a
  stacked modal on a computer, which at 1280 gives the form the room for
  that column, and a bottom sheet on a phone. Every opening mounts a fresh
  form.

Picking Combo swaps the single target picker for the **group builder**: each
group is a quantity plus the rows that can fill it, and a group may name
categories AND products at once, because a real menu mixes them — "any drink,
or specifically the large fries" is one group. Every registered
`DiscountableCollection` gets a picker inside every group, so a host that
registers a third dimension gets it here with no change to this package.

"Itens grátis" gets a builder of its own instead (`free-units-builder.tsx`):
one group, PRODUCTS only, and the two numbers side by side — "o cliente leva 3,
1 sai de graça". It is the same stored shape as a one-group combo, which is
what lets the two kinds share a validator, a write path and a row; nobody
describing "leve 3, pague 2" is building a combo, so nobody is asked to.

Three consequences worth stating, because each is a bug this shape prevents:

- **The reward input is MOUNTED, not hidden.** The four value columns are
  mutually exclusive at the database, so a leftover number from a branch the
  operator flipped away from is a 500 on a form they filled in correctly.
- **`freeUnits` is bounded by the groups.** "Take 3, three free" is a giveaway,
  so the form compares it against what one application takes out of the cart
  and names the ceiling when it refuses.
- **Position is the array index.** The list an operator builds is the list a
  card reads back; two groups of the same size are otherwise indistinguishable
  once stored, which is why `toTargetRows` stamps the index as `position`.

`maxComboApplications` appears at `COMBO` scope and nowhere else — it is the
only scope where "how many times may one cart claim this" means anything — and
blank means as often as it fits.

**Build it once, at module scope.** The members are component TYPES, so
rebuilding per render gives React new types every time and remounts the whole
tree below — a form then cannot be typed into, and nothing says why.
`useWebDiscounts` is the memoised form for a genuinely dynamic mount path.

### `onError` is required, and it is the browser twin of the server's logger

These screens already tell the OPERATOR what went wrong. That is not the same as
anybody knowing. A refused write, a catalog that would not load, a page read
that failed — each reaches a person only if a host routes it somewhere, and a
no-op default would make *nothing is broken* and *nothing is watching* look
identical. `context` is a stable dotted token (`discounts.list`,
`discounts.create`, `discounts.targets`) so a reporter can group on it.

### One vocabulary, in English, on the wire

`DISCOUNT_WINDOW_STATES` are `RUNNING` / `SCHEDULED` / `ENDED`, and the words on
the pill come from the copy pack. They are read in three places that must agree
— the filter pill, the query the backend receives, and the badge on a row — and
the moment one of those is a word in a language, the set stops being a set. The
origin filtered on `Vigente`, so its wire protocol *was* its language.

`discountWindowState()` lives in the engine rather than in this surface for the
same reason: the badge and the backend filter must answer "has it ended" the
same way, and two implementations is how a grid shows a rule as running on a row
the filter excludes.

### What a host still supplies, and why each one

| config | why it cannot be defaulted |
|---|---|
| `copy` | a default in one language reads as finished to the next host until a user sees it |
| `locale` + `currency` | "12,5" is not a translation of "12.5" — it decides PARSING as much as rendering |
| `currencyField` | masking, which side the symbol sits on, whether cents are typed — no neutral answer exists |
| `onError` | above |
| `breadcrumb` | the host owns its own information hierarchy |

### Storybook

`pnpm --filter @12-apps/discounts dev` (port 6009). Every ported component has
stories, including the states nobody can produce on demand in a real
environment: a refused write, a backend that will not answer, a catalog that
failed while the grid loaded fine. The stories substitute a **transport**, not a
stubbed client, so they exercise the real path building and envelope unwrapping
and only the bytes are pretend.

## What the host still owns

**Persistence itself.** The package owns the schema; the host owns the client,
the tenant scoping, the transactions and the uniqueness conflicts, and answers
the `DiscountStore` port. `toTargetRows` / `fromTargetRows` do the fold between
the id arrays this package speaks and the by-value rows the schema stores, so a
store stays persistence and nothing else — that mapping is exactly where a
dropped `slotId` produces a combo whose slots have silently merged.

**Every sentence a human reads.** `DiscountRejectionCopy` (buyer-facing) and
`DiscountsServerCopy` (operator-facing) are required config with **no
defaults** — `createApiDiscounts` throws at construction naming every missing
key. pt-BR packs ship as named exports a host passes by hand, so choosing a
language is a line in the host's diff rather than a silence.

**Who is calling, and whether the plan allows it.** The actor arrives already
resolved (`{ clientId }`); authentication, tenant resolution, RBAC tiers and
plan gates stay where they belong.

**Who is buying for the first time.** A rule saved with `firstOrderOnly`
(FUT-2825) applies only when the host sets `buyerIsFirstTime: true` on it —
this package never reads an order, so "has this buyer bought here before" is
the host's answer, the way `buyerUsageCount` already is. Unknown (`null` or
omitted: an anonymous cart, a cached menu) is NOT first-time, on purpose: a
discount the cart shows and checkout then takes back is worse than one that
appears once the buyer is known. So a first-purchase rule is never badged or
teased on a catalog card, and two concurrent first orders by one buyer can both
pass, as with `perBuyerLimit`. Combos keep their own rules and never carry it.

**Who a discount is for.** A rule created with `forBuyerId` (a coupon a
merchant made for one customer, in the host's own buyer id) applies only when
the host sets `buyerId` on it to that same id; anyone else, an unknown buyer
included, is refused with `OTHER_BUYER` — screened before every other reason,
so a stranger never learns whether someone else's coupon has expired or what
minimum it asks. The buyer is fixed at creation: `createDiscountBody` takes it,
`updateDiscountBody` refuses it, and the scalars of a write that names none
carry no `forBuyerId` key, so a store spreading them into an update keeps the
stored buyer. Such a rule is never badged or teased on a catalog card.

**The words on a pill.** The validity filter a promotions grid usually wants —
running / scheduled / ended — compares two nullable columns against "now",
which no `filterableField` expresses, and its values are words a host chose. So
a host extends the advertised list query and reads its own key back out in its
store. See `DiscountListInput`.
