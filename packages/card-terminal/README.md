# @12-apps/card-terminal

A paired card terminal at a point of sale, as a package of its own: the capture
ledger, the LAN link between a station and its terminal, the station's link
server, and the charge screens.

Only `./react` needs another `@12-apps` package (`@12-apps/ui`, which draws its
screens), and no payments package depends on it. A point of sale depends on
payments and on this package; payments knows nothing of either, so a storefront
that loads payments pulls none of the terminal flow (FUT-4996).

| subpath | what | runs in |
|---|---|---|
| `./server` | the capture ledger, its stores (memory, Prisma), the readers, the refund sweep's job blueprint, and the caller-driven acts, excess and typed claims | any server |
| `./link` | the LAN protocol: messages, strict reading, HMAC-SHA256 signing | Node and React Native |
| `./station` | the station's link server, its sealed link cache, the offline capture book | Node |
| `./react` | the headless charge flow and its screens (every word a prop) | browser and React Native |

Every peer is optional, because only `./react` needs any:

| host of `./react` | installs |
|---|---|
| web | `react`, `react-dom` and `@12-apps/ui` 6.224.0 or later, which brings its own renderer |
| React Native | `react`, `react-native` and `@12-apps/ui` 6.224.0 or later, with the native peers `@12-apps/ui` names |

The screens are one set of files for both. They take their colours, type and
shape from the host's theme, through `@12-apps/ui`. In a browser Enter confirms a
form; on a device only its button does, and the keyboard's own submit key runs
nothing.

## Caller-driven: the package decides, the caller writes

Every act moves only the capture (payment state) and answers with a result that
says what the caller must write in its OWN records: its sale, the sale's legs,
its till, its audit. Nothing here reads or writes those. The ledger takes the
caller's transaction handle, so the caller opens one transaction, calls the
package with it, then writes its own rows on the same handle.

The ledger's ports are the capture table (`TerminalCaptureStore`) and two
read-only directories that say whether a terminal, a sale or a payment row is
the tenant's.

### The refund sweep

`flag-unbound-captures` flags, every ten minutes, the captures whose money
nothing will claim once the ledger's `unboundRefundAfterMs` has passed:

- `UNBOUND_TIMEOUT`: no sale took the capture. A late bind clears it.
- `SALE_NOT_PAID`: a sale took it (ORDER_CREATED, so the terminal was
  acknowledged and never reports it again) and then was abandoned, neither
  paid nor cancelled. Implement `SaleDirectory.staleUnpaidSales(sales, cutoff)`
  to answer, of the sales asked, those written at or before `cutoff` and not
  paid. Name only what you know is unpaid: every sale you answer has its held
  captures flagged, and a bind does not clear that flag. Without the method
  the sweep leaves held captures alone and the job warns once a tick
  (`HELD_SWEEP_OFF_WARNING`). Your table needs a `created_at` beside
  `captured_at`; a partial index on the ORDER_CREATED rows by
  `(captured_at, id)` keeps the read cheap.

