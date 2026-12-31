# Adopting @12-apps/marketplace

The engine is a library with required ports and no defaults: a host answers
every question only it can answer, and the engine supplies the mechanism.
Everything below is what a host binds, in the order it binds it.

## 1. The host ports (`MarketplacePorts`)

Every field is REQUIRED unless marked OPTIONAL. A missing required one is a type
error at mount, never a default that quietly adopts another host's policy.

| port | type | what the host answers |
|---|---|---|
| `db` | `() => Promise<MarketplaceDb>` | The Prisma client generated from a schema that includes `prisma/marketplace.prisma`. Structural: the four delegates `marketplaceIntegration`, `marketplaceMenuLink`, `marketplaceInboxEvent`, `marketplaceAcceptance`, and the catalogue's `marketplaceCataloguePublication` (optional in the type; the catalogue calls need it). |
| `transaction` | `<T>(fn: (db: MarketplaceDb) => Promise<T>) => Promise<T>` | Prisma's interactive `$transaction`: run `fn` with the transaction's client; a throw rolls back. Every bulk write and every decision (admission + claim) is one transaction. |
| `order.admit` | `(request: { clientId; orderId; decision: "ACCEPT" \| "REJECT"; admission: MarketplaceAdmission; db: MarketplaceDb }) => Promise<{ admitted: true } \| { admitted: false; code: string; message: string; details?: unknown }>` | Judge each decision BEFORE its claim commits, inside the claim's transaction (`request.db` is the transaction's client: draw the stock there, and a refusal anywhere in the call rolls the draw back). `admission` is `{ admitStockPastZero?: boolean }` as the person stated it. Refuse with your own code: the route answers 409 with it (`MARKETPLACE_STOCK_ASK` and the short lines in `details`). Never called for an ingest or `recordStoreCancellation`. |
| `order.create` | `(clientId, order: NormalizedMarketplaceOrder, lines: readonly ResolvedOrderLine[], db: MarketplaceDb) => Promise<string>` | Create the host's own order from a normalized one; return its id. `lines[i].subjectRef` is the mapped catalog id or null (never refuse the order for a null); `lines[i].variationRef` is the variation of it the SKU was mapped to, or null for the item alone. `db` is the ingest's transaction client: write the order through it, so the order and the acceptance row commit together (a lost race rolls the host's order back instead of leaving an orphan a redelivery would duplicate). |
| `order.catalogHas` | `(clientId, subjectRef) => Promise<boolean>` | Does this catalog id exist and belong to this tenant? Asked before a SKU is mapped. |
| `order.catalogHasVariation` (optional) | `(clientId, subjectRef, variationRef) => Promise<boolean>` | Is `variationRef` a variation of this tenant's catalog id `subjectRef`? Asked before a SKU is mapped to a variation, after `catalogHas`. Absent: a mapping that names a variation is refused (`CATALOG_ITEM_NOT_FOUND` at `variationId`). |
| `order.resolveLinkTarget` (optional) | `(clientId, subjectRefs: readonly string[]) => Promise<ReadonlyMap<string, { menuItemId, variationId }>>` | Where a link naming these ids with no variation really points: each id that is a variation of another item, as that pair; an id left out is stored as named. Asked once per menu-link write, in bulk; the pair is then checked as any named one. Absent: links are stored as named ([§8](#8-mapping-a-sku-to-a-variation-fut-4927)). |
| `order.onAccepted` | `(clientId, orderId) => Promise<void>` | The store accepted, or the connection auto-accepts. Start whatever accepting means here (the ticket, the board). Runs after the commit and AFTER the confirm is queued; a throw is logged and cannot un-accept or lose the confirm. Atomic work (the stock draw) belongs in `admit`. |
| `order.mayAutoAccept` | OPTIONAL. `(clientId) => Promise<boolean>` | May a NEW order of this tenant be accepted automatically? Asked once per order, before the ingest's transaction, and only when the connection auto-accepts (never for a redelivery). `false` declines the automatic acceptance: the order lands exactly as with auto-accept off (AWAITING on the clock, no confirm queued, no `onAccepted`) and a person decides it; the order is never refused for it. A throw is logged and declines too. Not bound: every auto-accept proceeds, as before. It sits on every order's ingest, so answer it from something already in hand rather than a fresh query. |
| `order.onRefused` | `(clientId, orderId, reason: "REJECTED" \| "EXPIRED" \| "CANCELLED") => Promise<void>` | Refuse/cancel the host order: the store refused on the clock, the clock lapsed, or the marketplace cancelled. After the commit and after the cancellation request is queued; a throw on a decision is logged. NOT called for `recordStoreCancellation`. A host that binds `onCancellationConfirmed` (request first) does not get `"REJECTED"` from `decide` either, nor `"CANCELLED"` for a cancellation the store asked for: `onCancellationConfirmed` replaces both. |
| `order.onCancellationConfirmed` | OPTIONAL — binding it OPTS IN to request first. `(clientId, orderId) => Promise<void>` | The marketplace CONFIRMED the store's own cancellation request (its event, or the job's answer for a marketplace that answers in the response); the row is REJECTED/CONFIRMED by then. Run the host's cancel here. Bound: the store's refusals and cancels (`decide` REJECT, `recordStoreCancellation`) only REQUEST the cancellation and keep the order as it was until this is called, once (a redelivered confirmation calls nothing), INSTEAD of `onRefused`. Not bound (a 1.0.0 host): everything as 1.0.0 — REJECTED at request time, `onRefused(…, "REJECTED")` from `decide`, and `onRefused(…, "CANCELLED")` on the confirmation. A throw is logged. |
| `order.onCancellationFailed` | OPTIONAL. `(clientId, orderId, reason: "REFUSED" \| "TIMEOUT", detail?: { status, code, message } \| null) => Promise<void>` | The store's request FAILED: REFUSED (the marketplace's refusal event, the job's 4xx, its last attempt dying, or — request first — a marketplace whose API cannot take it, at once) or TIMEOUT (the outbound sweep, past the marketplace's answer window, or the 24-hour give-up). `detail` is what the marketplace answered when it refused in its response (the 4xx status, its error code, its message), null otherwise. Called once, by the path that moved the row. Request first: the order stays as it was (AWAITING or ACCEPTED) and may be accepted again; show the adapter's app link and tell the person. A throw is logged. |
| `order.onCourier` | OPTIONAL (FUT-5665). `(clientId, orderId, event: NormalizedCourierEvent, facts: { deliveredBy; at }) => Promise<"recorded" \| "unchanged" \| { kind: "unchanged"; reason }>` | The marketplace's courier moved (assigned, on the way, at the counter, collected, returning, returned): store the facts on the order, never move it. Asked for an ACCEPTED order only; idempotent (the reconcile pass may re-run a row). Section 10. |
| `order.onPickupCodeValidated` | OPTIONAL (FUT-5665). `(clientId, orderId, validation: "VALID" \| "INVALID" \| "UNVERIFIED") => Promise<void>` | The marketplace's verdict on the code sent with `validatePickupCode`, after the hand-over committed. `INVALID` warns, moves nothing. A throw is logged. Section 10. |
| `order.summarize` | `(clientId, orderIds: readonly string[]) => Promise<Map<string, MarketplaceOrderSummary>>` | The queue's host facts in one read: `{ buyerName, totalCents, unmappedLines, createdAt }`. |
| `secrets` | `{ seal(plaintext): string; open(sealed): string }` | Seal and open the credential blob with the host's key. `open` THROWS on a blob that will not open. |
| `http` | `(req: MarketplaceHttpRequest) => Promise<MarketplaceHttpResponse>` | The only way the engine reaches a marketplace. Answer any status; throw only when no answer arrived (timeout, network). The host owns the timeout, proxy and CA. `method` is `GET`, `POST`, `PUT` or, since the catalogue (1.2), `PATCH`. |
| `audit` | `{ record(entry: { clientId; actorId: string \| null; action: "marketplace.integration.archive" \| "marketplace.integration.unarchive"; provider; reason: string \| null; at: Date }, db: MarketplaceDb): Promise<void> }` | Every archive and unarchive of a connection, INSIDE the same transaction: write the line through `db`, so an archive never lands without its line and a failing audit rolls the archive back. `actorId` is `MarketplaceActor.userId`. |
| `enqueue` | `{ enqueue(name, payload, { dedupeKey? }) => Promise<{ enqueued: boolean; reason?: string }> }` | The wiring `JobsEnqueuePort`. Never throws. The engine queues only its own on-demand jobs, among them `marketplace.outbound` (`{ clientId, orderId, action }`, dedupe key `marketplace.outbound:<action>:<orderId>`; `validatePickupCode` adds `code`, the one non-identifier a payload carries, a short-lived code no log line prints, and keys on the hand-over's instant), `marketplace.fetch-order` (`{ clientId, inboxId }`, dedupe key `marketplace.fetch-order:<inboxId>`) and `marketplace.catalogue` (`{ clientId, publicationId, action }`, dedupe key `marketplace.catalogue:<action>:<publicationId>:<asked at, ms>`); the sweeps re-queue each under a key of their own. |
| `clock` | `{ now(): Date }` | What time it is. |
| `logger` | `{ info, warn, error }` | The wiring `LoggerPort`; bind `assembled.loggers["@12-apps/marketplace"]`. |
| `publishChanged` | `(clientId) => void` | Tell the staff surfaces something moved. Fire-and-forget. |
| `publishLinksChanged` | OPTIONAL. `(clientId, links: readonly { provider; externalSku }[]) => void \| Promise<void>` | The engine wrote these SKU links by itself (FUT-9152): a publish linked its SKU, or an order brought SKUs nothing is mapped to, the first time and at each later order (its `lastSeenAt` moved). Never for a mapped SKU merely seen again, nor for a link write the host asked for. Called after the write is committed, one call per publish or order; the engine never waits for it, and a throw is logged. Absent: a screen sees them at its next read. |
| `defaultAckSlaSeconds` | `number` | The acceptance window a new connection gets (the origin host: 300). |
| `reconcileBatchSize` | `number` | Stored deliveries one reconciliation pass re-runs (origin: 50). |
| `maxInboxAttempts` | `number` | Re-runs before a stored delivery is retired (origin: 5). |
| `catalogue` | OPTIONAL. `{ items(clientId, productIds) => Promise<Map<string, CatalogueItem>>; image(url) => Promise<{ contentType; base64 } \| null> }` | Catalogue publishing (1.2, FUT-4768). `items` maps the host's products into `{ name, description, imageUrl, categoryName, priceCents }` (the store's price, smallest unit; the photo an absolute https URL that CHANGES when the photo changes, such as a content hash or upload id in it: a marketplace's uploaded copy is reused while the URL is the same), keyed by product id; a missing id is a product that no longer exists. Called at publish (to check it exists) and by the job when it sends, so what goes out is the product as it is then. `image` reads a photo's bytes for a marketplace that takes an upload (iFood); null publishes without a photo. Absent: every catalogue call answers `UNSUPPORTED`. |
| `categories` | OPTIONAL. `{ list(clientId) => Promise<readonly { id; name }[]> }` | The store's live categories, in the menu's order (FUT-7684, §27). Absent: a renamed category is found or created under its new name at the next publish. |
| `appCredentials` | OPTIONAL. `(provider, environment) => { clientId; clientSecret; webhookSecret } \| null` (sync or async) | The software's OWN app on each marketplace, for linking a store without its own credentials (FUT-5613, section 9). Absent or null: linking is unavailable there and the per-store credentials work as before. |
| `cancellationWindowMs` | OPTIONAL. `number` | For a host that requests first (binds `onCancellationConfirmed`): how long a store's cancellation request may wait (PENDING: not yet delivered, or REQUESTED: delivered and unanswered) before the outbound sweep fails it as TIMEOUT, for every adapter; a PENDING request's retries stop with it. A 1.0.0 host has no window: its requests are re-queued and given up after 24 hours, as before. Absent: each adapter's `capabilities.cancellationAnswerWindowMs` (iFood: 5 minutes, estimated); an adapter with none is given up on only after 24 hours. |

Plus `adapters: readonly MarketplaceAdapter[]` — one per marketplace the host
sells through. The list is validated at mount (ids, duplicates, reason lists).

```ts
import { createMarketplaceEngine } from "@12-apps/marketplace";
import { createIfoodAdapter } from "@12-apps/marketplace/ifood";
import { IFOOD_ADAPTER_COPY_PT_BR } from "@12-apps/marketplace/ifood/pt-BR";

export const engine = createMarketplaceEngine({
  db: async () => getPrismaClient(),
  transaction: async (fn) => (await getPrismaClient()).$transaction((tx) => fn(tx)),
  order: { admit, create, catalogHas, onAccepted, onRefused, summarize },
  audit: { record: writeAuditLine },
  secrets: { seal: encryptSecret, open: decryptSecret },
  http: marketplaceHttp,
  enqueue: jobs,
  clock: { now: () => new Date() },
  logger: assembled.loggers["@12-apps/marketplace"],
  publishChanged,
  defaultAckSlaSeconds: 300,
  reconcileBatchSize: 50,
  maxInboxAttempts: 5,
  adapters: [createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_PT_BR })],
});
```

## 2. What the host calls on the engine

| call | when |
|---|---|
| `decideMany({ clientId, decisions, validateOnly? })` / `decide({ clientId, ...decision })` | Every accept or refusal of an order on the clock, from every surface (the board, the admin route, the MCP tool). One decide path, all-or-nothing. A decision is `{ orderId, decision: "ACCEPT", admission?, preparationMinutes? }` or `{ orderId, decision: "REJECT", reasonCode?, offendingSkus? }`. `decide` answers `decided`, `stale` with `reason` (`ALREADY_DECIDED` with the `status` — answer an ACCEPTED one as done, I4 — `EXPIRED`, `NOT_FOUND`, `CONFLICT`), `invalidReason` (`INVALID_REASON`, `ITEMS_REQUIRED`, `UNKNOWN_ITEM`), or `refusedByHost` (your `admit`'s code). |
| `recordStoreCancellation({ clientId, orderId, reasonCode?, offendingSkus? })` | The store cancels a marketplace order (before or after accepting it). Stamps the request and queues it. A host that binds no `onCancellationConfirmed` cancelled first and gets 1.0.0's stamps (REJECTED at once). A host that binds it (request first) gets the REQUEST only: the status stays AWAITING or ACCEPTED (and `decided.status` says so) until the marketplace confirms; a FAILED request may be asked again. `stale` when the marketplace already cancelled it or a request is already waiting. |
| `suggestReason(provider, { itemUnavailable })` | To preselect a reason in the refusal dialog. The host judges the shortage. |
| `orderStates(clientId, orderIds)` | The order reads: `{ status, confirmedAt, confirmFailedAt, cancellation, cancellationReasonCode, cancellationFailure, appUrl }` per marketplace order, one query. `cancellation` PENDING or REQUESTED is a request still waiting: draw it as such. `cancellationFailure` is REFUSED or TIMEOUT when `cancellation` is FAILED. |
| `adapter(provider)`, `reasons(provider)`, `appLink(provider, ref)` | The marketplace's capabilities, reasons and link, without naming it. |
| `catalogueMode(provider)` | `"push"`, `"pull"` or null: whether the product page can offer this marketplace's switch at all (null: say it cannot be published to). Null also while the host binds no `catalogue` port. |
| `publish({ clientId, provider, productId, priceCents? })` | The switch turned ON, a new marketplace price, or "try again" after FAILED. `priceCents` absent keeps the stored price, `null` goes back to the store's, a positive integer sets this marketplace's (never the store's own). Answers `queued` with the row (PUBLISHING), or `refused` with `UNSUPPORTED`, `NOT_CONNECTED` (no live connection with credentials and a merchant id), `UNKNOWN_PRODUCT` or `INVALID_PRICE`. Gate it with `marketplace:manage`. |
| `withdraw({ clientId, provider, productId })` | The switch turned OFF (and the undo of an ON). `queued` (WITHDRAWING), or `unchanged` when the product was never switched on, or is WITHDRAWN at once because its connection was archived or removed since. On iFood the row turns WITHDRAWN only once iFood's own menu shows the product's item off (what is read, and its two limits: README, "Withdraw, read back"), so WITHDRAWING can last through the job's three attempts; still on sale, or not readable, after them is FAILED with `failedAction` WITHDRAW and `TIMEOUT`: the product may still be on sale there, so say so and offer `withdraw` again. An adapter of your own asks for the same with a `retry` marked `unconfirmed: true`. |
| `catalogueState({ clientId, productIds, providers? })` | The product page's read: one row per marketplace the product was ever switched on for, in one query. Draw PUBLISHED as "in the catalogue" (with your sentence for a `warningCode`, IMAGE_TOO_LARGE or IMAGE_REFUSED: it went out without its photo), PUBLISHING / WITHDRAWING as "sending…" (switch disabled), FAILED with your own sentence for its `failureCode` (REFUSED, UNAVAILABLE, TIMEOUT, NOT_CONNECTED, CREDENTIALS, PRODUCT_GONE, UNSUPPORTED, INTERNAL), the marketplace's own words from `failureReason` beside a REFUSED, and a retry (`publish` or `withdraw` again, per `failedAction`). The engine writes no sentence a person reads. No row is OFF. |
| `catalogueDocument({ clientId, provider, options: { menuName, currency } })` | PULL marketplaces only (Keeta): the menu part of the document the marketplace reads. Serve it from the route the marketplace pulls (Open Delivery's `GET /v1/merchant`), merged into the rest of that document, which is the host's (`id`, `status`, `lastUpdate`, `TTL`, `basicInfo`, `services`). The menu's name and the currency are the host's words. |
| `informStatus({ clientId, orderId, step, at, delayMs? })` | An order reached `READY`, `DISPATCHED` or `HANDED_OVER` (FUT-4653). One enqueue, no statement, never throws: call it after the move's commit, from the one place every writer of that step passes, gated on the order being a marketplace's. `at` is the move's own timestamp (it makes the job's dedupe key, so a re-dispatch after an undo is a new job); `delayMs` is the board's undo window for a dispatch. Your `enqueue` port must pass `options.delayMs` on. The job decides everything else (see the README). |
| `validatePickupCode({ clientId, orderId, code, at })` | After the host's own hand-over of a marketplace-courier bag committed, with the code the store checked locally (FUT-5665). One enqueue, never throws. Section 10. |
| `courierTracking({ clientId, orderId })` | From a job, at most once per 30 s per order (iFood's rate): where the marketplace's courier is (`pickupEtaAt`, the "arrives at" time). Calls the marketplace at once; never on a tap or a screen load. Section 10. |
| `shipping(clientId, provider, module)` | From a job, never a tap: the marketplace's Shipping calls bound to the store's own connection (FUT-6430), or why there are none. `module` is the adapter's (`IFOOD_SHIPPING` from `./ifood`). Section 18.1. |
| `ingest(...)`, `deliver(...)` | A producer that hands over an order directly; the webhook does `deliver` for you. |

A host never writes `provider === "IFOOD"`. A capability is asked of
`engine.adapter(provider).capabilities`.

## 3. The wiring capabilities

Adopt through `@12-apps/wiring/consumer`:

```ts
host.adoptServer({
  manifest: marketplaceManifest,          // @12-apps/marketplace/manifest
  server: marketplaceServerManifest,      // @12-apps/marketplace/manifest/server
  bindings: {
    http: { mountPath: "/api", config: { engine, copy: MARKETPLACE_SERVER_COPY_PT_BR, tenantBySlug, logger } },
    jobs: { deps: { engine } },
  },
});
```

| capability | what it is |
|---|---|
| `http` | `POST /webhooks/marketplace/:tenantSlug/:provider` (`kind: "webhook"`, needs the raw `request`), and per entity one read and one bulk write under `/admin/:tenantSlug/marketplace`: `GET`/`PUT` (connections), `GET`/`PUT /menu-links`, `GET`/`POST /acceptances` (decisions), `GET`/`PUT /pauses` (a store's closures set by hand, §7.1). `@12-apps/marketplace/hono`'s `marketplaceRouter({ ...config, resolveActor })` mounts them in one line. |
| `jobs` | `marketplace.expire-acceptances` (every minute, lease 5 min), `marketplace.reconcile-inbox` (every 5 min, lease 5 min), `marketplace.outbound` (3 attempts, exponential backoff 30 s), `marketplace.fetch-order` (on demand, 3 attempts, exponential backoff 5 s: the order body an event only announced; a host that holds it through its `enqueue` port holds every fetch), `marketplace.catalogue` (on demand, 3 attempts, exponential backoff 10 s: one publish or withdraw; the last attempt ends FAILED with a `failureCode`, or leaves a publish that only waited for another's category PUBLISHING for the sweep), `marketplace.outbound-sweep` (every 5 min, lease 5 min: re-queues every call still owed after 10 min, gives a PENDING request up as FAILED after 24 h, re-queues a catalogue row still PUBLISHING or WITHDRAWING after 10 min, and FAILS one as TIMEOUT after 24 h), `marketplace.events-poll` (every 30 s, lease 2 min, 1 attempt: reads the events of every store linked through the app from each marketplace whose adapter states `eventsPolling`, iFood's `events:polling`, delivers each like the webhook and acknowledges every id it read; a host that does not want polling leaves it out of the jobs it installs). Every backoff here gives way to a longer wait the marketplace names (§22). Bind `{ engine }`. |
| `mcp` | Eight tools, the bulk-upsert protocol: `listMarketplaceIntegrations` / `upsertMarketplaceIntegrations` (operations `upsert`, `archive`, `unarchive`), `listMarketplaceMenuLinks` / `upsertMarketplaceMenuLinks`, `listMarketplaceAcceptances` / `decideMarketplaceOrders`, `listMarketplacePauses` / `upsertMarketplacePauses` (§7.1). Every write takes a list, is all-or-nothing in one transaction, supports `validateOnly`, answers every problem with its path; reads take `ids`. Descriptions are English. |
| `permissions` | `marketplace:manage` (connect, map) and `marketplace:decide` (read and answer the queue). The host decides which roles hold them; each route declares its own. |
| `db` | `prisma/marketplace.prisma` + `prisma/migrations` (composed). |
| `observability` | namespace `marketplace`. |

The route copy (`MarketplaceServerCopy`) and each adapter's copy
(`IfoodAdapterCopy`, `NinetyNineFoodAdapterCopy`, `RappiAdapterCopy`) are
required config; pt-BR and en-US packs ship beside each. The 99Food adapter
needs nothing else: its API host and its portal are built in. Bind its optional
`logger` (`{ warn }`) to hear of a payment channel it does not know, whose order
reads as not paid unless 99Food delivers it (FUT-7707). A host that registered the adapter only when their
URLs were set must keep another gate: 99Food's order calls are proven only
by its homologation (README, "99Food"; what a host changes: section 23). A 99Food
connection's `externalMerchantId` is the `app_shop_id` the host gave the store,
and its `webhookSecret` the app secret 99Food signs with (FUT-7706). The Rappi
adapter requires its `apiBaseUrl` and `tokenUrl` per environment (on Rappi's
country domains), its `portalUrl` and its `amountUnit` (how Rappi states money
for the host's country); see the README's Rappi section for what is still
ESTIMATED.

## 4. What the origin host changes when it adopts this package

1. **Bind the new ports:** `transaction` (`prisma.$transaction`), `order.admit` (move the
   stock ask and the draw of an accept here, from the Quadro's own path, so the board, the
   admin route and the MCP share it), `audit`, `http` (`marketplaceHttp`), `enqueue`,
   `clock`, `logger`. Move any atomic work out of `onAccepted`.
2. **`normalizeIfoodEvent(payload, options)`** now takes `{ missingStreetNumber }` (the pack's
   `IFOOD_ADAPTER_COPY_PT_BR.missingStreetNumber` is "s/n"); the host's tests that call it with
   one argument change. Better: call `engine.normalize("IFOOD", payload)`.
3. **The webhook's refusals are JSON:** `401 {error:"unauthorized"}`, `404
   {error:"unknown_provider"}`, `400 {error:"invalid_json"}`; an unreadable payload answers
   `{received:true, ignored:"unrecognized_payload"}` (was "unrecognized payload").
4. **`GET …/menu-links?unmapped=`** is true only for `"true"` (the host's `z.coerce.boolean`
   read `"false"` as true).
5. **The tools and routes are bulk:** `saveMarketplaceIntegration`, `deleteMarketplaceIntegration`,
   `setMarketplaceMenuLink` and `decideMarketplaceOrder` (and `POST …/acceptances/:orderId`)
   become `upsertMarketplaceIntegrations` (delete is now `operation: "archive"`),
   `upsertMarketplaceMenuLinks` and `decideMarketplaceOrders` (`POST …/acceptances` with a
   `decisions` list). Update the admin SPA's calls, the MCP tool groups and the policy table.
6. **The guards move to permissions:** connections and SKU links take `marketplace:manage`
   (was `requireTenantAdminBySlug` / `products:*`), the queue and the decision
   `marketplace:decide` (was `orders:read:all` / `requireTenantAdminBySlug`). Grant BOTH to the
   roles that hold store administration today (OWNER, ADMIN) to keep today's access, and
   `marketplace:decide` to whoever reads the queue today.
7. **`decide` returns a union** (`decided`, `stale` with a reason, `invalidReason`,
   `refusedByHost`), not `AcceptanceOutcome | null`; `recordStoreCancellation` replaces calling
   `onRefused` after the PATCH cancel.
8. **The provider is a string** checked by `engine.knows(provider)`;
   `MARKETPLACE_PROVIDERS`/`isMarketplaceProvider` are gone.
9. **Drop the origin host's unmerged `20261111190000_marketplace_outbound`** migration: this
   package's `20261111200000_marketplace_engine` adds the same columns (and more), and
   deployed in the other order the plain `ADD COLUMN` of 190000 would fail.
10. **Stop syncing the predecessor's own migration copies over this package's**: keep the
    host's applied `20260814140000`/`20261105120000` files as they are.
11. **Orders accepted before adoption are stamped confirmed, never re-sent.** The migration's
    first run over the predecessor's table sets `confirmed_at = acknowledged_at` on every row
    already `ACCEPTED`, because nothing confirmed through an API before this engine; the outbound
    sweep then owes none of them. Fresh databases and replays stamp nothing.
12. **`order.create` and `audit.record` receive a transaction client** (last argument): write
    the host's order and the audit line through it, so they commit with the engine's own rows.
    Everything `create` writes goes through that client, the buyer record and the order
    number included, never the host's global client inside the callback: on PGlite, which
    runs one transaction at a time, a write on the global client hangs the ingest, and on
    Postgres a rolled-back ingest would leave an orphan order and a burnt order number.
13. **Request first, cancel on confirm (1.1, FUT-4758) — opt in by binding
    `order.onCancellationConfirmed`.** Without it, 1.0.0's behaviour holds, with two
    differences, both harmless to a host whose cancel is idempotent: a marketplace that
    confirms in its response now also moves the row to REJECTED and calls
    `onRefused(…, "CANCELLED")` (1.0.0 called nothing there), and the event path keeps an
    accepted order's `acknowledged_at` instead of overwriting it with the cancel time. With it, the
    store's refusals and cancels (`decide` REJECT and `recordStoreCancellation`) only request
    the cancellation; the order keeps its status until the marketplace confirms, and the
    acceptance clock leaves an order with a waiting request alone (the request's window ends
    it first). To opt in:
    - bind `order.onCancellationConfirmed` (run the ordinary cancel there);
    - call `recordStoreCancellation` from every cancel entry point, without cancelling;
    - draw `orderStates(…).cancellation` PENDING/REQUESTED as "waiting for the marketplace";
    - keep the store's own reason (its loss record, who asked) for that cancel: the engine
      carries only the marketplace's code;
    - bind `order.onCancellationFailed` (REFUSED or TIMEOUT: the order stays, show the app link);
    - expect the answer window: a request still waiting past it (delivered or not) ends TIMEOUT;
    - run migration `20261112120000_marketplace_cancellation_failure` (one nullable column,
      its CHECK and an index), through the host's plugin-migration sync like the first.

14. **Catalogue publishing (1.2, FUT-4768) — opt in by binding `catalogue`.** Nothing
    changes for a host that does not. To offer the product page's marketplace switches:
    - run migration `20261113120000_marketplace_catalogue` (one new table, additive) and
      re-sync the partial (`prisma:sync-marketplace`), so `db` has the
      `marketplaceCataloguePublication` and `marketplaceCatalogueCategory` delegates;
    - bind `catalogue.items` (the product → item mapping) and `catalogue.image`;
    - let the `http` port send `PATCH`;
    - run the `marketplace.catalogue` job (it arrives with the jobs capability);
    - gate `publish`/`withdraw` with `marketplace:manage`, and show a marketplace whose
      `catalogueMode` is null as not publishable (Rappi and 99Food, today);
    - for a pull marketplace (Keeta), serve `catalogueDocument` inside Open Delivery's
      `GET /v1/merchant` (the route it pulls) and register that route with it at onboarding.

## 5. The database

The partial names no host table: `client_id`, `order_id` and `menu_item_id`
are by-value scalars. A host that wants referential integrity adds, in its own
migration:

- `marketplace_*.client_id → <tenants>(id) ON DELETE CASCADE`
- `marketplace_acceptances.order_id → <orders>(id) ON DELETE CASCADE`
- `marketplace_menu_links.menu_item_id → <catalog>(id) ON DELETE SET NULL`

`20261113120000_marketplace_catalogue` (1.2) adds `marketplace_catalogue_publications`:
one row per (store, marketplace, product), its five states, its failed action and its
prices CHECKed, `product_id` by value; and `marketplace_catalogue_categories`, a push
marketplace's category id per (store, marketplace, category name), created once. A host that wants it adds
`marketplace_catalogue_publications.product_id → <catalog>(id) ON DELETE CASCADE`.

`20261221120000_marketplace_catalogue_category_host_id` (FUT-7680) keys
`marketplace_catalogue_categories` by the host's category id (`host_category_id`,
which the host's `catalogue.items` states as `CatalogueItem.hostCategoryId`), not by
name: keyed by name, a category deleted and re-created under the same name inherited
the dead one's marketplace id, and the marketplace refused every item sent to it. A
host that states the id adds
`marketplace_catalogue_categories.host_category_id → <category>(id) ON DELETE CASCADE`,
so the mapping dies with the category, and may delete its rows with a NULL
`host_category_id` (keyed by name before it) so they are found again. An item in no
category (`hostCategoryId: null`) stays keyed by name through a PARTIAL unique index
(`marketplace_catalogue_categories_unkeyed_name_key`, `WHERE host_category_id IS NULL`),
SQL-only like the other partial indexes. A host that states no id keeps the name key,
once it has applied this migration and regenerated its Prisma client: the engine writes
`hostCategoryId` on every row, and a client without the column refuses it ("Unknown
argument `hostCategoryId`").

The migrations are replay-safe. `20261112120000_marketplace_cancellation_failure`
(1.1) adds `marketplace_acceptances.cancellation_failure_reason` (REFUSED or
TIMEOUT, CHECKed), and a PARTIAL index the expiry of waiting requests reads
(`marketplace_acceptances_cancellation_waiting_idx`, `WHERE cancellation_status IN
('PENDING','REQUESTED')`). Prisma cannot express a partial index, so it is SQL-only and
the partial declares none: a host that diffs its schema against its database ignores it,
as it already does for the first migration's partial indexes.

The migration `20261111200000_marketplace_engine` is replay-safe. On a host
that already has the predecessor's tables it adds the outbound columns
(including `cancellation_offending_skus`, `cancellation_requested_at`,
`preparation_minutes`), the order's `line_skus`, `delivered_by` and the
connection's `archived_at`, keeps the host's foreign keys, and replaces the
closed provider lists (`*_provider_valid`) with a shape check, so a new
adapter is never a migration.

`20261126120000_marketplace_status_updates` (1.8, FUT-4653) adds
`marketplace_integrations.follow_status` (NOT NULL DEFAULT true: every existing
connection follows the marketplace's status once the hook is bound) and
`marketplace_status_updates`, one row per (order, step) with its step, source and
state CHECKed and a partial index the outbound sweep reads. Additive; `order_id`
is by value. Compose it with the schema in the same change as the engine bump: the
engine selects `follow_status`. To follow the marketplace's status a host binds
`order.onLifecycle`; to tell it, `order.statusHolds` and calls `informStatus`.
Both are optional: a host that binds neither behaves as before.
`MarketplaceDb.marketplaceStatusUpdate` is optional in the type, so a host that has
not composed the model still compiles, and the two paths then do nothing.
`DeliveryOutcome` gains `{ kind: "moved", orderId, lifecycle }`, and
`OutboundAction` gains `"status"` (the payload an optional `step`): a host that
switches over either exhaustively adds the case; allow `"status"` in any
action allow-list in front of the outbound job.

`20261127090000_marketplace_app_link` (FUT-5613) adds
`marketplace_integrations.auth_mode` (NOT NULL DEFAULT 'CREDENTIALS', CHECKed
CREDENTIALS | LINKED: every existing connection stays the store's own app) and
`marketplace_link_attempts`, one linking in progress per (store, marketplace)
with its sealed verifier, environment CHECKed and provider shape-checked.
Additive. Compose it with the schema in the same change as the engine bump:
the engine selects `auth_mode`. `MarketplaceDb.marketplaceLinkAttempt` is
optional in the type; without it linking reports itself unavailable.

## 6. What stays the host's

The stock draw at the acceptance, the settlement effects, the board's UI and
the order screen around the marketplace block (§24), the cancel route itself, the HTTP client's timeout and CA,
the jobs runtime and its leases, which roles hold the two permissions, and
every sentence a person reads that is not in a copy pack.

## 7. Pausing a store

The store pause (FUT-4851) closes the store on every connected marketplace
while the host's kitchen is paused. Everything the host owns about it:

**When to call.** The host decides when its kitchen is paused and runs the
debounce (a store setting beside the cap, 3 minutes by default: pause at once
when the cap is passed, reopen only after the queue stayed under it that long).
The engine never debounces.

| call | who calls it, and when |
|---|---|
| `pauseStore({ clientId, until, reason, timeZone })` | The kitchen enters its pause, and again on every renewal while it stays paused (each time its estimated reopening time moves, later OR earlier: an earlier end is honoured too, so the store is never closed longer than the kitchen's pause; a renewal every few minutes is fine). `until` is the kitchen's ESTIMATED reopening time and must be in the future (else `{ kind: "invalid", code: "UNTIL_NOT_FUTURE" }`). `reason` is the host's own words (its copy, in the store's language), sent where the marketplace shows one. `timeZone` is the store's IANA zone (one the runtime does not know answers `{ kind: "invalid", code: "TIME_ZONE_INVALID" }`). Answers per live connection: `queued`, `unchanged` (a pause with exactly this end already stands or is on its way), `unsupported` (the adapter has no `availability`), `not-connected` (no credentials or no merchant id). |
| `resumeStore({ clientId })` | The moment the kitchen's pause is over (after the host's debounce). Deletes only what the engine created; answers `queued`, `open` (nothing of ours stood there: nobody is called) or `unchanged`. |
| `availabilityState(clientId)` | The screen: per live connection `{ provider, supported, kind, connected, state, wanted, until, sentUntil, failureCode, failureDetail, pausedAt, resumedAt, updatedAt }`. `state` is `OPEN`, `PAUSING`, `PAUSED`, `RESUMING` or `FAILED`; draw `supported: false` as "this marketplace cannot be paused from here". `failureCode` is a code for the host's copy; `failureDetail` is the marketplace's own words, never copy. |

If the host stops renewing (it died, or never called `resumeStore`), the
availability sweep resumes the store on its own once `until` has passed: the
store is never closed on a marketplace longer than the kitchen's own pause.

**The jobs.** Bind the two new blueprints with the rest of `MARKETPLACE_JOBS`
(`{ engine }`): `marketplace.availability` (on demand, three attempts, short
backoff) and `marketplace.availability-sweep` (every five minutes, on the
single-flight `sweeps` queue). A host that adopts the wiring manifest gets
them with the others. A host that declines `jobs` gets no pause at all: every
ask stays `PAUSING`, so it must not call `pauseStore`.

**The outbound gate.** No path that answers a request calls a marketplace:
`pauseStore` and `resumeStore` record the ask and queue the job, and the job
calls the adapter through the host's `http` port, as `confirm` does. A host
that gates outbound calls (an environment where nothing may reach a real
marketplace) gates the `http` port, and every pause call goes through it.

**The switches.** Rappi and 99Food can only switch a whole store on or off,
with no id and no end, so the engine cannot tell its own closure from one the
owner ALSO made by hand on the marketplace during the kitchen's pause (that
one would be reopened with it). Their adapters offer the capability only with
`pauseByStoreSwitch: true`; leave it off to keep them `unsupported`.

**The database.** Migration `20261113230000_marketplace_store_pause` adds
`marketplace_store_pauses` (one row per store and marketplace, CHECKed
vocabularies, no foreign key; add `client_id → <tenants>(id) ON DELETE CASCADE`
if you want one). The `MarketplaceDb.marketplaceStorePause` delegate is
OPTIONAL in the type, so a 1.x host compiles before it migrates; `pauseStore`
and `resumeStore` throw naming the migration until it does, and
`availabilityState` reads every marketplace OPEN.

### 7.1 The store card: the store on the marketplace, and pauses set by hand (FUT-7393)

An adapter that declares `merchant` (`MarketplaceMerchantAdapter`, iFood's Merchant
API v1) lets a person see the store as the marketplace sees it and close it there by
hand. `engine.storePauses({ clientId, provider })` reads the details, the status and
every closure in parallel; a closure the automatic pause above holds comes back
`automatic: true` and is read-only. `engine.upsertStorePauses` is the one write: rows
that `create` (`description`, `start?`, `end`) or `remove` (`id`), every row checked
before anything is sent (`END_IN_PAST`, `END_NOT_AFTER_START`, `AUTOMATIC_PAUSE`,
`REPEATED_ID`), `validateOnly` supported. A marketplace without the capability is
`NOT_SUPPORTED`; a store not connected, `NOT_CONNECTED`.

What iFood does that the host must show (measured on its test merchant, 2026-12-18):
- the create answers 201 with iFood's OWN id and the times it stored; the list shows
  the new closure only about a minute later, so a screen keeps the created one from
  the answer;
- a removal within about a minute of the create is refused (`409
  RecentlyCreatedInterruption`): the engine answers `tooRecent`, the routes 409
  `PAUSE_TOO_RECENT`, and the closure stays;
- times come back as UTC with no zone; the engine returns instants, and the host
  formats them in the store's time zone;
- an app without the Merchant module gets 403: the routes answer 502
  `MARKETPLACE_FORBIDDEN`.

## 8. Mapping a SKU to a variation (FUT-4927)

A marketplace SKU usually names one flavour or size of an item. A link can now
carry that variation beside the catalog id: `variationId` on
`upsertMenuLinks` / `setMenuLink` rows, on `PUT …/menu-links` and its MCP
tool, and on every link view. Absent or null maps the item alone, exactly as
before; a write always sets both halves, so re-mapping to the item clears a
variation and an unmap clears both. A variation on an unmap is refused.

**The port.** Bind `order.catalogHasVariation(clientId, subjectRef,
variationRef)` to answer whether the variation is one of that item's and the
tenant's. Without it every mapping that names a variation is refused, and
mapping to the item works as it did.

**Where a link really points (FUT-6258).** In a catalog where a variation is
itself a catalog id, a write can name the variation's own id with no
variation, and the link then names neither the item nor the variation the SKU
means. Bind the optional `order.resolveLinkTarget(clientId, subjectRefs)` to
answer, for each id that is a variation of another item, `{ menuItemId,
variationId }`; ids left out are stored as named. The engine asks once per
write, in bulk, before every link write it makes (`upsertMenuLinks`,
`setMenuLink`, the publish auto-link), then checks the pair with `catalogHas`
and `catalogHasVariation` as it checks any named pair. Not bound: every link is
stored exactly as named.

**The line.** `ResolvedOrderLine.variationRef` is the mapped variation, or
null. Write it on the order line with `subjectRef`; a host that ignores it
keeps selling the item alone.

**The database.** Migration `20261126230000_marketplace_menu_link_variation`
adds the nullable `marketplace_menu_links.variation_id`: additive, no foreign
key, every existing link stays the item alone. The engine selects the column,
so a Prisma client generated before the migration throws on the unknown
`variationId`: on the bump, sync the partial, run `prisma generate` and apply
the migration together.

## 9. Linking a store through the software's own app

The flow and its routes are in the README ("Linking a store through the
software's own app"). What the host binds and decides:

- **`appCredentials`** (OPTIONAL port): `(provider, environment) =>
  { clientId, clientSecret, webhookSecret } | null`, sync or async, read at
  each use (a rotation reaches every linked store at once). Answer it from the
  host's secret store; never from a store's row. Null or unbound: the screen
  shows the per-store form, as before.
- **The app's webhook**: register `…/webhooks/marketplace/IFOOD` (under the
  host's mount) as the app's one webhook address on iFood's developer portal,
  iFood signs it with the app's client secret, so `webhookSecret` may be left
  null; pass it only to verify with another key.
- **The screen** is the host's: `GET …/link` says whether to offer it and
  restores a code in progress after a reload; `start`, `finish` and, when the
  grant covers several iFood stores, `merchants` and `merchant`. Each refusal
  answers a `code` (`UNAVAILABLE`, `NO_LINK_IN_PROGRESS`, `LINK_EXPIRED`,
  `CODE_REFUSED`, `MARKETPLACE_REFUSED`, `NOT_LINKED`, `UNKNOWN_MERCHANT`,
  `MERCHANT_TAKEN`; 503 `MARKETPLACE_UNREACHABLE`) and the pack's sentence
  (`copy.link`, optional in the type, carried by both shipped packs).
- **Disconnect** is the existing archive (`PUT …/marketplace`, operation
  `archive`): the row is kept; linking again unarchives it with its audit line.
- **A view** gains `authMode`; a host that switches on it treats an absent
  value as `CREDENTIALS`.

### 9.1 iFood links through the CENTRALIZED app (FUT-5798)

iFood offers its webhook only to centralized apps, so the iFood adapter now
declares `appLinking` beside `linking`, and `appLinking` wins at every entry
point: every new link is centralized. `linking` (`IFOOD_LINKING`) stays
declared so a store linked through the code flow keeps refreshing its own
token until it links again. Nothing
is typed or pasted: the store authorizes the software's app on the Portal do
Parceiro, the app's own `client_credentials` token lists every store that
authorized it, and the store picks its own. Additive for a host:

- **Routes.** `POST …/link/start` opens an attempt (30 minutes, renewed by
  each read) and asks iFood nothing; its `pending` has `mode: "app"`, an empty
  `userCode`, the portal as `verificationUrl`, and `seenAt` / `checkedAt`.
  `POST …/link/check` asks the list now (`merchants`, each with `taken` and
  `address`; `pending.seenAt` is when a store to pick first appeared).
  `GET …/link/merchants` is the same list. `PUT …/link/merchant` writes the
  LINKED connection (refused `UNKNOWN_MERCHANT`, `MERCHANT_TAKEN`).
  `POST …/link/cancel` is Cancelar. `POST …/link/finish` answers 409
  `UNAVAILABLE` for a centralized adapter.
- **No ownership proof beyond the portal.** iFood exposes no CNPJ in the list
  or the detail; the authorization is the proof. Only a store another
  account's live connection holds is refused (the claim guard).
- **The job.** `marketplace.link-check` ticks each minute and queues one
  half-minute pass while a store waits (`enqueue` with `delayMs`), so a
  waiting attempt is asked every 30 seconds without a sub-minute scheduler.
  `GET …/link` also asks once when its last check is 30 s old (on every
  driver: at most one list call per 30 s per attempt), which is what a host
  with no worker relies on. Every read of a live attempt renews it.
- **The hint.** Bind the optional port `publishLinkSeen(clientId, provider)`
  to tell that store's open screen to read again; payload-free. The screen
  should not poll.
- **Outbound.** A centralized link's blob holds no token (`{ app: true }`):
  its calls use the app's client-credentials token, from the same cache key
  as every other call of that app. A LINKED row from the distributed flow
  keeps its refresh-token path.
- **Migration** `20261203180000_marketplace_app_link_check` adds
  `marketplace_link_attempts.seen_at`, `.checked_at` and an index on
  `expires_at`: additive.

### 9.2 One token store for every process (FUT-9608)

iFood writes the stores that authorized the app INTO the app's token at the
moment it is bought, and the token lasts about six hours. Two processes with a
token each therefore disagree about which stores the app may act for.

- **`tokenStore`** (OPTIONAL port, `MarketplaceTokenStore`): `read`, `write`
  (with a lifetime), `remove` and `claim`, over a store every process reads
  (Redis, a table). Bind it on any host that runs more than one process, a
  worker beside a web server included. Absent, each process keeps its tokens in
  its own memory, as before.
- **What is stored** is sealed by the engine with the `secrets` port. A token
  stays for its own life and one day more: an expired one opens nothing, and an
  adapter may need to know there was one (99Food). Keys name the marketplace,
  the environment and the app's client id, never a secret.
- **A purchase is one at a time** across processes, for iFood, 99Food and every
  linked store (Rappi and Open Delivery share the token, not the turn):
  `claim` must be atomic. A process that died holding it is waited for 5 seconds.
- **An outage must THROW, and soon**: the engine sets no time limit of its own,
  so a client that can hang needs one. The engine then goes on with the tokens
  each process last saw, and logs one line when it starts and one when it ends.
  A store that answers `null` in an outage makes the engine buy a token per call.
- **What a store does not take** (an outage, a full Redis that still reads) is
  kept by the process and written at the key's next read, unless another process
  changed the key later.
- **The link check** asks the list with a token at most 10 seconds old and
  leaves it in the store, so every process's next call speaks for a store that
  has just authorized.
- **A 403 for a store** buys one new token and repeats the call, once: the store
  may have authorized after the token was bought. Still refused, the store is
  remembered until that token expires, so its next calls buy nothing.
  ESTIMATED: that iFood answers 403, not 401, for a store its token does not
  carry (a 401 renews the token anyway).
- **For an adapter's author**: `ctx.tokens` is read with `await`; it is no
  longer a `Map` in the type.

## 10. The marketplace's own courier and the pickup code (FUT-5665)

When the marketplace's fleet carries a bag (`deliveredBy: "MARKETPLACE"`;
iFood's `delivery.deliveredBy = IFOOD`), the engine reports where its courier
is, carries the code the courier states at the counter, checks that code with
the marketplace after the hand-over, and reads the courier's tracking. All of
it is additive: every new port and field is optional, nothing below needs an
engine migration, and a host that binds none of the new hooks keeps its 1.x
behaviour, with one exception: a host that binds `onLifecycle` now receives
`lifecycle: "COLLECTED"` (iFood `CLT`, Keeta `ORDER_COLLECTED`, for a bag the
marketplace carries; before, IGNORED as `no order body`). A switch with a
default answers `unchanged`; an exhaustive switch must add the case, as for
`status` in FUT-4653.

**What the host binds.**

- `order.onCourier(clientId, orderId, event, facts)`: a courier event of an
  ACCEPTED order (an event before its order is deferred and re-run by the
  reconcile pass; another status is IGNORED). `event` is
  `NormalizedCourierEvent`: `step` (`ASSIGNED`, `GOING_TO_ORIGIN`,
  `ARRIVED_AT_ORIGIN`, `COLLECTED`, `RETURNING_TO_ORIGIN`,
  `RETURNED_TO_ORIGIN`), `at` (the event's instant or null), `courier` (on
  `ASSIGNED`: `{ name, photoUrl, vehicle }`, the photo an https URL or null,
  the vehicle `MOTORCYCLE` / `BICYCLE` / `CAR` / `OTHER` or null) and
  `returning` (`RETURNING`, `RETURNED` or null). `facts` is
  `{ deliveredBy, at }`, `at` falling back to the engine's clock. Store what
  the card shows (name, photo, vehicle, arrived at, collected at, returning)
  on your own order and answer `"recorded"`; the engine settles the inbox row
  PROCESSED and calls `publishChanged`. It is NOT gated on `followStatus`: a
  fact moves nothing. Unbound: courier events stay IGNORED (`no order body on
  ADR`).
- `order.onLifecycle` now also gets `lifecycle: "COLLECTED"` (iFood `CLT`,
  Keeta `ORDER_COLLECTED`). For a fleet bag treat it as `DISPATCHED`: the
  courier has the bag, so move it to handed over, forward only, with no code
  asked. A `COLLECTED` of a bag the marketplace does not carry is IGNORED by
  the engine, never noted and never sent to the host. The engine notes it as
  the marketplace's HANDED_OVER, and treats a `COLLECTED` after your own informed HANDED_OVER as an echo. The courier's
  facts reach `onCourier` first; when the lifecycle moves nothing the row is
  settled by the courier's answer.
- `order.onPickupCodeValidated(clientId, orderId, validation)`: `VALID`,
  `INVALID` (warn on the order; the hand-over stands) or `UNVERIFIED` (a final
  4xx, retries that ran out, no connection: no verdict). Unbound: the verdict
  is logged only.

**What the host stores from the order.** `NormalizedMarketplaceOrder.pickupCode`
(iFood `delivery.pickupCode`, null when the marketplace asks none) arrives in
`order.create`. Keep it on your order; the hand-over compares the typed code
with it LOCALLY, with no call to the marketplace. No code on the order: hand
over as before.

**What the host calls.**

- `engine.validatePickupCode({ clientId, orderId, code, at })` AFTER the
  hand-over's commit, with the code the store checked; `at` is the
  hand-over's instant (the job's key). One enqueue of `marketplace.outbound`,
  action `validatePickupCode`; never throws, false when the queue refused
  (nothing re-queues it: the marketplace's check is its half, never a gate on
  yours). The job skips, with no call, a marketplace with no `courier` API, an
  order no longer ACCEPTED, a bag not carried by the marketplace's courier and
  an empty code; a 5xx or timeout is retried (3 attempts from 30 s) and the
  last answers `UNVERIFIED`.
- `engine.courierTracking({ clientId, orderId })` from a job of yours while
  the courier comes to the store, at most once per 30 s per order. Answers
  `{ kind: "tracking", tracking: { pickupEtaAt, deliveryEtaAt, latitude,
  longitude, trackedAt } }`, `{ kind: "notYet" }` (iFood's 404 before
  `ASSIGN_DRIVER`), `{ kind: "unsupported", reason }` with no call (unknown
  order, no `courier` API, a bag the store carries), or the `refused` /
  `retry` shapes of an outbound call. Store `pickupEtaAt` as "chega em"; the
  engine stores nothing.

**What a marketplace offers.** `engine.adapter(provider).courier` is present
when it has the two calls (iFood only). Courier events: iFood (all six;
the two return events by long name only); Keeta `RIDER_ARRIVED_AT_STORE` and
`ORDER_COLLECTED`, ESTIMATED, with no rider identity; 99Food and Rappi none
(Open Delivery's standard events and Rappi's documented ones name no courier
step).

**Migration-free on the engine's side.** No engine table changes:
`COLLECTED` is noted under the existing `HANDED_OVER` step of
`marketplace_status_updates`. The courier facts, the pickup code and the last
ETA are the host's own columns.

**Copy.** The engine adds no copy key; every sentence ("Código não confere",
"Voltando para a loja") is the host's.

## 11. iFood: the order fetched after PLACED (FUT-5800)

iFood's events name an order without carrying it: a PLACED is
`{ id, code: "PLC", fullCode: "PLACED", orderId, merchantId, createdAt }`, and
the order itself is `GET /order/v1.0/orders/{orderId}`. The iFood adapter now
marks a PLACED that carries no items `orderToFetch` and implements
`fetchOrder`, so a PLACED by id goes through the engine's existing order-fetch
path, the one 99Food and Keeta already use. A PLACED that does carry the order
(a replay, an older payload) is ingested from its body as before.

**The path is the webhook, and a poll beside it.** The software connects to
iFood as one centralized app that iFood calls back (FUT-5798). Since FUT-7392
the `marketplace.events-poll` job also reads `events:polling` every 30 s (see
12.5): the two run side by side and the inbox key `(provider, eventId)` keeps
one copy of each event. Since section 12, each recorded event is acknowledged
(`events/acknowledgment`, from a job), which iFood's Order homologation asks.

**The contract.**

| | |
|---|---|
| **What the host binds** | Nothing new. The `marketplace.fetch-order` job already arrives with `MARKETPLACE_JOBS` (bind `{ engine }`); the `enqueue` port carries it and the `http` port makes its `GET`. A host that holds the job (its `enqueue` answers "not enqueued") holds every iFood order: each waits PENDING and the reconciliation sweep re-queues it. |
| **Delivery** | At least once. iFood redelivers a webhook it got no 2xx for; a second copy of an event is expected, never an error. |
| **Recorded before answered** | The webhook answers 2xx only after the delivery's inbox row is written (PENDING, "order details to fetch"). That 2xx is the acknowledgement: a delivery whose row could not be written answers no 2xx (the write's throw reaches the host's error handler), and iFood delivers it again. |
| **Dedupe** | By event id, at the inbox's unique `(provider, eventId)`: a redelivered PLACED is `duplicate`, queues nothing and calls nobody. By order id, at ingest's `(provider, externalOrderId)`: a second PLACED for the same order under another event id, or the same order also delivered with its body, fetches at most again and still lands ONE order. |
| **When iFood is called** | Never in the webhook request. The request queues `marketplace.fetch-order` (`{ clientId, inboxId }`, dedupe key `marketplace.fetch-order:<inboxId>`) after the row is written; the job reads the row, calls `GET /order/v1.0/orders/{id}` with the connection's bearer token (the adapter's token cache, the linked grant for a linked store) and ingests the answer through the one ingest path. The acceptance window counts from when the event arrived, not from when the fetch returned. |
| **Retry and backoff** | 3 attempts, exponential from 5 s, or the wait the adapter names (§22). Retried: 404 (an order iFood has not replicated yet, ESTIMATED), 408, 425, 429, 5xx, a timeout or a network error, and a 2xx whose body is not JSON. Refused at once (row FAILED, no retry): a 2xx naming another order or carrying no items, and any other final 4xx. The last attempt settles the row FAILED (`order fetch failed: …`). The `marketplace.reconcile-inbox` sweep (every 5 min) re-queues a FAILED or still-PENDING row older than 2 minutes, until the row has been tried `maxInboxAttempts` times. |
| **Terminal state** | The inbox row: PROCESSED (ingested), IGNORED (cancelled before its body arrived), or FAILED with its reason once its attempts are spent. A FAILED row is never re-run past `maxInboxAttempts`; it stays as the evidence. |
| **401: credentials refused** | A 401 on the order read forgets the cached token and asks for a new one, once, inside the same attempt. A second 401, a 403 that a newer token does not change (the merchant has not authorized the app, §9.2), or a token grant iFood refuses with a final 4xx, is our credentials refused, not the order's fault: the job does not retry it, settles the row FAILED (`order fetch failed: refused 401: …`), stamps the connection `status: "FAILED"` (what the connections screen shows) and calls `publishChanged`. The stamp is the engine's, for every adapter whose `fetchOrder` answers an `own` 4xx refusal (99Food and Keeta on a refused token grant too). No tight loop: the next try is the sweep's, at its 5-minute cadence and within the row's attempt bound. Only the credentials the call was made with are judged: a store that entered new ones meanwhile is not stamped. Re-entering the credentials resets the status to UNVERIFIED, and the next fetch that succeeds on credentials stamped FAILED sets them VERIFIED again (`lastVerifiedAt` too); the sweep then ingests what is still within its bound. |

**What the host does on the bump.** Nothing to code: confirm the
`marketplace.fetch-order` job runs on the worker (it was registered with the
other jobs since 1.x), and that the iFood webhook is registered. An iFood
order then reaches `order.create` as it did with a body. The outcome the
webhook answers for a PLACED by id is `{ received: true, outcome: "awaitingOrder" }`.

**What the fetched order carries.** The same `NormalizedMarketplaceOrder` a
PLACED with its body produces (lines with their SKU, name, quantity, unit price
and note; the buyer; the total, delivery fee, subtotal and discounts; the
order type, who delivers, the address and the pickup code), plus
`externalMerchantId` from the order's `merchant.id`: an order naming another
merchant than the connection's is refused FAILED, as for 99Food. The canonical
shape has no field for an item's options or for the payment methods; the raw
order is not stored by the engine.

## 12. iFood homologation conformity (FUT-5984, FUT-5653, FUT-5673)

The contract of this release, written before its code: every case below is a
test that failed on `main` (`be17871d`, 2026-12-02: `npx vitest run` of the six
files named in the table, 22 failed and 12 passed; the passing 12 are the
"unchanged" rows, pinned so they stay unchanged). The iFood pages it follows
were read on 2026-12-02 as Markdown (`developer.ifood.com.br/pt-BR/docs/…/<page>.md`):
Events `webhook-overview`, `webhook-best-practices`, `presence`,
`polling-overview` (its API reference), `homologation`; Order `endpoints`,
`cancellation`, `homologation`; Authentication `intro`.

### 12.1 The cases

| id | event / state / provider | `main` today (measured) | this release | test |
|---|---|---|---|---|
| W1 | an iFood delivery, per-store or app address, recorded | `200` | `202 Accepted`, after the inbox row is written ("Retorne `202 Accepted` em até 5 segundos", `webhook-overview`); a redelivery too | `server/__tests__/ifood-webhook-answer.test.ts` |
| W2 | any other marketplace | `200` | `200`, unchanged: the answer status is the adapter's `capabilities.webhookAnswerStatus`, absent = 200 | same |
| W3 | a refusal (bad signature, no store) or a processing failure | `401` / `500` | unchanged | same |
| K1 | iFood `KEEPALIVE` (`{code, fullCode, id}`, every 30 s, no merchant) on the app's address, signed by the app's key | `401` (no merchant → no store) | `202`, no statement (no merchant lookup, no connection read), no inbox row: the signature is checked against the app's own key, `appCredentials` for both environments (`presence`: "KEEPALIVE … `X-IFood-Signature`"; "`202 Accepted` → merchant(s) ficam online") | same |
| K2 | `KEEPALIVE` unsigned, signed by another key, or no app configured | `401` | `401`, unchanged | same |
| K3 | `KEEPALIVE` in iFood's per-merchant mode (`merchantIds` in the body) | `401` | `202` `{ merchantIds }` naming every merchant it asked about: while the software answers, every store it serves is online, the per-app mode's meaning. The per-app mode is iFood's default ("Por aplicativo (padrão)", configured on the Developer Portal) and is the one to register; the per-merchant answer only keeps a portal switched to it from taking every store offline | same |
| K4 | `KEEPALIVE` on a store's own address, signed by its key | `200 {ignored: "unrecognized_payload"}` | `202`, no inbox row; a bad signature stays `401` | same |
| A1 | an iFood event recorded in the inbox (fresh) | nothing | `marketplace.acknowledge` `{ clientId, provider }` queued after the row is written, key `marketplace.acknowledge:<inboxId>`; a redelivery queues nothing; the request calls nobody | `__tests__/acknowledgment.test.ts` |
| A2 | the job | none exists | `POST /events/v1.0/events/acknowledgment` with `[{ id }]` of every event of that store recorded in the last 8 h and not yet acknowledged, up to 2000 a call (`polling-overview`: "Limite: até 2000 IDs por requisição"); 2xx stamps `acknowledged_at` on exactly those rows; a second run sends nothing ("apenas uma vez por evento") | same |
| A7 | the marketplace refuses the batch for good (a final 4xx, not our credentials) | — | given up on: stamped and logged at error, never resent (one bad id cannot make every reconcile pass resend the store's events for 8 h); our own credentials refused leave them owed | same |
| A8 | a cancellation that outran its order (the engine's marker row `engine:cancelled:<id>`) | the marker's id sent in the batch; iFood refused the whole batch (`400 "Ack with invalid event id"`) and the real events in it were stamped as refused (FUT-6315) | the marker is written acknowledged and never selected: only ids the marketplace sent are acknowledged, and a store whose only unstamped row is a marker is neither called nor re-queued | same |
| A3 | the call fails (5xx, 429, timeout) | — | retried (3 attempts, exponential from 10 s); the rows stay owed; the last attempt leaves them for the sweep. A final 4xx is logged and leaves them owed until the 8 h window closes. Never blocks or fails the ingest | same |
| A4 | an enqueue lost, or a job that gave up | — | the `marketplace.reconcile-inbox` pass also re-queues one job per (store, marketplace) with events still owed inside the window | same |
| A5 | an event older than 8 h | — | never acknowledged (iFood keeps events 8 h) | same |
| A6 | a marketplace whose adapter states no `acknowledgement` (99Food, Keeta, Rappi) | nothing | nothing | same |
| R1 | an iFood order ingested | static reasons only, no call | `marketplace.cancellation-reasons` `{ clientId, orderId }` queued after the ingest's commit, key `…:<orderId>`; an order not auto-accepted adds `deferredConfirmations: true` (C5) | `__tests__/cancellation-reasons.test.ts` |
| R2 | the job | none exists | `GET /order/v1.0/orders/{id}/cancellationReasons` with the connection's bearer; `[{ cancelCodeId, description }]` (or `code`, bare or under `reasons`; an entry with a blank code is dropped) is kept on the order (`marketplace_acceptances.cancellation_reasons`); a second run calls nobody unless it is a refresh (R9). `engine.orderReasons(clientId, orderId)` and `orderStates(…).cancellationReasons` answer it, each code labelled by the pack when the pack names it, else by iFood's own `description` | same |
| R3 | the read fails | — | retried (3 attempts); the last leaves the column null and the order's reasons are the adapter's static list (the fallback) | same |
| R4 | the store refuses with a code of the order's list | the code alone, `{ "reason": "<code>" }`: iFood answered `400 InvalidParameter: Field 'cancellationCode' is required` (FUT-6440) | accepted; the body is `{ "reason": "<the store's text, else the reason's label>", "cancellationCode": "<code>" }`, the code as iFood listed it; the list is read from `[{ cancelCodeId, description }]` (or `code`); a blank code sends nothing and fails as ours (`own`), never a 400 | same, and `src/ifood/__tests__/request-cancellation.test.ts` |
| R5 | a code not in the order's list | judged against the static list | `INVALID_REASON` naming the order's codes | same |
| R6 | the static fallback | `{ "reason": "<code>" }` | `{ "reason": "<label>", "cancellationCode": "<code>" }`, as R4 | same |
| R7 | a refusal validated against the static list, the order's list stored before the send | — | the validated code is sent (resolved against the order's list, else the static one it was validated against); iFood's answer decides, never a FAILED of ours with no call | same |
| R8 | iFood answers `{ reasons: [] }` | — | not kept: the static list stays the order's (an empty list would refuse every refusal) | same |
| R9 | the confirm is accepted | the list read at ingest, before the confirm, kept for the order's life: a cancel after it sent a stale code and iFood answered `400` (`cancellation`: the codes differ "antes ou depois da confirmação") | the same job queued with `refresh: true`, key `…:<orderId>:refresh`, 30 s later; it reads again and replaces the kept list | same |
| R10 | a cancellation request is sent | no read | `GET …/cancellationReasons` right before `POST …/requestCancellation`; a list that comes back is kept for the next request; the validated code is still the one sent | same |
| R11 | that read fails | — | the request goes on with the list kept as it was | same |
| R12 | iFood refuses the request in its answer (`400 { code, message }`) | `onCancellationFailed(…, "REFUSED")` only; the body only in the log | also `detail: { status, code, message }` (`code` e.g. `InvalidParameter`, `OrderExceededCancellationDeadline`), for the host to show | same |
| D1 | READY of an iFood order `deliveredBy: MERCHANT` | skipped ("does not take READY") | `POST /orders/{id}/readyToPickup`, SENT (`endpoints`: "Para entrega própria, notifique o pedido pronto via `POST /orders/{id}/readyToPickup` antes de despachar via `/dispatch`"; the verb is the Endpoints page's POST; the homologation page's PUT is the doc conflict, see 12.3) | `__tests__/status-conformity.test.ts` |
| D2 | DISPATCHED of a merchant bag with no READY told | `dispatch` alone | `readyToPickup` first (its own READY row), then `dispatch`, in that order, in the same run | same |
| D3 | DISPATCHED while READY is SENDING under another run | `dispatch` sent | retried (the dispatch waits); nothing sent | same |
| D4 | DISPATCHED with READY SENT (or FAILED) | `dispatch` | `dispatch`, unchanged | same |
| D5 | a fleet bag's DISPATCHED | skipped | skipped, unchanged | same |
| S1 | any status step of an ACCEPTED order whose confirm is still owed (`confirmed_at` and `confirm_failed_at` null), on a marketplace that states `statusAfterConfirm` (iFood, and 99Food since FUT-7708) | sent | retried, no row, no call (FUT-5673 item 1) | same |
| S2 | the confirm failed (`confirm_failed_at`) | sent | skipped ("the marketplace never took the store's confirm"), no row | same |
| S3 | still owed on the last attempt | sent | skipped, never sent before the confirm, and held (a `SENDING` row of its own, FUT-7708): once the confirm goes through the step is told, once; if the confirm fails or the order ends, the row is dropped | `__tests__/held-steps.test.ts` |
| S4 | the confirm taken | sent | sent, unchanged | same |
| S5 | Keeta, Rappi (no `statusAfterConfirm`), confirm owed or failed | sent | sent, unchanged | none |
| T1 | the store's iFood token 30 s from its `expiresIn` | renewed (60 s margin) | used: "Renove tokens … apenas quando expirados, não antecipadamente" (Order `homologation`) | `ifood/__tests__/token.test.ts` |
| T2 | the token expired | renewed | renewed, unchanged | same |
| T3 | a 401 on an order call | token forgotten, the attempt answers `retry` (the queue retries 30 s later) | token forgotten, a new one bought and the call made again, once, inside the same call ("Prepare seu aplicativo para solicitar um novo token quando receber status 401", Authentication `intro`) | same |
| T4 | a second 401 | — | `retry`, no third grant | same |
| T5 | a linked store's access token 30 s from expiry | refreshed (60 s margin) | used | same |
| C0 | iFood `CFM` / `CONFIRMED` | normalizes with no meaning (IGNORED, "no order body") | `NormalizedEvent.marketplaceConfirmed: true` | `__tests__/marketplace-confirmed.test.ts` |
| C1 | CFM of an order AWAITING here | IGNORED; the clock expires it later and the host cancels it | stamped `confirmed_at`, then the SAME admit + claim as a decision (`order.admit` with `decision: "ACCEPT"`, `admission: {}`: the stock ask), AWAITING → ACCEPTED, NO confirm queued (iFood has it), `onAccepted` after the commit; outcome `confirmedByMarketplace`, `accepted: true` (owner's decision on FUT-5653, 2026-12-02) | same |
| C2 | CFM whose admit the host refuses (stock ask, unmapped line, plan paused) | as C1 | stays AWAITING for a person, `confirmed_at` stamped: the clock never expires it; the person's aceite (Sim on the stock ask) goes through `decide` as ever, and its queued confirm is skipped ("already stamped"); outcome `accepted: false` with the host's `refusal` | same |
| C3 | an order accepted or stamped by CFM, past its deadline | expired | never expired: the expiry predicate adds `confirmed_at IS NULL` | same |
| C4 | CFM of an ACCEPTED order whose confirm is stamped (our confirm's echo), or of a REJECTED or EXPIRED one | IGNORED | IGNORED, unchanged | same |
| C9 | CFM of an ACCEPTED order whose confirm is not stamped (`confirmed_at` null, `confirm_failed_at` either way): a person's aceite raced the tablet's, or our confirm timed out but landed | IGNORED; the queued confirm is sent again (and a 4xx stamps `confirm_failed_at`, which S2 would then make stop every step) | `confirmed_at` stamped, no host call: the queued confirm skips ("already stamped"). With `confirm_failed_at` already set (the tablet confirmed, a person's aceite claimed it here, our duplicate confirm got a 4xx before the CFM landed) it is cleared too: iFood says the order IS confirmed, and leaving the failure would make S2 skip every later step of a confirmed order and the host show "não confirmou" (worse than `main`, where steps ignored the confirm) | same |
| C5 | CFM before its order (the PLACED's fetch still running) | IGNORED, lost | DEFERRED (PENDING, `confirmed before its order`); when an adapter that `marketplaceConfirms` ingests that order and does not auto-accept it, the deferred confirmation is applied by the `marketplace.cancellation-reasons` job, a few seconds after the ingest's commit (FUT-5984: the ingest itself reads no inbox row; C7 covers a late job) | same, `__tests__/deferred-confirmation-job.test.ts` |
| C6 | CFM while the store's cancellation request stands | IGNORED | `confirmed_at` stamped (the request's answer or window ends the order, not the clock); no admit, no claim | same |
| C7 | a deferred CFM still PENDING when the clock runs out | expired | the expiry sweep applies it first (one inbox read, only when rows lapsed), so the order is accepted, not expired | same |
| C8 | an AWAITING order with no CFM past its deadline | expired | expired, unchanged | same |
| N1 | `marketplace.prisma` comment on `follow_status` | "Governs the INBOUND move only: telling the marketplace … is always on" | "Off: neither side moves the other" (FUT-5673 item 2, the owner's decision); comment only, the applied migration's SQL comment is left as it is | — |

### 12.2 Invariants

- **No order is created or cancelled differently than on `main`** except where
  the table says: C1/C2/C5/C7 accept (never cancel) an AWAITING order iFood
  confirmed, through the host's own admit; nothing else moves an acceptance.
- **No iFood call inside a webhook request.** The request writes the inbox row,
  queues (fetch, acknowledge) and answers; KEEPALIVE reads nothing. Every iFood
  call is a job's: `marketplace.fetch-order`, `marketplace.acknowledge`,
  `marketplace.cancellation-reasons`, `marketplace.outbound`.
- **Every new job is durable and idempotent.** `acknowledge`: the stamp
  `acknowledged_at` is the marker, the reconcile pass re-queues what is owed;
  two runs racing may send an id twice (harmless: iFood answers 202 and keys on
  the id). `cancellation-reasons`: the column is the marker; a lost job leaves
  the static fallback. The admit + claim of a CFM is the decision path's own
  transaction (all or nothing), predicated on AWAITING with no request standing.
- **Money:** a CFM goes through the host's `order.admit` (the stock ask and its
  draw), never a bypass; a refused admit leaves the order for a person.
- **The normal webhook path costs no new statement.** The answer status is an
  adapter constant; the acknowledge enqueue is a queue call.
- **A deferred confirmation now applies in the `marketplace.cancellation-reasons`
  job, a few seconds after ingest**, never inside the ingest (FUT-5984: 1.14.0's
  inline read added one statement to every iFood ingest not auto-accepted).

### 12.3 What is still ESTIMATED

- `readyToPickup` / `dispatch` verb: the Endpoints page says POST, the Order
  homologation page says PUT. POST is kept (the more detailed page).
- Acknowledgment for a WEBHOOK app: the Events concepts page says a webhook
  delivery has none; the Order homologation page asks `POST /acknowledgment`
  for every event. Both are honoured (202 fast AND acknowledge).
- `cancellationReasons` answering a bare array instead of `{ reasons }`, and
  `cancelCodeId` instead of `code` (FUT-6440): read either way.
- The order's list is read once, after ingest, and kept: iFood's page says it
  lists the codes accepted "now", so a list can be stale by a later cancel.
  iFood's own refusal of the request (CANCELLATION_REQUEST_FAILED) is then
  what tells the store; re-reading before each refusal would put a call in
  the dialog's path.
- In the sandbox (2026-12-02), `cancellationReasons` of an unknown order
  answered 403, not 404: read as a final refusal, the static list applies.

### 12.4 What the host binds

1. **Migration `20261202120000_marketplace_ifood_conformity`** (additive):
   `marketplace_inbox_events.acknowledged_at` and two partial indexes of the
   rows still owed (per store for the job, per marketplace for the sweep), `marketplace_acceptances.cancellation_reasons` (JSONB). Sync the
   partial, `prisma generate`, apply it with the bump: the engine selects both.
2. **The two new jobs** arrive with `MARKETPLACE_JOBS`
   (`marketplace.acknowledge`, `marketplace.cancellation-reasons`); let the
   `enqueue` port take both names (a host that holds jobs by name must not hold
   these: holding the acknowledgment makes iFood redeliver).
3. **The app's webhook** stays one address; nothing changes for KEEPALIVE but
   `appCredentials` must be bound (it already is for linking). Register the
   per-app presence mode on iFood's portal.
4. **The CFM admit** is the host's existing `order.admit`: it is called with
   `decision: "ACCEPT"` and `admission: {}` outside any surface's context, like
   the admin route's aceite. `onAccepted` follows. An AWAITING row whose
   `orderStates(…).confirmedAt` is set is "accepted on the marketplace, waiting
   for your answer" (C2): draw it so, never with a countdown.
5. **The refusal dialog** reads the order's own reasons
   (`orderStates(…).cancellationReasons`, null = `reasons(provider)`), never
   the static list alone.
6. **TypeScript-visible additions** (the release is a minor; a host with
   exhaustive switches or hand-built fakes adapts):
   - `DeliveryOutcome` gains `confirmedByMarketplace` (an exhaustive switch
     adds the case);
   - `MarketplaceOrderState.cancellationReasons` is a new required field (a
     hand-built fake adds it, `null` keeps the static list);
   - `MarketplaceDb.marketplaceInboxEvent.updateMany` is a new required member
     (Prisma's delegate has it; a hand-built fake adds it);
   - `MarketplaceCapabilities` gains the optional `webhookAnswerStatus`,
     `marketplaceConfirms` and `statusAfterConfirm`, and the adapter the
     optional `statusPrerequisite`, `presence`, `acknowledgement`,
     `orderCancellationReasons`.
7. **Ship the bump as one unit**: the engine selects `cancellation_reasons`
   on every decision, so the partial sync, `prisma generate` and the migration
   go with it; and until the refusal dialog reads the order's own reasons
   (step 5), a static code iFood did not list for that order is refused
   `INVALID_REASON` instead of being sent.

### 12.5 The events poll (FUT-7392)

iFood's Events homologation also reads `GET /events/v1.0/events:polling`
every 30 s. The engine runs it beside the webhook, never instead of it.

| id | event / state | what the engine does | test |
|---|---|---|---|
| P1 | the `marketplace.events-poll` job (every 30 s) | for each marketplace whose adapter states `eventsPolling` and `acknowledgement`, reads every store LINKED through the app (a store on its own credentials is not polled), per environment with the app's own token, up to 100 merchants a call in `x-polling-merchants` | `__tests__/events-poll.test.ts` |
| P2 | an event read | goes through the webhook's own path: the shared store lookup (`engine.owner`, the one the app's address uses), the inbox row, the ingest; the inbox key `(provider, eventId)` makes a repeat (from the webhook, or twice in one read) a duplicate with no second order | same |
| P3 | every id read | acknowledged by the job, in batches of the adapter's `batchSize`, a repeated, unclaimed (no store holds the merchant) or unreadable event too; a 2xx stamps `acknowledged_at` on the rows | same |
| P4 | `204`, or an empty list | nothing acknowledged, nothing else called | same |
| P5 | `403` naming `unauthorizedMerchants` (the whole call is refused, measured) | logged at warn; the same call is made once more without those merchants | same |
| P6 | the acknowledgment fails | logged; the rows stay owed and the next read (iFood serves them again) or the `marketplace.acknowledge` job settles them | same |
| P7 | no app configured | nobody is called | same |
| P8 | one event cannot be recorded (the store lookup or the inbox write throws) | logged at error with its id and counted in `failed`; its id is left out of the acknowledgment (iFood serves it again), and every other event of the read is still delivered and acknowledged | same |
| P9 | the read's filter | iFood's poll is asked `categories=ALL`: it validates the filter (`FOOD`, `ALL` taken, an unknown value a 400, measured 2026-12-17), so the default is narrower than every category, and ALL keeps a Shipping order's events too | same |

**What the host binds.** Nothing new: the job comes with `MARKETPLACE_JOBS`
on the sweeps queue. A host that does not want polling (production, until the
owner turns it on) leaves `marketplace.events-poll` out of the jobs it
installs. TypeScript-visible: `MarketplaceEngine` gains `owner` and
`pollEvents` (a hand-built fake adds them), the adapter the optional
`eventsPolling`.

**ESTIMATED.** A `200` body was not measured (the test merchant had no event
to serve): it is read as a list of the webhook's event shape, and any other
body is retried on the next run.

## 13. Options, payment, fees and the buyer's document (FUT-5803)

An iFood order used to land without its complementos, its payment, its fees
besides delivery, the buyer's CPF/CNPJ and its eat-in types, and its lines
could sum to less than the receipt (a line was priced `unitPrice` only). Every
case below is a test in `src/ifood/__tests__/order-details.test.ts`, replayed
with the order shape of iFood's order-details guide
("Detalhes do pedido" on iFood's developer portal; the page answered 404 and 403
from this environment on 2026-12-02, so the shape was not checked against it), that failed
on `main` (`3e8ce550`: 14 failed; the 3 "absent when unstated" cases passed and
stay pinned).

### 13.1 The shape (additive, provider-neutral)

| field | meaning | iFood source | other adapters |
|---|---|---|---|
| `NormalizedOrderLine.options?: NormalizedLineOption[]` | each option the buyer chose: `externalCode`, `name`, `groupName`, `quantity` (for the WHOLE line), `unitPriceCents`, `totalCents` (always `unitPriceCents × quantity`). An option whose stated price does not divide by its count arrives as two rows of the same name (the floor, then one unit carrying the remainder), so the counts still sum to the stated count. Present only when there is at least one; then `unitPriceCents` is the item ALONE | `items[].options[]` (`name`, `externalCode`, `groupName`, `quantity`, `unitPrice`, `price`) | 99Food: `sub_item_list[]` (FUT-7707). Absent: Open Delivery (Keeta) and Rappi keep folding option prices into `unitPriceCents` and option names into `note`, as on `main` |
| `normalizedLineTotalCents(line)` | what a line costs: `unitPriceCents × quantity + Σ options[].totalCents`. Σ over the lines is the items' subtotal | iFood's `totalPrice` (`price + optionsPrice`) | 99Food: the same sum. Others: equals `unitPriceCents × quantity` (no options) |
| `ResolvedOrderLine.options?` | the same options, handed to `order.create` with the resolved lines | — | absent |
| `NormalizedBuyer.document?` | the CPF or CNPJ for the invoice, digits only | `customer.documentNumber`, else `customer.document` | Open Delivery's `customer.documentNumber`; 99Food's `receive_address.cpf` |
| `NormalizedBuyer.phoneLocalizer?` | the extension that reaches the buyer through the marketplace's masked number | `customer.phone.localizer` | absent |
| `MarketplaceOrderType` gains `DINE_IN` and `INDOOR` | eaten at the store; ordered from inside it (a table) | `orderType` | unchanged (Open Delivery's `INDOOR` still reads null) |
| `NormalizedMarketplaceOrder.payments?: NormalizedPayments` | `prepaidCents`, `pendingCents`, `methods[]`: `method` (`CREDIT`, `DEBIT`, `MEAL_VOUCHER`, `FOOD_VOUCHER`, `PIX`, `CASH`, `DIGITAL_WALLET`, else `OTHER`), `statedMethod` (verbatim), `prepaid` (true online, false at the door, null unstated), `valueCents`, `cardBrand`, `changeForCents` (cash: the note the buyer pays with) | `payments.prepaid`, `payments.pending`, `payments.methods[]` (`method`, `type` ONLINE/OFFLINE, else `prepaid`, `value`, `card.brand`, `cash.changeFor`) | 99Food: `pay_channel`, `change_for`. Others: absent |
| `NormalizedMarketplaceOrder.additionalFees?: NormalizedOrderFee[]` | fees besides delivery, inside `totalCents`: `kind` (verbatim), `cents`, `name?` | top-level `additionalFees[]` (`type`, `value`, `description`) | 99Food: `price.others_fees`. Others: absent |

Every new field is optional, and an unstated one is ABSENT (not null): a
payload that states none of these parts normalizes deep-equal to what `main`
produced. A payload that states them does not, and a host that deep-compares
normalized orders sees each of these:

- an iFood line with `options[]` gains `options`;
- an iFood order gains `payments` when it states `payments` (every real order
  does), and `additionalFees` when it states `additionalFees[]`;
- an iFood buyer gains `document` (`customer.documentNumber` or `document`)
  and `phoneLocalizer` (`customer.phone.localizer`);
- an iFood `orderType` of `DINE_IN` or `INDOOR` reads as that value, where
  `main` read null;
- an Open Delivery buyer (Keeta) gains `document` when the order
  states `customer.documentNumber`.

### 13.2 The cases

| id | order | `main` | this release |
|---|---|---|---|
| O1 | a pizza with "Borda recheada" R$ 8, "Bacon extra" 2 × R$ 2, "Sem cebola" R$ 0 | options dropped | each option on the line, a free one included (the kitchen reads it) |
| O2 | the same order | lines sum R$ 57 against a subtotal of R$ 69 | Σ `normalizedLineTotalCents` = `subtotalCents`, and subtotal + delivery fee = total |
| O3 | no `total` stated | total = Σ unit × quantity, options lost | total = Σ line totals, options included |
| O4 | an option whose `price` is not `unitPrice × quantity` (3 × Borda at R$ 10.00) | — | the stated `price` is the total, split over the stated count: 2 × 3.33 + 1 × 3.34, still 3 × Borda; one row at `price / quantity` when it divides (O4b) |
| O6 | 2 × Pizza, each with a Borda (option `quantity: 2`, `price: 16`) | options dropped, line R$ 90 against a `totalPrice` of R$ 106 | line R$ 90 + 2 × Borda R$ 16 = R$ 106; the lines add up to the subtotal |
| O5 | the order ingested | — | `order.create` receives the options on the resolved lines; a line with none carries no key |
| P1 | online credit card | dropped | `CREDIT`, prepaid, brand, value |
| P2 | cash at the door with change for R$ 100 | dropped | `CASH`, not prepaid, `changeForCents: 10000`, `pendingCents` the whole total |
| P3 | debit at the door, a gift card online | dropped | `DEBIT` not prepaid with its brand; `OTHER` with `statedMethod: "GIFT_CARD"` |
| P4 | any stated payment | — | Σ `methods[].valueCents` = `totalCents` = prepaid + pending, as iFood states them |
| F1 | a small-order fee R$ 2.99 | dropped (inside the total, nowhere else) | `additionalFees: [{ kind: "SMALL_ORDER_FEE", cents: 299, name }]`; lines + delivery fee + fees = total |
| B1/B2 | a CPF as `documentNumber`, a CNPJ as `document` | dropped | `buyer.document`, digits only; the phone's localizer in `buyer.phoneLocalizer` |
| T1/T2 | `INDOOR`, `DINE_IN` | `orderType: null` | `orderType: "INDOOR"` / `"DINE_IN"`, no deliverer, no address |

### 13.3 What is still ESTIMATED

- iFood's option `quantity`: read as the count for the whole line. The money
  is right either way (the option's stated `price` is used), but if iFood's
  count is per unit of the item, a line of 2 shows "1 × Borda" where the
  kitchen makes two. Test O6 pins the whole-line reading. Confirming it on a
  real order with an item quantity above 1 is a gate of the HOST bump (its
  step 1 puts the count on the kitchen ticket), not of this release.
- An option's nested `customizations[]` (a sub-choice inside an option) are
  not read: their price is assumed inside the option's `price`.
- An item stating `optionsPrice` with no `options[]` listed keeps only its
  `unitPrice × quantity`; the stated order total is unaffected.
- `additionalFees[].liabilities` (who keeps the fee) is not read.
- A tax id stated as a NUMBER lost its leading zeros on the wire; it is padded
  back to 11 digits (CPF), or 14 (CNPJ) when longer (test B4). A CNPJ sent as
  a number with three or more leading zeros has 11 digits or fewer and reads
  as a CPF; a bare number cannot tell the two apart. Both providers document
  the field as a string.

### 13.4 What the host binds on the bump

The engine adds no table and no migration: everything travels on the order and
lines `order.create` already receives. Where a host keeps it is the host's
call; for a host with a line-extras model and a door-payment model (the origin
host), the mapping is:

1. **Options → the line's extras.** For each `options[]` entry write one extra
   row (an option split in two rows, O4, is two extras of the same name) (name snapshot = `name`, unit price = `unitPriceCents`,
   quantity = `quantity`, no catalogue id): every reader that already shows a
   storefront line's extras (the order board card, the kitchen ticket, the
   fiscal and till sums: `unit × quantity + Σ extra unit × extra quantity`)
   then shows and sums them unchanged. Keep the line's own unit price as
   `unitPriceCents` (the item alone). A host that ignores `options` keeps
   `main`'s behaviour, lines short by the options' price.
2. **The buyer's document** goes where the host keeps a buyer tax id for the
   invoice (encrypted at rest like any CPF), never in a log.
3. **Payment.** `payments.pendingCents > 0` is money the store's courier or
   counter still collects: draw the pedido's payment line from the pending
   method (`CASH` with `changeForCents` reads as cash with change for that
   amount, the vocabulary a door payment already has; `CREDIT`, `DEBIT`,
   `PIX`, `MEAL_VOUCHER`, `FOOD_VOUCHER` map one to one; `DIGITAL_WALLET` and
   `OTHER` read as the marketplace's own word). Whether such a pedido is
   still born PAID is the host's decision; a prepaid order (`pendingCents`
   0) reads "Pago no <marketplace>" with the method and brand.
4. **Additional fees** are inside `totalCents` already. A host whose order-fee
   table has a closed kind list widens it (an additive CHECK change, a host
   migration) or shows them from the order's own record; summing them again
   would charge them twice.
5. **Order type.** `DINE_IN` / `INDOOR` are not deliveries: route them like a
   counter or table order (no delivery run, no address), never by the
   `deliveredBy` fallback that treats an unknown type as a delivery.
6. **TypeScript-visible additions** (a minor): the optional fields above;
   `MarketplaceOrderType` widens (an exhaustive switch adds two cases); new
   exports `normalizedLineTotalCents`, `NormalizedLineOption`,
   `NormalizedPayments`, `NormalizedPaymentMethod`, `MarketplacePaymentMethod`,
   `NormalizedOrderFee`.

### 13.5 The order note, cutlery, the locator and the hand-over code (FUT-7728)

Four optional fields on the order `order.create` already receives. No table
and no migration: the engine keeps none of them outside the raw event, so a
host that shows one keeps it on its own order.

| field | meaning | 99Food | other adapters |
|---|---|---|---|
| `note?: string \| null` | the buyer's note on the whole order, for the kitchen; a line's own stays in `lines[].note` | the order's `remark` | absent |
| `needCutlery?: boolean \| null` | whether the buyer asked for cutlery | `need_cutlery` | absent |
| `locator?: string \| null` | the code of this delivery on the marketplace's hand-over page, for the store's own courier | `receive_address.locator`, never on a pickup or a delivery by 99Food | absent |
| `handoverCode?: { code, display } \| null` | the code the marketplace's courier collects the order by, where the marketplace does not ask the store to check it (that one is `pickupCode`, §10) | `handover_code` of a delivery by 99Food, `display: false` | absent |

- Null and absent mean the same: the marketplace did not say. Show nothing; a
  null `needCutlery` is not "no cutlery".
- **`display: false`: no screen, receipt or log shows the code.**
- No note, of the order or of a line, holds 99Food's mark for hidden data: it is
  taken out and the buyer's own words stay.
- `buyer.name` never holds 99Food's mark for hidden data. It is the first name
  alone when the last is hidden, and null when the first is missing too. The
  raw event in `marketplace_inbox_events.payload` stays as 99Food sent it: never
  show a buyer from there.

## 14. iFood Logistics: the store's own motoboy reported to iFood (FUT-5988)

When the store's own motoboy carries an iFood order (`deliveredBy: MERCHANT`),
iFood's **Logistics** module lets the software report the delivery, so the
customer follows it in the iFood app. `@12-apps/marketplace/ifood` exports the
wire client (`src/ifood/logistics.ts`); which step is sent when, and the job
that sends it, are the host's.

- **A second app.** Logistics is its own iFood app (category Logística,
  centralized), so the call context carries THAT app's client id and secret,
  never the store's PDV credentials and never a linked store's grant. Its token
  is cached under its own client id, apart from the PDV app's.
- **`ifoodLogisticsAssignDriver(ctx, orderId, driver)`**: name, phone (sent as
  digits, 10 to 13 of them) and one of `IFOOD_LOGISTICS_VEHICLES`. An invalid
  driver answers `{ kind: "invalid" }` and nothing is sent. A second
  assignment is iFood's 409, a `refused`.
- **`ifoodLogisticsStep(ctx, orderId, step)`**: `GOING_TO_ORIGIN`,
  `ARRIVED_AT_ORIGIN`, `DISPATCHED`, `ARRIVED_AT_DESTINATION`. iFood takes them
  asynchronously (202) and only in that order: out of order is 409.
  `ifoodLogisticsStepsTo(lastSent, target)` names the steps still owed, in
  order, so a host that reaches `DISPATCHED` straight from the assignment sends
  the two origin steps first.
- **`ifoodLogisticsVerifyDeliveryCode(ctx, orderId, code)`**: `verified`,
  `wrong-code` (iFood's `success: false` or 422: the motoboy may type it
  again), `not-requested` (412: the order never asked for a code), or the
  usual `refused` / `retry`. A 422 whose body is `ORDER_NOT_AVAILABLE_FOR_HANDSHAKE`
  (the merchant never confirmed the order) is `refused`, not `wrong-code`: no
  code would ever pass. The code is never logged.
- **No live location.** iFood's guides have no endpoint for the motoboy's
  position or route (read 2026-12-01).
- Every result is an `OutboundResult` shape: 429, 408 and 5xx are retries, a
  401 renews the token once inside the call.

## 15. Buyer disputes: iFood's Negotiation Platform (FUT-6099)

A buyer asks the marketplace, after ordering, for a refund or a change (iFood's
"Plataforma de Negociação", handshake disputes), and the store answers:
accept, reject with one of the marketplace's reasons, or offer one of the
alternatives the marketplace sent for THAT dispute. The engine keeps each
dispute per order, sends the answer from a job and closes the dispute on the
marketplace's settlement. Everything is additive and optional: a host that
composes no table keeps its orders as before: a dispute event fails its inbox
row (FAILED), is retried by the reconcile pass, then retired by the attempt
bound.

### 15.1 The cases

Every case is a test in `src/__tests__/disputes.test.ts` (and the PGlite case
in `migration.test.ts`); on `main` (`7dc036c3`) the file did not import: no
dispute module existed.

| id | event / call | this release |
|---|---|---|
| D1 | iFood `HANDSHAKE_DISPUTE` (HSD) on an order the engine holds | one `marketplace_disputes` row, OPEN, with what iFood sent: `action`, `handshakeType`, `reason`, `message`, the https photos (`evidences`, other schemes dropped), the disputed lines (`garnishItems`), the asked amount, `expiresAt`, `timeoutAction`, `alternatives` (REFUND / BENEFIT with `maxAmount`, ADDITIONAL_TIME with its allowed minutes), the rejection reasons (`negotiationReasons`) and the accept reasons (`acceptCancellationReasons`); inbox PROCESSED; `publishChanged` and `order.onDispute(…, { kind: "opened" })` after the commit; the acceptance row and the order untouched; no call to iFood; outcome `{ kind: "dispute", change: "opened" }` |
| D2 | the same HSD redelivered / another event id for the same dispute | `duplicate` / `change: "unchanged"`, still one row (unique `(provider, dispute_id)`) |
| D3 | HSD before its order | deferred PENDING (`dispute before its order`); the reconcile pass applies it once the order is ingested |
| D4 | `HANDSHAKE_SETTLEMENT` (HSS) | SETTLED with `settlement` ACCEPTED / REJECTED / EXPIRED / ALTERNATIVE_REPLIED (OTHER for an unknown word), `settledAt`, the amount; `onDispute(…, { kind: "settled" })` |
| D5 | HSS before its HSD | deferred PENDING (`settlement before its dispute`) |
| D15 | HSD whatever the acceptance's status (delivered, cancelled, in preparation) | kept: a dispute never reads or moves the acceptance |
| D6 | `answerDispute` ACCEPT | judged, claimed OPEN → SENDING (`updateMany … status: "OPEN"`, so two tablets never both answer), `marketplace.dispute-answer` `{ clientId, disputeId }` queued (key `…:<disputeId>:<answered at ms>`), no call; the job `POST /order/v1.0/disputes/{id}/accept` with no body → ANSWERED |
| D6b | ACCEPT when iFood listed accept reasons | the FIRST listed is sent (`{ reason }`); a person gives none (owner, 2026-12-03: no PIN, no reason) |
| D7 | REJECT | only a code iFood sent for THIS dispute (`INVALID_REASON` otherwise); `POST …/reject` `{ reason }` |
| D8 | ALTERNATIVE refund / benefit (an alternative whose stated `maxAmount` is not whole cents is not offered at all) | a positive whole number of cents, at most the alternative's `maxAmount` (`INVALID_AMOUNT`); an id iFood did not send is `INVALID_ALTERNATIVE`; `POST …/alternatives/{alternativeId}` `{ type, metadata: { amount: { value: "<cents>", currency: "BRL" } } }` |
| D9 | ALTERNATIVE more time | positive minutes, one of those iFood allows when it lists some (`INVALID_MINUTES`); `{ type: "ADDITIONAL_TIME", metadata: { additionalTimeInMinutes } }` |
| D10 | an unknown dispute (or one of another order than the `orderId` given) / past `expiresAt` / already answered | `NOT_FOUND` / `EXPIRED` / `ALREADY_ANSWERED`, refused locally, nothing claimed, nothing queued |
| D11 | the job's answer | 2xx → ANSWERED; `422 DISPUTE_ALREADY_ANSWERED` → ANSWERED with `failure: ALREADY_ANSWERED` (another device or iFood's portal answered first); `404`, `400 INVALID_REASON` / `INVALID_AMOUNT`, any other final 4xx → back to OPEN with that code and the answer cleared, so a person answers again; 408/429/5xx/timeout retried (3 attempts from 10 s), the last → OPEN, UNREACHABLE; a row no longer SENDING → skipped, no call |
| D12 | `disputes({ clientId, settledSince })` | one statement: every dispute OPEN, SENDING or ANSWERED, plus those settled since then (the board's shift); `disputes({ clientId, orderIds })` the orders' own ; a host that folds the read into one of its own statements maps each `marketplace_disputes` row with the exported `disputeView(row: DisputeRow)` |
| D13 | a marketplace without disputes (Keeta, Rappi) | `capabilities.disputes` and `adapter.disputes` absent; an answer on its row is `UNSUPPORTED` |
| D14 | an answer still SENDING | the `marketplace.outbound-sweep` re-queues it after 10 minutes (counted in `requeued`), and gives it back OPEN, UNREACHABLE after a day (counted in `givenUp`) |

### 15.2 Invariants

- **No call to the marketplace in a request.** The webhook records and applies
  the event; `answerDispute` claims and queues. Only the
  `marketplace.dispute-answer` job calls the marketplace, through the host's `http` port.
- **One answer per dispute.** The claim is predicated on OPEN; the job sends
  only from SENDING; a failure gives the dispute back OPEN with its code.
- **Only what the marketplace offers.** Reasons, alternatives, amounts and
  minutes are judged against the dispute's own row, never a static list.
- **A dispute moves no order.** No admit, no claim, no `onRefused`, no stock.
- **The engine writes no sentence.** `MarketplaceDisputeView` carries codes,
  numbers and the marketplace's own words; every sentence is the host's.

### 15.3 What is still ESTIMATED

iFood's developer portal answered 403 (Cloudflare) to curl and WebFetch on
2026-12-02, so `src/ifood/disputes.ts` follows four independent public
write-ups of iFood's handshake guide, not iFood's page. Not verified live:

- U1, the proposal endpoint: `POST …/disputes/{id}/alternatives/{alternativeId}`
  with `{ type, metadata }`; the other reading is `POST …/disputes/{id}/alternative`
  with the type in the body;
- U2, whether accept takes a reason: sent only when iFood lists accept reasons;
- the field names inside `metadata` (`garnishItems`, `negotiationReasons`,
  `allowedsAdditionalTimeInMinutes`, `selectedDisputeAlternative`), money as
  cents in `{ value }`, and the success code (201 or 202: any 2xx is taken).

### 15.4 What the host binds

| | |
|---|---|
| **Database** | Compose the partial (`MarketplaceDispute`) and run `20261203190000_marketplace_disputes` (one new table, additive) with the bump: sync the partial, `prisma generate`, migrate. `MarketplaceDb.marketplaceDispute` is OPTIONAL in the type: without it `disputes` answers `[]`, `answerDispute` `NOT_FOUND`, and a dispute event fails its inbox row (retried by the reconcile pass, then retired). A host that wants it adds `marketplace_disputes.order_id → <orders>(id) ON DELETE CASCADE`. |
| **Job** | `marketplace.dispute-answer` arrives with `MARKETPLACE_JOBS` (bind `{ engine }`); allow it through any job allow-list in front of the queue. |
| **Hook** | OPTIONAL `order.onDispute(clientId, orderId, { kind: "opened" \| "settled", disputeId })`, after the commit: refresh the board, tell a person. A throw is logged. `publishChanged` is called either way. |
| **Read** | `engine.disputes({ clientId, settledSince })` for the board (the host's own shift start), `{ orderIds }` for an order. Draw `status` OPEN (with `expiresAt`'s countdown; past it, the host's "deadline gone" line and no answer), SENDING / ANSWERED (what was sent, `answer`, and "waiting on the marketplace"; `failure: ALREADY_ANSWERED` means another answer stood), SETTLED (`settlement.outcome`). A `failure` on an OPEN dispute is the last answer's refusal: say so beside the answer controls. |
| **Answer** | `engine.answerDispute({ clientId, disputeId, orderId, answer })` (pass the order the person acted on: a dispute of another order is NOT_FOUND before anything is claimed) with `{ kind: "ACCEPT" }`, `{ kind: "REJECT", reasonCode }` or `{ kind: "ALTERNATIVE", alternativeId, amountCents? , minutes? }`. Answers `queued` with the view, or `refused` with `NOT_FOUND`, `ALREADY_ANSWERED`, `EXPIRED`, `UNSUPPORTED`, `INVALID_REASON`, `INVALID_ALTERNATIVE`, `INVALID_AMOUNT` or `INVALID_MINUTES`. Gate it with `marketplace:decide`. |
| **Capability** | `engine.adapter(provider)?.capabilities.disputes` (iFood and, since FUT-7710, 99Food: §25 and §26). Offer Recusar only when `rejectReasons` is not empty, and Propor only when `alternatives` is not empty. |

## 16. iFood Logistics: the job that reports the store's courier (FUT-6166)

§14's wire client, driven by the engine. The host binds two ports and calls one method:

- **`logisticsCredentials(provider, environment)`** (engine port, OPTIONAL): the
  software's Logistics app, or null. It is a separate app from
  `appCredentials`. Absent or null: no Logistics step is ever sent (logged at info).
- **`order.logisticsDriver(clientId, orderId)`** (order port, OPTIONAL): the
  store's courier on the order, `{ name, phone, vehicle }`, or null. It is read
  before the run claims anything, only while ASSIGNED is still owed, and is never
  carried in the job's payload. Null or absent: the run is skipped, logged at
  info, and lets go of any claim it held (through the status table's
  `deleteMany`, which a Prisma delegate has; without it the claim waits for the
  sweep's give-up). Answer null once the host's undo of a
  dispatch took the courier off: that is the whole undo contract, since the
  engine asks the host nothing else before it sends a Logistics step.
- **`engine.informLogistics({ clientId, orderId, step, at })`**: one enqueue of
  `marketplace.outbound`, action `logistics`. It never throws. Steps:
  `ASSIGNED`, `GOING_TO_ORIGIN`, `ARRIVED_AT_ORIGIN`, `DISPATCHED`,
  `ARRIVED_AT_DESTINATION`.

The job runs only for an ACCEPTED order that the store carries
(`deliveredBy: MERCHANT`) with no standing cancellation request, and only on
an adapter with a `logistics` half (iFood). It sends every step not yet SENT,
in order, up to the one named. Each step has its own claim row,
`LOGISTICS_<STEP>`, in the status table. The table's `step` CHECK admits
those five values from migration `20261203200000_marketplace_status_logistics_steps`,
which the host takes in with `prisma:sync-partials` before it binds the job.
So a step is never sent twice, and a run waits while another run holds a
step's claim. A claim left SENDING is re-queued by the outbound sweep as a
`logistics` job up to its own step.

- While ASSIGNED is owed, the job reads the courier before it claims anything.
  No courier now is a skip, not a failure: pass the board's undo window as
  `delayMs`, and a dispatch undone inside it sends nothing, while a later
  dispatch (a new `at`) still does. Once ASSIGNED went, the later steps are sent
  without asking, so a host may clear the courier on a later move.
- A final refusal, an invalid driver or the last attempt marks the step FAILED and
  stops the chain: the marketplace would refuse a later step out of order.
- A 429, 5xx or timeout is retried.
- Nothing here touches the order.

## 17. iFood Logistics: the customer's delivery code (FUT-6167)

When the store's own courier carries an iFood order, iFood can ask the courier
for the code the customer reads in the iFood app before the order counts as
delivered (`DELIVERY_DROP_CODE_REQUESTED`, code `DDCR`). The engine has two
halves for it; a host binds neither and nothing changes.

- **`order.onDeliveryCodeRequested(clientId, orderId)`**, optional. The event
  normalizes as `deliveryCodeRequested: true`. For an ACCEPTED order the
  engine calls the hook, settles the event PROCESSED and publishes; the
  outcome is `{ kind: "deliveryCodeRequested", orderId }`. The hook must be
  idempotent (a redelivery calls it again). Before its order exists the event
  is deferred like any other; for an order in another state it is IGNORED.
  Store the request on the order, so the courier's close asks for the code.
- **`engine.verifyDeliveryCode({ clientId, orderId, code })`**, called in the
  courier's close request (the courier waits for it at the door, so it is
  never a job). It runs on the Logistics app's credentials (§16) and never
  throws. Its answer:
  - `VERIFIED`: close.
  - `WRONG_CODE`: iFood's 422, except the handshake refusal above (or a code
    that is no code at all). Say so and
    let the courier type it again.
  - `NOT_REQUESTED`: iFood's 412, no code was asked for this order. Close.
  - `UNAVAILABLE` with a reason: no such order, the store does not carry it, no
    Logistics app, iFood refused the check (an order the merchant never
    confirmed), or iFood did not answer. **Close anyway and tell the
    store**: a close is never refused because the marketplace is away.

The code itself is never logged, stored or put in an error.

## 18. iFood Shipping: an iFood courier for a delivery (FUT-5667, FUT-5666)

iFood's **Shipping** module ("Entrega Sob Demanda") puts an iFood courier on a
delivery the store would otherwise carry. The engine ships the wire client
only (`src/ifood/shipping*.ts`, exported from `./ifood`); when a call is made,
the job that makes it and what the store sees are the host's.

- **Which app.** Shipping is a module of the store's PDV (Delivery) app: the
  same credentials as the order calls, a linked store's grant included, with
  the `shipping` scope the store authorized. Never the Logistics app.
- **Two kinds of order.** On the platform (an iFood order the store carries):
  `ifoodShippingQuoteForOrder`, `ifoodRequestDriver`,
  `ifoodCancelRequestDriver` (free, only before a courier accepts). Off the
  platform (the store's own pedido): `ifoodShippingQuoteForAddress`,
  `ifoodShippingCreateOrder` (answers iFood's id and `trackingUrl`; tags the
  order with the host's `callKey`), `ifoodShippingOrderDetails` (reads an
  order back to match it on that key, below),
  `ifoodShippingCancellationReasons` (`not-cancellable` on iFood's 204,
  `already-cancelled` on its 400 saying the order is already cancelled: a
  cancel owed for that order is done) and
  `ifoodShippingCancel`, the address calls (`ifoodShippingConfirmAddress`,
  `ifoodShippingRequestAddressChange`, `ifoodShippingAcceptAddressChange`,
  `ifoodShippingDenyAddressChange`) and `ifoodShippingSafeDelivery`. Both kinds
  read `ifoodShippingTracking` (`notYet` before a courier is assigned).
- **Money in cents** both ways. A quote carries `netCents` (what the store
  pays) and `expiresAt`; an expired quote is refused here, never sent (the
  deprecated `createOrder` `replay` option skips that check, below).
- **Paid online only.** `ifoodShippingCreateOrder` never sends `payments`. A
  customer phone with its area code is required (10 or 11 digits, `55`
  optional; `invalid CUSTOMER_PHONE` otherwise) and goes as `type: CUSTOMER`.
- **Addresses are never cut.** A field past iFood's documented length (street,
  neighbourhood, city and complement 50, reference 70; city at least 2) is
  `invalid ADDRESS`. Only an item name is cut to 50. A change request needs no
  postal code and no street number.
- **Idempotency.** Every state-changing call takes the host's
  `idempotencyKey`, sent as `Idempotency-Key`. Make it stable for the logical
  operation (the pedido and the act), never per attempt.
- **Results.** `unavailable` carries iFood's code
  (`IFOOD_SHIPPING_ERROR_CODES`, anything else `UNKNOWN`) and whether the
  guides say to try later (`transient`). Three codes are measured, not
  documented, none of them transient. `OrderAlreadyHasRequestedDriver` is
  iFood's answer to any `requestDriver`, and to the order's quote, on an order
  that already has a driver request, whatever the key or the quote: iFood
  judges the order, not the key, so it says a request is held, not whose.
  `RequestDriverUnavailable` (`requestDriver`) and `OrderStatusInvalid` (the
  order's quote) refuse an order whose state takes no driver, such as a
  cancelled one. `retry`: nothing changed, ask again
  after `ifoodShippingRetryDelayMs(attempt)` (immediate, 1, 2, 4, 8 s plus
  jitter; null after the 5th): a read answered 408, 425, 429 or 5xx, a
  state-changing call answered 425, 429 or 503, a lost read or token grant.
  **`uncertain`**: a state-changing request left and may have been applied:
  no answer came back, or it was answered 408, 500, 502, 504 (any 5xx but
  503). Never retry it as a new request. A **create** is never sent again,
  under any key: iFood does not drop a duplicate create by its
  `Idempotency-Key` (its Shipping homologation guide names the key for cancel
  and confirm only, and QA measured every re-send of a create making a NEW
  order). Find the order it may have made as the next item says. Reasons are
  fixed strings: the host's HTTP error text is never carried.
- **A lost create is never sent again: tag it and match it (FUT-6962).**
  Shipping has no search and no list, and its events carry no reference of
  ours, so the create carries one:
  - **Tag.** Give every create a `callKey` (`IfoodShippingOrderInput.callKey`):
    the host's key for that one call, unique per call and never per attempt,
    1 to 20 (`IFOOD_SHIPPING_CALL_KEY_MAX`) letters, digits, `_`, `:`, `.` or
    `-`. It is sent as `additionalInfo.metadata.callKey`
    (`IFOOD_SHIPPING_CALL_KEY_FIELD`), the order's documented "informações de
    interesse próprio"; never as `metadata.quoteId`, which iFood does not
    document. A longer key is refused (`invalid CALL_KEY`), never cut.
  - **Match.** While a create is `uncertain`, a Shipping event naming an order
    id the host does not know is read with
    `ifoodShippingOrderDetails(ctx, orderId)` (`GET /order/v1.0/orders/{id}`,
    the ingest's read: a 401 renews the token once, a 404 is a `retry`, an
    answer naming another order is `refused`). It answers `metadata` exactly
    as iFood serves it, the `callKey` read from it (null when absent),
    `items[]` (`id`, `externalCode`) and `salesChannel` (`POS` off the
    platform). A `callKey` equal to the lost call's is that call's order.
  - **Cancel a duplicate.** A second order carrying the key of an order the
    host already holds is withdrawn with `ifoodShippingCancellationReasons`
    then `ifoodShippingCancel`, under an idempotency key of its own.
  - **`replay` is deprecated.** `{ replay: true }` still skips the quote's
    expiry check and nothing else, so existing callers compile, but a create
    is never re-sent: each send makes a new order, whatever the key. It is
    removed in the next major release.
- **Token.** A Shipping call renews a cached token within 5 minutes of its
  expiry (`IFOOD_SHIPPING_TOKEN_REFRESH_AHEAD_MS`, the Shipping homologation),
  and once on a 401. Shipping and the order calls share ONE token cache entry
  per app, so that early renewal also renews the token the order calls use,
  which the Order homologation says to renew only once expired (an open
  question to iFood).
- **Events.** `readIfoodShippingEvent(payload)` reads the Shipping events of
  the stream the engine already records and acknowledges (section 18.2): `REQUEST_DRIVER_*`,
  `DELIVERY_*`, the cancellation and address-change events, and the
  `ASSIGN_DRIVER` family through the courier reader. `salesChannel` is `POS`
  for an off-platform order, whose end reads as `DELIVERY_CONCLUDED` under any
  of iFood's names for it (`DELIVERY_CONCLUDED`, `CONCLUDED`, `CON`).
  `CANCELLATION_REQUEST_FAILED` carries iFood's reason code. The drop code is never read.

Not the engine's: the 8 s bound on a quote, the 30 s schedule of tracking,
logs kept 30 days and the alert after 5 polling failures in a row.

### 18.1 The calls on a store's connection (FUT-6430)

Every call above takes an `AdapterCallContext`, which only the engine can
build from a store's connection. `engine.shipping` opens it and binds the
calls:

```ts
import { IFOOD_SHIPPING } from "@12-apps/marketplace/ifood";

const shipping = await engine.shipping(clientId, provider, IFOOD_SHIPPING);
if (typeof shipping === "string") return skip(shipping); // why there are no calls
const quote = await shipping.quoteForAddress({ latitude, longitude });
```

- **The connection.** The same one the ingest uses for that marketplace: the
  store's own credentials, or the software's app with the store's linked
  grant, and the merchant id on the connection (`shipping.merchantId`, filled
  into `quoteForAddress` and `createOrder`). Nothing is stored or queued.
- **Why not, as a string.** `<provider> has no Shipping module`; `the
  Shipping module given is not <provider>'s` (pass the adapter's own module:
  any other object is refused, so no code outside the adapter is handed the
  credentials); `the store has no live <provider> connection` (none,
  archived, or no merchant id); `no credentials on file`; `credentials do not
  open: …`. Log it and skip: it is never a reason to retry at once.
- **`IfoodShippingCalls`**: `quoteForAddress(point)`,
  `quoteForOrder(externalOrderId)`, `requestDriver({ externalOrderId, quote,
  idempotencyKey })`, `cancelRequestDriver({ externalOrderId,
  idempotencyKey })`, `tracking(orderId)`, `createOrder(input,
  idempotencyKey, options?)` (`input.callKey`; `options.replay` is
  deprecated, see "A lost create is never sent again" above),
  `cancel(orderId, { code, reason }, idempotencyKey)`,
  `cancellationReasons(orderId)`, `orderDetails(orderId)` (its
  `pickupCode` is `delivery.pickupCode`, or null while iFood serves none,
  FUT-7398), `validatePickupCode(orderId, code)` (the courier port's check:
  `answered` with iFood's verdict, or a refusal; a 412 with an empty body is
  iFood's answer while no courier is assigned yet),
  `confirmAddress(orderId, key)`,
  `requestAddressChange(orderId, address, key, original?)`,
  `acceptAddressChange(orderId, key)`, `denyAddressChange(orderId, key)`,
  `safeDelivery(orderId)`. Each is the `ifoodShipping*` function of the same
  name, answers exactly what it answers, never throws, and reads the clock at
  its own call (an expired quote is refused then).
- **Open per job.** The bound calls keep the connection they opened; a
  re-link or a credential change is seen by the next `engine.shipping`.

### 18.2 Shipping events reach the host first (FUT-6431)

The engine polls nothing: Shipping events come in on the marketplace's
ordinary deliveries (the webhook, or a host's own poll through `deliver`),
with the same inbox, dedupe and acknowledgement. The adapter marks a Shipping
event (`NormalizedEvent.shipping`, iFood: whatever `readIfoodShippingEvent`
reads, the courier family and `CANCELLED` included) and the engine offers it
to the OPTIONAL port `shippingEvent(delivery)` before anything else, even
while the store's ingest is switched off (a store may use the courier without
selling on the marketplace), and again on the retry sweep's replay.

- `delivery`: `{ clientId, provider, eventId, eventType, externalOrderId,
  payload }`. Read it with `readIfoodShippingEvent(delivery.payload)`; filter
  `salesChannel` and route by `(provider, externalOrderId)` to your delivery.
- Answer `{ kind: "processed" }` (the inbox row is PROCESSED, the delivery
  outcome `shipping`), `{ kind: "ignored", reason }` (IGNORED: a late event for
  a run whose provider was cleared), `{ kind: "deferred", reason }` (left
  PENDING for the retry sweep: the create's answer is not committed yet), or
  `{ kind: "notMine" }`: no delivery of yours, and the engine processes the
  event as before (an iFood order's own `CANCELLED` still cancels it).
- A throw is a FAILED row. Absent port: nothing changes.
- **The end of an off-platform order (FUT-8992).** iFood may end the store's
  own delivery with the order's `CONCLUDED` (`CON`) instead of
  `DELIVERY_CONCLUDED`, or with both. Each is offered, and reads as
  `DELIVERY_CONCLUDED` with `salesChannel` `POS`; answer `ignored` for a run
  already delivered or cancelled. An order placed on iFood is as before: its
  `CONCLUDED` goes only through `order.onLifecycle`.
- **An end that states neither field is not read as an off-platform one.** Only
  `salesChannel` `POS` or `orderType` `OFF_PLATFORM` on the event says it: a
  `CONCLUDED` or `CON` with neither is a lifecycle event as before, and a
  `DELIVERY_CONCLUDED` with neither is offered with `salesChannel` null.

## 19. Catalogue publishing: an item's option groups (FUT-7395)

Additive. A host that leaves `CatalogueItem.optionGroups` out publishes as
before, and the stored option state stays as it is.

- **Asked for, not always read.** `catalogue.items` takes a third argument,
  `{ optionGroups?: boolean }`. Only the publish job passes `optionGroups:
  true`; a publish's check and a pulled menu leave it off. A host whose
  complements cost extra reads skips them when it is off, and may leave
  `optionGroups` out of the item then: nothing reads it there.
- **The shape.** `catalogue.items` may give each item `optionGroups: [{ ref,
  name, min, max, options: [{ ref, name, priceCents, available, imageUrl }] }]`.
  `ref`s are the host's stable ids, an option's unique within the item.
- **The codes.** iFood keeps external codes per merchant, and an option's `ref`
  is often a product the store also sells alone, whose item carries that id. So
  an option goes out as `<ref>-choice` (its `contextModifiers` too) and its
  product as `<ref>-option`, apart from an item's `<product id>` and its
  product's `<product id>-product`. iFood's orders carry `<ref>-choice` back as
  the option's external code. `priceCents` is
  what the option adds (0 for a free choice). `available: false` sends the
  option out of sale rather than leaving it out. `imageUrl` follows the item
  photo's rule (absolute, versioned). A group with no option is not sent.
- **The photo.** An option's photo is uploaded once per URL and reused. A
  refused one publishes the option without it, and the row's `warningCode` says
  IMAGE_TOO_LARGE / IMAGE_REFUSED (the item's own photo warning wins), so the
  host's existing photo copy covers it.
- **What was sent.** Each successful publish stores `sent_options` (JSONB) on
  the publication: per option `ref`, `{ imageRef, imageSourceUrl, priceCents,
  available }`. It is the engine's own column; a host never writes it.
- **The migration.** `20261218120000_marketplace_catalogue_sent_options` adds
  the nullable column. Take it in with `prisma:sync-partials` before the bump's
  code runs. The previous release never reads it.

## 20. The store's opening hours on a marketplace (FUT-7394)

An adapter that declares `openingHours` (`MarketplaceOpeningHoursAdapter`, iFood's
Merchant API `merchant/v1.0/merchants/{id}/opening-hours`) takes the store's week.

- **The port.** The host binds `ports.openingHours.week(clientId)`: the week the
  marketplace's customers order in (in the origin host, the delivery channel's),
  seven days Monday first, each a list of `{ open, close }` as `HH:MM`, `24:00`
  allowed as a close. `null` means the store has no week, and nothing is sent.
  The week is read when the job RUNS, so the last save always wins.
- **The mapping.** `openingShiftsOf(week)` turns it into the shifts a marketplace
  takes: a day's touching or overlapping spans are joined; a span past midnight
  is split into the next day (Sunday's into Monday); an all-day span (`00:00`-`24:00`
  or `open == close`) ends at 23:59, because iFood refuses a shift past 23:59
  (`400 InvalidOpeningHours`), an overnight shift, overlapping shifts and an empty
  list. Exceptions and holidays are not sent.
- **The send.** `engine.sendOpeningHours({ clientId, provider? })` records a
  `SENDING` row per connected marketplace that takes a week and queues
  `marketplace.opening-hours` (3 attempts, exponential backoff). Call it after
  every save of the week and after a store is linked. A queue that refuses is
  recorded `FAILED UNANSWERED` at once. The job ends `SENT`, `EMPTY` (no week),
  or `FAILED` with `REFUSED` (and the marketplace's words), `UNANSWERED` (also
  when the last attempt throws), `NOT_CONNECTED` or `WEEK_ALL_CLOSED` (the week
  is closed all seven days: nothing is sent, because a marketplace refuses an
  empty week and keeps its previous hours; the host says so and points to the
  pause); a newer ask makes an older run skip. Each change publishes
  the realtime hint. The local save never depends on it: when the marketplace
  refuses, it keeps the previous week.
- **The reads.** `engine.openingHoursState(clientId)` is the recorded state;
  `engine.readOpeningHours({ clientId, provider })` reads the marketplace live.
  iFood shows a PUT in its GET only about 1-2 minutes later (measured on its
  test merchant, 2026-12-18), so a screen compares with that in mind.
- **The routes and tools.** `GET …/marketplace/opening-hours`
  (`listMarketplaceOpeningHours`), `GET …/marketplace/opening-hours/live?provider=`
  (`readMarketplaceOpeningHours`) and `POST …/marketplace/opening-hours`
  (`sendMarketplaceOpeningHours`, `{ provider? }`), all `marketplace:manage`.
- **The migration.** `20261218180000_marketplace_opening_hours` creates
  `marketplace_opening_hours`, one row per store and marketplace. Take it in with
  `prisma:sync-partials` before the bump's code runs, and register the
  `opening-hours` blueprint with the other jobs.

## 21. Catalogue publishing: a change sent as only what changed (FUT-7396)

A push publication now keeps what its last publish sent for the item beyond
the prices (`sent_item`: name, description, category, photo URL and option
groups), so the engine can tell what changed since, and iFood takes a price or
an availability change as its PATCH (`/items/price`, `/options/price`,
`/options/status`), a name, photo or option-shape change through `PUT /items`
at the prices last sent and then the PATCHes.

- **The migration.** `20261219090000_marketplace_catalogue_sent_item` adds one
  nullable JSONB column, additive and replay-safe. Take it in with
  `prisma:sync-partials` before the bump's code runs. A row from before it
  compares only its price and options until its next publish keeps the rest.
- **The reads.** `engine.catalogueChanges({ clientId, productIds, providers? })`
  answers, per publication in a push marketplace's catalogue now, the
  `CatalogueChange`s the marketplace does not have yet (vocabulary: `price`,
  `name`, `description`, `category`, `photo`, `optionPrice`, `optionAvailable`,
  `optionName`, `optionPhoto`, `optionAdded`, `optionRemoved`, `groups`; the host
  words them). It reads the rows once and the host's items once, with their
  option groups. Each entry carries the publication's `status`
  (`PUBLISHING`, `PUBLISHED`, `FAILED`), so a host shows a send in flight. Empty:
  the marketplace shows the product as it is here.
- **The send.** `engine.publish` again on each publication that has a change
  (the host's own publish path, one batch): a product's page sends its own; an
  extra's page sends every product that offers it, so one tap updates the
  extra in all of them. Nothing is sent on a product's save: only `publish`
  sends, and on a live item the job sends only what changed.
- **The adapter.** `CatalogueItemOut` carries `sentItem`, `sentPriceCents` and
  `live` (all optional). A published result with no `image` and no `warning`
  touched no photo, and the stored warning stays.

## 22. When a marketplace says "wait" (FUT-7876)

An adapter that knows when a call may succeed puts `retryAfterMs` on its
`retry` answer. The engine puts it on the error the job throws, and
`@12-apps/jobs` starts that job's next attempt after it, when it is longer than
the job's own backoff and at most 2 minutes. 99Food's two token limits (30 s
and 2 minutes) are the only waits an adapter names today.

**Nothing to code**, and no migration. Both packages have to be raised:

| Raised | What happens |
|---|---|
| both | the next attempt waits as long as the marketplace said |
| only `@12-apps/marketplace` | the error carries a number nobody reads: the job's own backoff, as before |
| only `@12-apps/jobs` | the error carries no number: the job's own backoff, as before |

Neither half throws without the other. A host with its own queue reads
`retryAfterMs` from the error (a number of milliseconds, or absent).

**A wait never outlives the sweep.** A row still owed is queued again once it
is old enough, under another key. So the engine names a wait only when the
job's last attempt would still start before that age, counted from the row's
own date; otherwise the job keeps its own backoff.

| Job | Counted from | Age |
|---|---|---|
| `marketplace.fetch-order` | the event's arrival | 2 min |
| `marketplace.outbound`, confirm | the acceptance | 10 min |
| `marketplace.outbound`, cancellation | the request, and the wait also ends inside its answer window | 10 min |
| `marketplace.outbound`, status and courier steps | the step's claim | 10 min |
| `marketplace.catalogue`, `marketplace.availability`, `marketplace.categories` | the request | 10 min |
| `marketplace.dispute-answer` | the store's answer | 10 min |
| the pickup code, `marketplace.after-link`, `marketplace.acknowledge`, `marketplace.cancellation-reasons`, `marketplace.opening-hours` | not counted: the wait is passed on as it is | none |

**In an adapter of yours.** Answer `{ kind: "retry", reason, retryAfterMs }`
when the marketplace states the time. Leave `retryAfterMs` out when it does
not: a guess is worse than the backoff.

## 23. 99Food's order calls (FUT-7708)

The adapter now confirms, cancels and informs through 99Food's own calls (README,
"The order calls"). No migration and no new port. What a host sees change:

| what | before | now | what the host does |
|---|---|---|---|
| 99Food's reason codes | Open Delivery's eleven (`UNAVAILABLE_ITEM`, …) | 99Food's twelve, `"1010"` to `"1080"`; the item one is `"1010"` | drop any code written by hand; read `engine.reasons(provider)` and `suggestReason`. A copy pack of your own needs the twelve labels |
| `orderStates(…).cancellationReasons` of a 99Food order | always null | the reasons valid for that order: 1060, 1071 and 1072 only when the store delivers | show this list and fall back to `reasons(provider)` only on null, as step 5 of 12.4 asks |
| a refusal with a reason the order does not take | accepted | `INVALID_REASON`, with the codes that are valid | nothing new: the same problem as before |
| `asyncCancellationOutcome` | true | false: the job's answer confirms or fails the cancel | nothing; `onCancellationConfirmed` and `onCancellationFailed` are called as ever, earlier |
| `confirmTakesPreparationTime` | true | false | do not ask the preparation time for 99Food |
| `statusSteps` | READY, DISPATCHED, HANDED_OVER | READY, HANDED_OVER | keep calling `informStatus` for each step: the one 99Food does not take is skipped |
| `statusAfterConfirm` | absent | true: a step waits for the confirm | nothing |

A cancel still owed with an old code when the bump lands fails UNREACHABLE: the
code is no longer 99Food's. The adapters gained one optional function, `reasonApplies(code,
deliveredBy)`; an adapter of your own without it behaves as before.

## 24. What the order screen shows of a marketplace order (FUT-7747)

`createWebMarketplace(...).order` is the block the first host drew on its order
screen: the notice, the step after a refused cancel, the cancel dialog's
reasons, the list row's stage and the payment line. The order's own facts are
new rows of it. Every sentence takes the marketplace's name from the facts, so
a new marketplace needs no code on the screen.

**What the host passes.** One new required key, `order`; nothing has a default.
It breaks every call of `createWebMarketplace` that lacks it, a host that mounts
only the connections card included: pass it in the same change as the bump.

```ts
createWebMarketplace({
  // ...the connections card's config
  useCopy, // now also carries `order` (both packs do)
  order: {
    // The same words, outside a component: read on every call.
    readCopy: () => deviceCopy(MARKETPLACE_WEB_COPY).order,
    testIds: {
      notice: "order-marketplace-notice",
      open: "order-marketplace-open",
      reason: "order-cancel-marketplace-reason",
      facts: "order-marketplace-facts",
      note: "order-marketplace-note", // its text is `<note>-text`
      cutlery: "order-marketplace-cutlery",
      locator: "order-marketplace-locator",
      pickupCode: "order-marketplace-pickup-code",
    },
  },
});
```

The first three ids are the ones the first host's tests already read.

**What replaces what**, in the first host's `apps/admin/src/pages/orders/`:

| Before | Now |
|---|---|
| `useMarketplaceOrderCopy()` | `web.order.useCopy()` |
| `marketplaceOrderWords()` | the host's own `order.readCopy` |
| `marketplaceFacts(detail)` | `web.order.facts(detail)` |
| `<MarketplaceOrderNotice facts />` | `<web.order.Notice facts />` |
| `marketplaceStepAction(facts, kind, cancelHere)` | `web.order.stepAction(facts, kind, cancelHere)` |
| `<MarketplaceReasonSelect ... />` | `<web.order.ReasonSelect ... />` |
| `cancelBusy(...)`, `whileMarketplaceCancels(...)` | `web.order.cancelBusy(...)`, `web.order.whileCancels(...)` |
| `marketplaceCancelLabel(cancel)`, `marketplaceRowFacts(cancel)` | `web.order.cancelLabel(cancel)`, `web.order.rowFacts(cancel)` |
| `MarketplaceFactsWire`, `OrderMarketplaceWire`, `OrderMarketplaceFacts`, `MarketplaceOrderCopy` | the same names, from `@12-apps/marketplace/react` |
| nothing | `<web.order.Facts facts={detail.marketplace} />`, under the notice: the new rows |

**Files that go**: `detail-marketplace.ts`, `detail-marketplace-tender.ts`,
`marketplace-order-notes.tsx`, `marketplace-order-copy.pt-BR.ts`,
`marketplace-order-copy.en-US.ts`, `__tests__/detail-marketplace-tender.test.ts`,
and the last two `describe`s of `__tests__/marketplace-cancel-step.test.ts`
(the bar, the list row). Its first `describe` tests `next-step.ts` and stays.

**What stays the host's, and why**: its detail type (it extends the package's),
its action bar's menu entries (`whileCancels` takes any entry with a `label`),
the next step and its words, the cancel dialog (`order-cancel-marketplace.tsx`:
it also holds the store's own reason and the message to the buyer),
`marketplace-cancel-here.tsx` (its PIN and audit row; it is handed to
`stepAction`), and `use-marketplace-cancel-facts.ts` (the host's API).

**The rows.** Four optional fields of the facts, one row each. Absent, null or
blank draws no row, and a long value wraps whole.

| Field | Row (pt-BR) | From |
|---|---|---|
| `note` | "Observação do cliente", in the amber note block | `NormalizedMarketplaceOrder.note` |
| `needCutlery` | "Talheres: enviar" or "Talheres: não enviar" | `.needCutlery`; null is "did not say", so no row |
| `locator` | "Localizador: ..." | `.locator`; never part of the phone |
| `pickupCode` | "Código de retirada: ..." | see below |

- **No server sends them yet.** The first host's
  `apps/web/lib/marketplace/order-facts.ts` returns none of the four: until it
  does, `Facts` draws nothing and the screen is unchanged.
- **`NormalizedMarketplaceOrder.handoverCode` is not one of them, and the host
  never passes it**: the marketplace asks that no screen shows it. The block has
  no field, row or word for it, and a code sent to the browser anyway would be
  readable in the response. Keep it on the server.
- **`pickupCode`**: send it only for an order whose code the store may read.
  Where the store checks the code the courier says (§10, every iFood order
  today), leave it out: showing it would undo the check.
- **`note`**: leave it out when the host already draws the same note as the
  order's own, or it is on the screen twice.

## 25. 99Food's cancel requests, and an order changed in part (FUT-7710)

No migration. Three things arrive, and iFood, Rappi and Keeta behave as before.

**The customer's cancel requests are disputes.** `capabilities.disputes` is now true
for 99Food, so everything in §15 applies to it. What differs from iFood:

| | 99Food |
|---|---|
| The answers | ACCEPT, or REJECT with one of the dispute's `rejectReasons` (99Food lists four today). No alternatives, so no Propor |
| The time | 5 minutes from the request's arrival (`expiresAt`). An answer after it is `EXPIRED`, and one still queued is not sent |
| The end | 99Food does not announce it. The engine settles the dispute: on the answer 99Food took, or EXPIRED by the every-minute `marketplace.expire-acceptances` pass. `order.onDispute` hears `settled` as ever |
| The order | still moved by nothing but `orderCancel` |

A 99Food copy pack of your own needs two new keys: `refusalReasonLabels` and
`refusalWithoutReason`. A host that writes iFood's name in a sentence about a dispute must take it from the
dispute's own provider. An adapter of your own whose marketplace does not announce
the end states `disputes.announcesSettlement: false`.

**One new job: `marketplace.after-link`.** What a marketplace has to be told once a
store is connected (`{ clientId, provider }`, 6 tries, exponential backoff from
1 minute). It arrives with `MARKETPLACE_JOBS` (bind `{ engine }`): register it with
the other blueprints, and allow it through any job allow-list in front of the queue.
**Without it 99Food never sends a cancel request, and a category removal that
failed while the store was disconnected is not asked for again.**

- It is queued when a store is linked, when its credentials are saved, when its
  connection is switched on or unarchived, or when it names another store at the
  marketplace. Only for an adapter with `afterLink` (99Food's), and for a
  marketplace whose categories are removed on this host (iFood's, on a host with
  the category removal model), where it asks again for the removals that failed.
- The last failure is logged as an error and the store stays connected; nothing is
  shown to the store. Connecting it again asks again.
- **A store connected before the bump is not asked for.** Save its credentials
  again, or switch it off and on.

**One new optional hook: `order.onOrderChanged(clientId, orderId, order)`.** The
marketplace cancelled a part of an order. `order` is the whole order as it is now,
never a difference, with what the customer got back in `refundedCents`.

- Compare it with what you hold: **it may be called twice with the same order, and
  calls may arrive out of order**, an older reading after a newer one. Ignore a call
  whose `refundedCents` is lower than the one you hold. When it is equal to the one
  you hold, or none is stated, compare the quantities: a call with more of an item
  than you hold is the older one.
- A throw is retried, with the order read again.
- `refundedCents` stands beside `totalCents` and is not taken off it. 99Food's docs
  do not say whether its total already leaves the refund out: check the first real
  one before subtracting.
- It never means a cancelled order. With nothing left, or for an order that already
  ended here, it is not called: `onRefused` comes with the marketplace's own
  cancellation.
- Not bound: the event is recorded, 99Food is not asked, and the store still sees
  the whole order.
- An adapter of your own flags its event `orderChanged` and has `fetchOrder`.

## 26. 99Food's refund requests (FUT-7711)

No migration, no new job and no new port. A 99Food customer's request for a refund is
one more dispute (§15), answered as §25's cancel requests are.

| | A request to cancel (§25) | A request for a refund |
|---|---|---|
| The time | 5 minutes | 24 hours from its arrival (`expiresAt`) |
| Silence | 99Food refuses it: `timeoutAction` `REJECT_CANCELLATION` | 99Food **agrees** to it: `timeoutAction` `ACCEPT_CANCELLATION` |
| `disputeId` | 99Food's `apply_id` | `refund:<apply_id>`: pass it back as it came |
| `evidenceUrls` | none | the customer's photos, https alone |
| The amount and the items | not stated | not stated: show neither, and do not call it a full refund |

- **A 99Food copy pack of your own needs one new key: `refundReasonLabels`**, a label
  for each of 99Food's eight reasons (430001 to 430008). A host that calls
  `normalizeNinetyNineFoodEvent` itself passes it too.
- Both kinds may be open on one order at once, as two disputes.
- Word an EXPIRED dispute by its `timeoutAction`: for a refund, 99Food agreed. Not
  when the row has a `failure`: the store may have refused in time and the reply was
  lost, so nobody knows which answer stands.
- Agreeing moves nothing here: the order, its stock and its money stay as they are. If
  99Food then cancels the order, its own `orderCancel` does that.
- **A store connected before the bump is asked for cancel requests alone.** Save its
  credentials again, or switch it off and on.

An adapter of your own whose marketplace wants a reason's text back, and not only its
code, keeps it as the reason's optional `text`: the engine hands it over as the
refusal's `reasonText`, and a host never sees it.

## 27. A category renamed in place (FUT-7684)

A category the store renames is renamed on the marketplace too, by the id already
stored for it. Before, its next publish found or created a second category under the
new name and left the old one behind. Optional: a host that does not bind the port
below keeps that behaviour.

- **The port.** `ports.categories.list(clientId)` answers the store's live categories,
  `{ id, name }`, in the menu's order, with archived and deleted ones left out. `id` is
  the `hostCategoryId` its items state (§5). The job reads it when it sends, so the
  name that goes out is the store's name then.
- **The models.** The delegate `marketplaceCatalogueCategorySync`, and `findMany` on
  `marketplaceCatalogueCategory`. Without either, the port does nothing.
- **The send.** Call `engine.syncCategories({ clientId, provider? })` after EVERY
  rename: once the port is bound, a publish to a marketplace that can rename no longer
  moves an item to a category of the new name. Each connected marketplace answers
  `queued`, `not-queued` (recorded, and the sweep queues it again), `not-connected`
  (credentials or the merchant id are missing) or `unsupported` (its adapter cannot rename
  a category, or it pulls the menu): there a renamed category works as before. A
  connection that is off or archived is not in the answer.
- **What the engine asks for by itself.** A connection that comes on (linked, its
  merchant chosen, switched on, unarchived) and a publish that meets a category whose
  name on the marketplace is not the store's each ask for the sync, through the same job
  and state. This closes what a rename could not send; it does not replace the call.
- **The job.** `marketplace.categories` (3 attempts, exponential backoff). Register its
  blueprint with the other jobs, and add it to any list of allowed jobs your `enqueue`
  port keeps. An ask with no answer is queued again by `marketplace.outbound-sweep`
  after 10 minutes and is `FAILED UNANSWERED` after 24 hours. A newer ask replaces an
  older one.
- **The state.** `engine.categorySyncState(clientId)` is the last ask per marketplace:
  `SENDING`, `SENT` or `FAILED`, with `failureCode` `REFUSED` (the marketplace's words
  are in `failureDetail`), `UNANSWERED`, `NOT_CONNECTED` or `CREDENTIALS`. Each change
  publishes the realtime hint. No route is added.
- **A refusal creates nothing.** The category keeps its old name on the marketplace, and
  the next ask tries again. iFood took a rename by a direct call on its test merchant
  (README, "iFood"), and the sync itself has not run end to end there yet, so show a
  FAILED state to the store.
- **What a rename no longer does.** The items of a renamed category are not listed by
  `engine.catalogueChanges` for its name, and a publish does not send them again for it,
  while the sync is `SENDING` and once the marketplace took the name. After a refusal, a
  sync with no answer, or where nothing was asked (the connection was off, or the port
  bound later), they are listed, from the name the marketplace has, also when the store
  went back to the name they were sent under. That `from` is `""` when the name is the
  store's but the marketplace never answered to a rename: word it as not known. The list
  takes one read of the category rows, whatever the number of products, and one of the asks
  when a name is not confirmed or an item kept no category id.
- **Items an older release sent.** They kept no marketplace category id, only its name, and
  the sync writes nothing on them. `engine.catalogueChanges` lists for them all it lists
  without the port: a rename shows, from the old name, until the item's next publish sends it
  whole and keeps the id. It lists one change more. The item may be in a category a rename
  took this name off, while another category has the name now: then it is listed from what
  that category is called now, `""` when its row is gone. That can be one change too many,
  when two categories gave up the same name; it ends with the same publish.
- **Keep the ask row.** `freedNames` on it holds each name a rename took off a category,
  with the category's marketplace id, written before the rename goes out. The rule above
  reads it. The engine only adds to it and never deletes the row, and neither unlinking nor
  switching off does. Delete it only together with the store's publications.
- **What a refusal costs.** While the marketplace refuses the name, each publish of an
  item in that category sends the item whole and asks for the sync once more.
- **Rows with no host category.** Where a category row stored by name alone shares its
  marketplace category with one of the store's, renaming that one is not done in place:
  its next publish finds or creates a second category, as without the port.
- **Two categories sharing one id.** An older version could store one marketplace
  category's id for two of the store's. Neither is renamed on the marketplace; the renamed
  one lets go of the id, and its next publish finds or creates one of its own.
- **The migration.** `20261222120000_marketplace_catalogue_category_syncs` creates
  `marketplace_catalogue_category_syncs`, one row per store and marketplace, and adds the
  nullable `rename_sent_at` to `marketplace_catalogue_categories`. Additive, replay-safe.
  Take it in with `prisma:sync-partials`. It must have RUN before the port is bound: from
  then on a publish and `engine.catalogueChanges` read both, and fail without them.
  Without the port neither is read.

### The menu's order (FUT-7686)

Optional, on top of the above. `ports.categories.order(clientId)` answers the order the
marketplaces should show the categories in, as one flat list; a menu with levels flattens
it itself. An entry is a category's host id, or `{ uncategorised: name }` for the items with
no category, `name` being the `categoryName` they are published under. A category left out
keeps the place it has.

- **The send.** Call `engine.syncCategories` after every reorder, and after a category is
  restored. A publish that finds or creates a category with a host id asks by itself; one
  under `{ uncategorised }` does not. The order is read when the job runs, so the last one
  saved wins.
- **A store already connected.** Binding `order` sends nothing by itself: its menu is
  ordered at its next ask (a reorder, a restore, a connection coming on, or such a
  publish). Call `engine.syncCategories` once per connected store to order it at once.
- **The read back.** iFood's category list can be behind a write (measured on the test
  merchant, 2026-12-25: 6 of 15 creates and moves showed on the next read about 1.1 to 1.4 s
  later, not on the first; 3 of 3 deletes showed at once). So a pass waits 3 s and reads
  again before it is `SENT`, even when the first read owed nothing. It sends what still
  differs, up to 3 times, and then leaves the send to the job's retry. A category that no
  whole list shows after 3 waits is taken as deleted on the marketplace: its stored id is
  forgotten, and its next publish finds or creates it. The wait is
  `ports.clock.sleep?(ms)`, else a timer; it holds the job's worker for 3 to 9 s.
- **The state.** It is the same ask: a refused move is `FAILED REFUSED` with the
  marketplace's words, the other moves having gone out; the same call asks again. A run
  that did the order answers `moved` next to `renamed`.
- **What is not ordered.** A category under removal, one the marketplace does not have, and
  one stored by name alone (items an older release sent, until they are published again).
- **What is written.** Only the store's own categories, and only those whose position
  differs from the marketplace's list. No migration.
- **An interrupted send** can leave two categories on one position until the retry, which
  may then move one of the store's past a category made on the portal.
- **Not measured.** iFood's list follows the order; whether its app shows customers that
  order has not been checked.
- **An adapter of your own** offers `catalogue.categoryPositions(ctx)`, every category of
  the store with its position (`null` when it states none), and
  `catalogue.moveCategory(ctx, externalId, position)`. With either missing, nothing is read
  or moved there.

**An adapter of your own.** `catalogue.updateCategory(ctx, externalId, { name })` changes
one category by its id and answers `accepted`, `retry`, `refused`, or `gone` when the
marketplace no longer has it. Leave it out when the marketplace cannot. One that calls
`ctx.category(name, resolve)` is now handed the ids other categories of the store hold,
`resolve(held)`: never adopt one of them by its name.

## 28. A deleted category leaves the marketplace (FUT-7685)

OPTIONAL, on top of section 27: a category the store archives or deletes is taken off iFood,
its products moved first, and a restore brings it back. Unbound, everything is as before.

**Do not bind the model in production before this removal ran end to end on the iFood test
merchant.** Only the DELETE of an empty category was tried there, by a direct call (2026-12-24:
200, then 404 on its items). What it does to the items is from iFood's API reference.

- **What to bind.** Section 27's `categories` port and models, and the
  `marketplaceCatalogueCategoryRemoval` model (`prisma:sync-partials`; the migration
  `20261224120000_marketplace_catalogue_category_removals` is additive and replay-safe, and
  must have RUN before the model is bound). The `marketplace.categories` job runs it and
  the outbound sweep picks up what is owed: no new job.
- **The asks.** `engine.removeCategory({ clientId, hostCategoryId })` on an archive or a
  delete, and again before a purge; `engine.restoreCategory(...)` on a restore. Both only
  record and queue. Asking again is how a store retries a failure.
- **Call them AFTER your change is committed**, with `categories.list` no longer listing the
  category and `catalogue.items` already stating each product's new category (none, for
  "Outros"). While the port still lists the category, the removal turns into a restore.
  While a product still states it, its publish waits, and after a day the removal is
  FAILED, `UNANSWERED`.
- **What happens, in order.** The products on sale there are published to their new
  category; once the category's item list is read empty, three minutes at least go by; it is
  deleted if the list is empty again then. An item seen in it starts the wait again, and a
  list that cannot be read or understood is never taken as empty: only a 200 with exactly
  the measured keys, for the category asked, counts, so a new key in iFood's answer stops
  removals (`ITEMS_UNREADABLE`) until the engine knows it. The engine never changes a
  category's status: iFood may apply that to its items, and put paused ones back on sale.
- **What nothing can stop.** iFood deletes a category's items with it, and nothing undoes
  that. The list is read right before the delete, and still an item made or moved into the
  category on iFood's portal is lost with it when it comes in:
  - some seconds BEFORE that last reading, because iFood's reads lag its writes by that much;
  - between the reading and the delete: normally an instant, longer when a new token is
    needed, and minutes if the process stalls right there.

  And a delete that got no answer may be applied by iFood late: after a restore that still
  read the category as there, it takes the category and the products brought back to it.
- **The move is an ordinary publish**, so it also sends whatever else the store changed on
  that product and had not sent. Tell the store, or send those first.
- **What stays, and why** (`keptCode` in `engine.categoryRemovals(clientId)`, for the screen
  to word): `ITEMS_LEFT`, it holds only paused items, so it stays as it was, and they
  stay paused; `ITEMS_ON_SALE`, it holds an item made on the marketplace's
  portal, so it is left on sale; `SHARED`, another of the store's categories has the same
  marketplace category.
- **A failure** has a `failureCode` and the marketplace's words in `failureDetail`; your own
  delete stands. `ITEMS_NOT_MOVED`: a product on sale there could not be moved, so the
  category is left on sale.
- **A publish on its way** that lands in the category after the ask is published again, to
  the product's category of that moment.
- **A withdraw still being confirmed** (`engine.withdraw` above) holds the removal: it waits until iFood
  shows the product off, and the category then stays with the paused product
  (`ITEMS_LEFT`). If the withdraw fails with the product on sale, the removal is FAILED,
  `ITEMS_NOT_MOVED`. A product put back on sale meanwhile goes to its new category. A
  withdraw whose category is gone from iFood is done once the whole menu shows the product
  nowhere on sale.
- **A new category of the same name** as one that stayed gets a marketplace category of its
  own while the old one's row is in `marketplace_catalogue_categories`; it adopts the old
  one only once a purge took that row.
- **Keep the record.** It has no foreign key, so a purge does not take it; delete it only
  with the store's publications. Linking the connection to another merchant before a removal
  ends leaves the category on the old one.

**An adapter of your own** offers `categoryItems` (paused items too; `refused`, never an
empty list, for an answer it does not understand) and `deleteCategory`, both or none.