The held read pages on, by `(captured_at, id)`, past the rows you do not name
(a paid sale's leftover capture, a sale still inside the window), a few pages a
tick, and keeps its place between ticks, so such rows never hide a newer
abandoned capture. Its place lives in memory, on the ledger you create: create
the ledger once per process and run the job in a long-lived worker. A process
started fresh for every tick starts from the oldest rows every time and never
reaches past the first pages. Two things it does not judge: a sale paid by another tender
between your answer and the flag is still flagged, and a sale you leave open
(to be received later) past the window is flagged for good, so a receive after
it charges again.

### Refund a capture (`createCaptureActs(...).refund`)

1. Open a transaction.
2. `refund({ clientId, transactionCode, refundReason, capture?, orderId? }, tx)`.
   `RECEIVED_TWICE` fits only an unbound capture: on a capture a sale already
   holds it answers `{ ok: false, code: 'BOUND_ELSEWHERE' }` — even when the
   holder is this very sale — so word that code as "already paid on a sale",
   not "bound to another sale". Any other reason is yours.
3. `{ ok: true, flagged: true, record }`: write your audit row from `record`.
   `{ ok: true, flagged: false }`: a repeat; write nothing. `{ ok: false, code }`:
   show your words for `code`.
4. Commit.

### Pay a cash leg with the capture instead (`rebind`)

1. Open a transaction and LOCK the sale row (`SELECT … FOR UPDATE`) before
   reading your settled sale, its payment row and its legs. The lock is
   required: the engine plans from the legs you pass, so two different
   captures rebound onto one sale without it would both plan from the same
   cash leg and give back more cash than it held. A sale that is not a settled
   sale of the tenant is your refusal, not the package's.
2. `rebind({ clientId, transactionCode, orderId, paymentId, legs }, tx)`. The
   capture binds to the payment row by compare-and-set, on `tx` (required: an
   undefined handle throws, since the bind would otherwise commit alone).
3. `{ ok: true, moved: true, legs, cashBackCents, record }`: replace the sale's
   legs with `legs`, give `cashBackCents` back from the till, write your audit
   from `record`.
   `{ ok: true, moved: false }`: a repeat, or a concurrent twin moved it first;
   write nothing. `{ ok: false, code }`: `NO_CASH_LEG`, `NOT_FOUND`,
   `BOUND_ELSEWHERE`, `FLAGGED`, `CONTENDED`…
4. Commit. Throw instead and the bind rolls back with your writes.

### A capture above the total (`planExcess`, `admitExcess`, `createCaptureExcess(...).settle`)

1. `planExcess({ captures, dueCents, choice })` — pure.
2. `admitExcess(plan, { buyerHoldsCredit })` before anything is written — pure;
   you answer whether the sale has an identified buyer.
3. Open a transaction, write your sale, then `settle(plan, { clientId, orderId }, tx)`
   (`tx` required). It flags `REFUND_AND_RECHARGE`'s captures with the
   `refundReason` code you configured (e.g. a reduced total), on `tx`. It
   writes nothing else.
4. From the answer, in the same transaction: book `cashRefundCents` in your
   till (`CHANGE`), charge `rechargeCents` again (`REFUND_AND_RECHARGE`),
   write your audit from `record`. For `STORE_CREDIT`, also write the credit
   as an OUTBOX row of your own (`credit.dedupeKey`, `amountCents`, the
   buyer's sale `orderId`), so it commits with the sale or not at all; the
   `record` carries the same `dedupeKey` and `transactionCodes`. On
   `{ ok: false }`, roll back: some flags may already be on `tx`.
5. After the COMMIT, post each outbox credit to your wallet with its
   `dedupeKey` as the idempotency key, and retry until the wallet answers. The
   key is the tenant and the captures' codes, which a retry keeps (a retried
   sale gets a new id), so retries and a rolled-back attempt credit once, and
   a post that failed is never lost. If the wallet shares your database, post
   inside the transaction instead.

### A settle refused because the bill moved (`decideCaptureRefusal`)

A settle with terminal legs that you refused because the bill changed between
the charge and the settle: ask the package what the captures become, then write
it. `decideCaptureRefusal({ reason, captures, dueCents, changeLegCents?, choice?, withoutChoice? })`
is pure. `reason` is `UNDERCHARGED` (the bill grew), `OVERCHARGED` (collected
above the bill) or `WRITTEN_OFF_LINE` (a line came off since the charge);
`dueCents` is the bill now less every leg that is neither a capture nor the
change leg; `changeLegCents` is the cash handed over, if any.

| the bill… | change leg | choice | `kind` | you write |
|---|---|---|---|---|
| grew | any | any | `HOLD` (`refused`) | `ledger.hold` each of `hold` under your context key; charge `shortCents` |
| went down, nothing over | any | any | `HOLD` (`refused`) | as above |
| went down, cash covers the excess | cash ≥ excess | any | `CHANGE` (not refused) | settle with the cash leg less `changeCents` |
| went down, captures alone above it | none or too small | none (`withoutChoice: 'FLAG'`, the default) | `FLAG` (`refused`) | `ledger.flag` each of `flag` with your reduced-bill reason (once each); `ledger.hold` each of `hold`; charge `rechargeCents` |
| as above | none or too small | none, `withoutChoice: 'ASK'` | `ASK` (`refused`, `CAPTURES_EXCEED_TOTAL`) | nothing: ask the operator |
| as above | none or too small | given | `EXCESS` (not refused) | `admitExcess(plan)`, then `createCaptureExcess(...).settle` |
| — no capture at all | | | `NONE` | nothing |

Two rules decide the bill that went down:

- **Several captures above the bill.** `FLAG` takes the latest captures off
  until the rest fit, the same split as `REFUND_AND_RECHARGE`: only the ones
  that overshoot are flagged, the ones that fit are held (a capture is flagged
  or held, never both, and one that fits is never refunded). With a single
  capture above the bill, that capture is flagged.
- **A cash leg smaller than the excess.** Change never exceeds the cash handed
  over, so the change rule cannot absorb it: the cash is handed back whole and
  the captures above the bill are decided as above (`FLAG`).

The two amounts count the cash leg differently:

- `HOLD.shortCents` assumes the next settle sends the cash leg AGAIN with the
  held captures (the bill less both). If it does not resend the cash, charge
  `shortCents + changeLegCents`.
- `FLAG.rechargeCents` does not count the cash: it was handed back whole, so it
  is the bill less the held captures.

Write the flags and holds on your refusal's own transaction (or right after
it): a capture used by another settle in between is the double count.

### Several captures of one request (`recordStationEach`, `recordMany`, `flagMany`)

A sale paid with several cards need not cost statements per card.

- `legs.recordStationEach(clientId, captures, tx?)`: ONE statement records the
  captures that are new and reads all of them back. It answers
  `{ answers, statements }`, one answer per capture, in the order sent:
  `{ ok: true, capture, created }` (the row as it now stands,
  its hold and its refund flag included, so no read follows) or
  `{ ok: false, reason }`. A capture refused stops no other, and nothing is
  thrown for it: the caller's transaction goes on.
- `ledger.recordMany(clientId, captures, tx?)`: the same for any source; a
  refusal carries its `CaptureError`.
- `ledger.flagMany(clientId, codes, reason, now?, tx?)`: `flag` for several
  captures, in one update and, only when some were not flagged, one read.

The rows and the answers are those of the single acts asked in the same order.
A database error is thrown. When it is the one statement that failed, NONE of the
new captures is on record, with or without a transaction; one capture at a time
and with no transaction, those written before the error stay. Asking again is
safe. On a caller's transaction the captures are written with it: a rollback
takes the new ones back, so record them again after one.
The rows already there are read, not locked: the bind still decides.

Three cases cost more: a capture another request committed while this one
waited on it (one more read), a terminal that is not the tenant's, and a legacy
`JOURNAL` row the report completes. With terminals named, the directory is
asked once for all of them, as in a single record.

`statements` counts what was sent to the captures table, those cases included:
0 when nothing was (no capture, or only another tenant's terminals), 1 as a
rule, 2 when a capture was read again. It leaves out the directory's look-up of
the terminals, which is the host's own.

The Prisma store does it in one statement through `$queryRawUnsafe` (record)
and `updateManyAndReturn` (flag, Prisma 6.2), on PostgreSQL. A client without
them, or a store of your own without the optional `insertOrReadMany` and
`flagManyIfNotLive`, answers the same one capture at a time.

### Captures held for a sale context (`ledger.hold`, `ledger.findHeld`, `legs.heldFor`)

A capture a settle refused because the bill GREW is still good money: hold it
for the sale context it was taken for, under a key of your own (`holdKey`: an
opaque string, e.g. your bill's or tab's id), and ANY terminal settling that
context is offered it, not only the one that took it.

1. `ledger.hold({ clientId, transactionCode }, holdKey, tx?)` → `{ held }`.
   Holding it again for the same key writes nothing (`held: false`). Refused
   (`CaptureError`, nothing written): `NOT_FOUND`; `NOT_UNBOUND` (a sale holds
   it); `FLAGGED` (its flag is live: money owed back is never held);
   `BOUND_ELSEWHERE` (held for another key). Two keys racing: one wins, the
   other is refused.
2. `legs.heldFor(clientId, holdKey)` (or `ledger.findHeld`) — one read: the
   UNBOUND captures held for the key whose flag is not live, oldest first, as
   the leg wire. Offer them as already received; charge only the rest.
3. Settle with them as legs as usual, passing the SAME `holdKey` as the last
   argument of `heldForSale`, `held`, `bindingFor` and `markCreatedIn` (or
   `markSaleCreated`, or `BindTarget.holdKey` to `bind`). The bind lets go of
   the hold, and so does `markSaleCreated`; a bind that rolls back leaves it
   held.

A held capture is that context's money: any other context, or a settle that
names none, is refused it as `BOUND_ELSEWHERE` (look-up, bind and mark alike,
in the same predicated write, so a hold that lands mid-bind refuses the bind),
and `unclaimed` / `findUnclaimed` no longer list it on the terminal that took
it.

A hold does not extend the sweep's window: a held capture still UNBOUND after
`unboundRefundAfterMs` is flagged `UNBOUND_TIMEOUT` and stops being offered.

**Your table must map the hold.** Add a nullable `hold_key` TEXT column
(`holdKey` on the model) to `terminal_captures`, ideally with a partial index
on `(client_id, hold_key) WHERE state = 'UNBOUND'`, and build the Prisma store
with `{ holds: true }`:
`createPrismaTerminalCaptureStore(client, { holds: true })` or
`prismaTerminalCaptureStoreFor(root, { holds: true })`. Without the option the
store never names the column (a table migrated before it keeps working),
answers no `findHeld`, `ledger.holdsReady` is false, and `hold` / `findHeld`
throw. A store of your own keeps holds by answering `findHeld` and honouring
`holdKey` in `writeIfUnchanged` (a predicate when `seen.holdKey` is present, a
column in the patch).

### Book a typed capture as a sale of its own (`createTypedCaptureClaims`)

1. `claimable({ clientId, deviceId, capture })`. Not `FREE`: answer
   `heldAnswer(claim, yourSaleBookedForThisCode)` (`BOOKED` `created: false`,
   `BOUND`, `FLAGGED` or `REFUSED`).
2. `FREE`: first `timeoutHold(claim, confirmedFlaggedAt)`. A capture the
   refund sweep flagged `UNBOUND_TIMEOUT` ("A estornar") may already have been
   refunded on the terminal, so it is booked only once a person confirmed that
   very flag: pass the `flaggedAt` the inbox's `book` hands you (null unless a
   person answered an entry showing the flag), unchanged: it is compared byte
   for byte with the flag's `toISOString()`, so never reformat it. Not null:
   answer it (`FLAGGED_TIMEOUT`, `flaggedAt` as ISO, `ack: false`) and write
   nothing. `timeoutHold` runs before your policy, so a store whose policy
   refuses "on its own" first shows the flag and only then `NOT_ALLOWED`.
   `claim.timeoutFlaggedAt` carries the flag date (D9-R22).
3. Then, if your policy and an open session allow it — otherwise answer your
   own `NOT_ALLOWED` / `WAITING` with `ack: false`, and the capture stays
   unbound: open a transaction and write your sale and its one payment row,
   sold by `claim.deviceId`.
4. `bind(tx, claim, { orderId, paymentId })` on that transaction → `BOOKED`
   `created: true`. The bind clears a timeout flag.
5. A lost race throws the ledger's `CaptureError`: your transaction rolls the
   sale back; go to step 1, which now answers the winner. Decide at most three
   times in all; still losing, answer `typedRefusalOf(error)` (`REFUSED`
   `CONTENDED`, `ack: false`) and let the terminal report the capture again.
6. Acknowledge the terminal only AFTER your transaction commits, and only on
   an answer with `ack: true`. `bind`'s `ack: true` means nothing if your
   transaction then rolls back.

### A typed capture flagged for a refund (`entry.flaggedAt`)

On the inbox, a `FLAGGED_TIMEOUT` answer puts the entry back on the band as
`asking`, with `entry.flaggedAt` (ISO) for the line "marcado para estorno em
{data}; confirme que não foi estornado na maquininha". An arrival, a resend or
`retry` never confirms a flag. A person does, by answering while the flag is
shown: `chooseStandalone`, or `chooseSale`. The confirmation is kept on the
entry (`entry.confirmedFlaggedAt`) until the capture is accounted for, so every
`book` sends it as its third argument, a `retry` after `WAITING` or a dropped
link included. A new `FLAGGED_TIMEOUT` (a re-flag, another date) clears it,
and a person answers again.

**The sale route.** A typed capture may match a due sale before anyone knows it
is flagged, and the general bind clears a timeout flag. So when you settle a
sale with a capture a person picked (`chooseSale`), first ask
`claims.pickHold({ clientId, deviceId, capture }, entry.confirmedFlaggedAt)`.
`FLAGGED_TIMEOUT`: do not bind that capture; hand the answer to the page,
`inbox.pickRefused(code, answer)`, which puts the entry back to `asking` with
the flag, unacknowledged. A person's second pick confirms it, and `pickHold`
answers null; your bind then clears the flag.

### Bind inside the caller's claim (`captureBindSql`, `explainUnbound`)

`ledger.bind` reads, decides and writes: two to four round trips per capture.
A host that settles a sale in ONE claim statement composes the bind into it
instead: `captureBindSql` answers the same decision as `bindDecision`, stated
as the predicate of one Postgres `UPDATE … RETURNING`, to be used as a
data-modifying CTE after the payment row in the same statement:

```ts
// The caller's own insert and its sale guard; `param` numbers them in text order.
const paid = `INSERT INTO payments (id, order_id) VALUES (${param(paymentId)}, ${param(orderId)}) ON CONFLICT DO NOTHING RETURNING id, order_id`;
const bind = captureBindSql({
  clientId,
  transactionCode,
  orderId,
  paymentIdSql: '(SELECT id FROM paid)',
  saleGuardSql: `EXISTS (SELECT 1 FROM paid WHERE paid.order_id = ${param(orderId)})`,
  now,
  param,
});
// WITH paid AS (${paid}), bound AS (${bind.text}) SELECT …
```

`{ holds: true }` (and a `holdKey`, the sale context the capture may be held
for) only on a table that maps `hold_key`, as the Prisma store's does with
`{ holds: true }`; the default names no hold column.

`param` binds a value in the caller's statement and answers its placeholder;
it is called once per use, in text order, so numbered (`$3`) and positional
(`?`) placeholders both line up. `paymentIdSql` and `saleGuardSql` are spliced
as written: never build them from input. `saleGuardSql` is required: true only
when that payment row is this sale's at this tenant (the `SALE_MISMATCH` guard
of `ledger.bind`). A NULL payment (an insert that returned nothing) binds
nothing.

The capture must already be recorded (`record` / `recordFromDevice`): a CTE
does not see a sibling CTE's insert. No row returned means nothing was bound,
and the caller rolls its claim back; `explainUnbound(current, target)` on the
capture read afterwards answers `replay` (this sale's payment already holds
it: on a replay the target carries the ORIGINAL payment id, not a fresh one),
`missing`, or the bind's refusal code.

### A door charge with no till (`planDoorSettlement`)

One capture against what a sale owes, where no till can hand change back:
`EXACT` settles the due; `SHORT` settles what was captured and names the
shortfall for the caller to park; `EXCESS` settles the due and names the
excess the caller records as owed back to the card. Every kind answers the
same shape (`settleCents`, `shortCents`, `excessCents`, zero where it has
none). A capture is at least one cent; a due may be zero (all excess). Pure;
nothing is written.

### Upgrading to 1.2.0 (held captures)

Nothing built on the factories (`createTerminalCaptureLedger`,
`createTerminalLegs`, the stores) needs a change to compile or run.
`TerminalCaptureRecord.holdKey`, `CaptureVersion.holdKey`, `CapturePatch.holdKey`,
`BindTarget.holdKey` and `TerminalCaptureStore.findHeld` are optional, and so are
the new trailing `holdKey` arguments of `held`, `heldForSale`, `bindingFor`,
`markCreatedIn` and `markSaleCreated`. A hand-built double of
`TerminalCaptureLedger` needs `hold`, `findHeld` and `holdsReady`, and one of
`TerminalLegs` needs `heldFor`. Behaviour changes only for a capture someone
held, which only `hold` (new here, on a store that keeps holds) can do: such a
capture is refused to any other context and left out of `unclaimed`. To use
holds, migrate the column and pass `{ holds: true }` (above).

### Upgrading to 1.1.0

The additions are new fields and a new answer, so a host that builds these
objects by hand, or switches over them exhaustively, has to follow:

- `TypedBookAnswer` has a new member, `FLAGGED_TIMEOUT` (`flaggedAt`, `ack:
  false`): an exhaustive `switch` on `outcome` must handle it (answer it, write
  nothing, do not acknowledge).
- `TypedClaim`'s `FREE` carries `timeoutFlaggedAt`; `TypedCaptureClaims` gains
  `pickHold`. Test doubles of either need them.
- `TypedEntry` carries `unheldFrom`, `flaggedAt` and `confirmedFlaggedAt`;
  `TypedCaptureInbox` gains `unhold` and `pickRefused`. Hand-built entries and
  inbox doubles need them.
- `TypedCaptureInboxConfig.book` receives a third argument,
  `confirmedFlaggedAt`; an implementation that ignores it still compiles, but
  must pass it to `timeoutHold` for a flagged capture ever to be booked.

### A tapped sale that left without its capture (`inbox.unhold`)

On the station, `createTypedCaptureInbox` (`./react`) holds a typed capture the
cashier tapped onto a sale (`chooseSale` → `held`) until that sale settles with
it (`bound(codes)`, which acknowledges the terminal). When the sale leaves your
receivables WITHOUT it instead — paid another way, cancelled, discarded — call
`inbox.unhold(codes, reason?)`, with `reason` one of `'paid-elsewhere'`,
`'cancelled'` or `'discarded'`:

- each `held` capture goes back to `asking`, its sale cleared and its matches
  recomputed against the sales due now. `entry.unheldFrom` is
  `{ saleKey, reason }`, so the band can name the sale it left and how;
- it never acknowledges the terminal and never books, and an unheld capture is
  never booked by itself later either, even when nothing matches: only a
  person's "on its own" (`chooseStandalone`) books it;
- subscribers are notified once per capture it moves;
- a code that is not held, or whose sale already settled with it and only the
  acknowledgement is left (`waitingFor: 'link'`), is left as it is, so calling
  it again changes nothing.

A bind wins. Call `unhold` only once you know the sale left without settling
with that capture, never while your own settle of it is in flight. If a
`bound(codes)` still arrives for an unheld capture nobody answered since, it
settles it under the sale it left and acknowledges the terminal. Never use
`bound` in place of `unhold`: it acknowledges a capture no sale took.

## Moving from the payments subpaths

The deprecated `@12-apps/payments-backend/terminal` ships the same refund
sweep: both blueprints are named `flag-unbound-captures` on the `sweeps`
queue. While a host moves over, install exactly one of them. Two would only
run the same idempotent flagging twice, but there is no reason to.

## Release

Released on its own by semantic-release from the commits that touch
`packages/card-terminal` (`.releaserc.json`, `release-packages.txt`). Its first
publish is the token bootstrap described in the repository README.
