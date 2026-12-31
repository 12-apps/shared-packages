# @12-apps/marketplace

One integration engine for every marketplace a store sells through. Each
marketplace is an **adapter** on that engine, shipped inside this package at
its own subpath (`@12-apps/marketplace/ifood`, `@12-apps/marketplace/99food`,
`@12-apps/marketplace/keeta`, `@12-apps/marketplace/rappi`).

```ts
import { createMarketplaceEngine } from "@12-apps/marketplace";
import { createIfoodAdapter } from "@12-apps/marketplace/ifood";
import { IFOOD_ADAPTER_COPY_PT_BR } from "@12-apps/marketplace/ifood/pt-BR";

const engine = createMarketplaceEngine({
  ...hostPorts, // db, order, secrets, http, enqueue, clock, logger, publishChanged, the three numbers
  adapters: [createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_PT_BR })],
});
```

Adoption contract, every host port and the wiring: **[ADOPTING.md](./ADOPTING.md)**.
Why it is shaped this way: the decision record
[`docs/marketplace/decisions/0001-one-engine-an-adapter-per-marketplace.md`](../../docs/marketplace/decisions/0001-one-engine-an-adapter-per-marketplace.md).

## The owner's two rules

1. "The integration engine must be the same for all integrations: iFood, Rappi,
   99. Only an adapter is made for each one, to connect to the base engine."
2. "This base engine must be a separate lib that implements the wiring package."

Engine and adapters share one version. No provider-specific branch exists
anywhere outside an adapter and its registration: the engine dispatches every
provider decision through the adapter registry, and a suite registers a fake
second marketplace and drives ingest, confirm and cancel without touching
engine code (`src/__tests__/second-adapter.test.ts`).

## What the engine holds

| part | what it does |
|---|---|
| **Canonical types** | `NormalizedEvent`, `NormalizedMarketplaceOrder`: what every adapter normalizes into. Poorer than any marketplace's payload on purpose; the raw payload stays in the inbox row. |
| **Inbox** | Every delivery recorded before it is processed, deduped on `(provider, eventId)`. A redelivery is a DB-level no-op; a crash mid-ingest leaves a PENDING row the sweep retries. |
| **Pipeline** | normalize → inbox → ingest / cancel / cancellation-refused / ignore. Never throws. |
| **Ingest** | Idempotent on `(provider, externalOrderId)`. Unmapped SKUs are rows on the attention list, never a rejection. The deadline is stamped at ingest; auto-accept is born accepted in one write and queues the confirm, unless the host's optional `order.mayAutoAccept` declines it, and then the order lands AWAITING as if auto-accept were off. |
| **Acceptance clock** | `AWAITING → ACCEPTED | REJECTED | EXPIRED`, every transition predicated on the current state. The sweep never touches an accepted order. |
| **Decisions** | Many at once, all-or-nothing: accept (with the person's admission and a preparation time), or refuse with a reason code validated against the adapter's own list and, for a reason that needs them, the order's offending SKUs. The host admits each decision inside the claim's transaction (`order.admit`: the stock ask, the draw). For a host that binds `onCancellationConfirmed`, the store's refusal or cancel is a REQUEST: only the request moves, the order stays as it was until the marketplace answers, and the host hears the answer through the optional `onCancellationConfirmed` / `onCancellationFailed` (REFUSED or TIMEOUT). `suggestReason` preselects the item-unavailable reason when the host says stock is short. |
| **SKU map** | External SKU → host catalog id, every SKU ever seen a row; mapping checks the id is the tenant's. A link may name ONE variation of that id (`variationId`): the host's optional `order.catalogHasVariation` checks it belongs, and ingest hands it on the line as `variationRef` beside `subjectRef`. Without a variation the SKU maps to the item alone, as before; a host that binds `order.resolveLinkTarget` has an id that is itself a variation stored as its item + that variation, on every link write (FUT-6258). |
| **Integration settings** | Enabled, environment, merchant id, auto-accept, acknowledgement window; credentials sealed as one blob by the host's secrets port, never returned. A connection is archived (reversible, audited), never deleted. |
| **Outbound engine** | The `marketplace.outbound` job: confirm after accept (with the preparation time where the marketplace takes one), cancellation request with the stored reason code and SKUs. 2xx done; a 4xx other than 408/425/429 refused and final; anything else retried until the last attempt, which ends FAILED whatever went wrong. A marketplace that says how long to wait is heard: the next attempt waits that long (see [ADOPTING.md §22](./ADOPTING.md#22-when-a-marketplace-says-wait-fut-7876)). Stamps `confirmed_at`, `confirm_failed_at`, `cancellation_status` (PENDING, REQUESTED, CONFIRMED, FAILED). Idempotent by the row. Queued BEFORE the host's half runs, and the `marketplace.outbound-sweep` job re-queues every call still owed, so nothing is lost. The same sweep fails a request still waiting (never delivered, or delivered and unanswered) as TIMEOUT once past its answer window, and its retries stop (the adapter's `cancellationAnswerWindowMs`, or the engine's `cancellationWindowMs`), so no request waits forever. |
| **Order fetch** | For a marketplace whose events name an order without carrying it (Open Delivery's `CREATED`, iFood's `PLACED`, a 99Food `orderNew` without its order, FUT-5800), the adapter marks the event `orderToFetch`: the webhook records it PENDING and queues `marketplace.fetch-order`, which calls the adapter's `fetchOrder` and ingests through the same ingest path. No request calls out; the reconciliation sweep re-queues a row still owed, and a host that holds the job holds every fetch. A fetch our credentials are refused on (an `own` 4xx) is not retried by the queue and stamps the connection FAILED. Contract: [ADOPTING.md §11](./ADOPTING.md#11-ifood-the-order-fetched-after-placed-fut-5800). |
| **Inbound outcomes** | A marketplace CANCELLED confirms a pending request; CANCELLATION_REQUEST_FAILED marks it FAILED; CONFIRMED is terminal. |
| **Catalogue publishing** | A store turns a product ON or OFF per connected marketplace, with an optional price for that marketplace. One row per (store, marketplace, product): PUBLISHING → PUBLISHED, WITHDRAWING → WITHDRAWN, FAILED with a failure code (and the marketplace's own words for a refusal). The `marketplace.catalogue` job makes the call; the sweep re-queues what is owed. Push or pull is the adapter's. See [Catalogue publishing](#catalogue-publishing). |
| **Adapter port** | `MarketplaceAdapter`: `normalize`, `readSignature`, `verifySignature`, `cancellationReasons`, `confirm`, `requestCancellation`, `appLink`, `capabilities`, and the optional `fetchOrder`, `catalogue` and `catalogueReader`. |

## Subpaths

| export | what |
|---|---|
| `@12-apps/marketplace` | the engine, the adapter port and registry, every type |
| `@12-apps/marketplace/ifood` | `createIfoodAdapter({ copy })` |
| `@12-apps/marketplace/ifood/pt-BR`, `/en-US` | the iFood adapter's copy packs (reason labels, "no street number") |
| `@12-apps/marketplace/99food` | `createNinetyNineFoodAdapter({ copy, pauseByStoreSwitch?, logger? })`, provider `NINETY_NINE_FOOD`; the Open Platform client (`ninetyNineFoodCall`, `ninetyNineFoodSignedCall`) and the per-store token (`ninetyNineFoodStoreToken`, `ninetyNineFoodStoreCall`) |
| `@12-apps/marketplace/99food/pt-BR`, `/en-US` | the 99Food adapter's copy packs |
| `@12-apps/marketplace/keeta` | `createKeetaAdapter({ copy, apiBaseUrl?, portalUrl?, pauseByStoreSwitch? })`, provider `KEETA`, on Open Delivery; `createKeetaAuthorization()` for the self-serve merchant authorization |
| `@12-apps/marketplace/keeta/pt-BR`, `/en-US` | the Keeta adapter's copy packs |
| `@12-apps/marketplace/rappi` | `createRappiAdapter({ copy, apiBaseUrl, tokenUrl, portalUrl, amountUnit })`, provider `RAPPI` |
| `@12-apps/marketplace/rappi/pt-BR`, `/en-US` | the Rappi adapter's copy packs |
| `@12-apps/marketplace/server` | `createApiMarketplace` (route descriptors), `MARKETPLACE_JOBS`, `MARKETPLACE_MCP_TOOLS` (six: a read and a bulk write per entity), `MARKETPLACE_PERMISSIONS`, the strict Zod inputs |
| `@12-apps/marketplace/server/pt-BR`, `/en-US` | the routes' copy packs |
| `@12-apps/marketplace/hono` | `marketplaceRouter(config)` — the routes as one Hono router (`hono` is an optional peer) |
| `@12-apps/marketplace/react` | `createWebMarketplace({ providers, useCopy, api, useNotify, Frame, reportError, order })` → `{ ConnectionsCard, useDisconnect, ProviderMark, providerName, order }`, and `MARKETPLACE_WEB_COPY` (both packs by locale): one row per configured provider, the ⋮ menu (Editar conexão or Reconectar, Desconectar), and Desconectar that archives at once and offers Desfazer. `order` is what an order screen shows of a marketplace order: the notice, the fact rows (note, cutlery, locator, pickup code), the cancel states and reasons, and the payment line ([ADOPTING §24](./ADOPTING.md)). Built only from `@12-apps/ui`. The same entry serves a React Native app: `./react` and `./manifest/web` carry a `react-native` condition, read by Metro, with the same names and types, and only `src/react/platform.native.tsx` differs (opening the marketplace, copying the address, the elements a text is). `@12-apps/ui` (6.189.0 or later), `react` and `react-dom` (`react-native` on a device) are optional peers: a host that imports `./react` installs them, and a server-only host installs none of them |
| `@12-apps/marketplace/react/pt-BR`, `/en-US` | the web half's copy packs, one locale each |
| `@12-apps/marketplace/manifest`, `/manifest/server`, `/manifest/web` | the wiring manifests (`web`: `surface` is `createWebMarketplace`) |
| `prisma/marketplace.prisma`, `prisma/migrations/*` | the partial (no host table named) and its replay-safe migration |

## Catalogue publishing

FUT-4768, approved by the owner on 2026-11-12: from a product's page the store
turns the product ON (in that marketplace's catalogue) or OFF (removed) per
connected marketplace, with an optional price for that marketplace that
defaults to the store's and never changes it. What goes out: name, photo,
description, category and the price, and the item's option groups when the
host states them (FUT-7395, `ADOPTING.md` §19). The states a host shows: in the
catalogue, "sending…", and refused with the marketplace's reason and a retry.
Why the engine now does this at all: the decision record
[`docs/marketplace/decisions/draft-the-engine-publishes-catalogues.md`](../../docs/marketplace/decisions/draft-the-engine-publishes-catalogues.md).

```ts
engine.catalogueMode(provider);                                  // "push" | "pull" | null (cannot be published to)
await engine.publish({ clientId, provider, productId, priceCents }); // priceCents: absent keeps, null = the store's price
await engine.withdraw({ clientId, provider, productId });
await engine.catalogueState({ clientId, productIds: [productId] });  // every marketplace, one read
await engine.catalogueChanges({ clientId, productIds });           // what each push publication does not have yet (FUT-7396)
await engine.catalogueDocument({ clientId, provider, options: { menuName, currency } }); // pull only: what the host serves
```

| part | what it does |
|---|---|
| **The row** | `marketplace_catalogue_publications`, one per (store, marketplace, product): `status`, the marketplace price (`price_cents`, NULL = the store's), the price last sent, the marketplace's id for the item, the failed action, its code and the marketplace's own words, and when each thing happened. `product_id` is opaque: no host table is read. |
| **States** | `publish` → PUBLISHING → (job) PUBLISHED; `withdraw` → WITHDRAWING → (job) WITHDRAWN; a final refusal, or the last attempt, → FAILED with `failedAction` (PUBLISH / WITHDRAW) and a `failureCode` the host words (REFUSED, UNAVAILABLE, TIMEOUT, NOT_CONNECTED, CREDENTIALS, PRODUCT_GONE, UNSUPPORTED, INTERNAL); `failureReason` carries the marketplace's own words for a REFUSED only, never an engine or internal message. A withdraw the marketplace took and never showed ends FAILED with TIMEOUT. `publish` or `withdraw` again from FAILED is the retry. |
| **Idempotency** | A run acts only while the row still asks for its action at the instant it read (`requested_at`). A double tap while on its way keeps the same ask and the same dedupe key. The store's last tap wins: a withdraw while publishing makes the publish run call nobody, a publish that LANDS after the withdraw is withdrawn again, and a withdraw that lands after the product was switched back on is followed by the publish again. A withdraw is sent even after a failed publish (an answer lost after the item landed), and a withdraw of an item the marketplace does not have is done; only a connection archived or removed since ends WITHDRAWN at once, with nobody to tell. |
| **The host's product** | Read through the host's `catalogue.items(clientId, productIds)` port when the job sends it, so what goes out is the product as it is then; `catalogue.image(url)` hands over a photo's bytes for a marketplace that takes an upload. |
| **SKU map** | A publish that succeeds maps the SKU the marketplace's orders will carry for the item (the adapter's `sku`, else the product id sent as its external code) to the product, so those orders arrive mapped rather than on the attention list; only when the SKU is not mapped yet, so a store's own mapping of it is never undone. A withdraw keeps the map: an order placed before it still maps. |
| **Categories** | A push marketplace's category id is found or created by name ONCE per (connection, host category) and stored (`marketplace_catalogue_categories`): keyed by the host's category id when the item states `hostCategoryId` (the host's foreign key ON DELETE CASCADE drops it with the category, so a category re-created under the same name is found or created again, FUT-7680), by name otherwise; a renamed category is found or created under its new name, unless the host binds `categories` (next row). The first publish to need a new one claims its creation; a second one meanwhile is retried by the job and then reuses the stored id, so switching on several products of a new category at once creates it once. A claim is released whatever its publish met (a timeout included), and only by its own holder; one left by a dead publish is taken over after 3 minutes, well above three slow calls, so a live holder on a slow call keeps it. A publish that only waited stays PUBLISHING, and the sweep re-queues it after 10 minutes. |
| **Category names** | OPTIONAL (FUT-7684). With the host's `categories` port and the `marketplaceCatalogueCategorySync` model bound, `engine.syncCategories` renames a category IN PLACE, by its stored id, on every marketplace whose adapter has `catalogue.updateCategory` (iFood). There, a publish keeps the renamed category's id, and a new category never adopts by name one that another category of the store holds. The stored name is the one the marketplace answered to; a rename with no answer yet is marked (`rename_sent_at`) and sent again. A connection that comes on, or a publish that meets a name that is behind, asks by itself. The sync never creates one: a refusal is FAILED with the marketplace's own words. See ADOPTING §27. |
| **Category order** | OPTIONAL (FUT-7686). With the category sync bound and the host's `categories.order`, the same job sets the menu's order on every marketplace whose adapter has `catalogue.categoryPositions` and `catalogue.moveCategory` (iFood). The store's own categories are dealt the positions they already hold, so a category made on the portal is never written and keeps its place; only what differs from the marketplace's list is sent, and the send is `SENT` only after a later read, 3 s on, still owes nothing. Nothing is stored. A position the store's categories share or lack is made up with the next free numbers, which can move one of them past a portal category. See ADOPTING §27. |
| **Category removal** | OPTIONAL (FUT-7685). With the `marketplaceCatalogueCategoryRemoval` model bound too, `engine.removeCategory` takes a category the store deleted off every marketplace whose adapter can (iFood): its products on sale are published to their new category, then it is deleted, only on an item list read, understood and empty twice, three minutes apart at least, and once more right before. An item that comes in on the portal around that last reading is lost with it, and a delete iFood applies late can undo a restore. Not to be bound in production before this removal ran end to end on the test merchant. Its status is never changed. `engine.restoreCategory` cancels or undoes it, `engine.categoryRemovals` says where each one stands and why one stayed. See ADOPTING §28. |
| **Push** | `catalogue.publishItem` / `withdrawItem`: the adapter writes ONE item. The engine hands it a stable reference (the row's id), so an adapter that must invent the marketplace's id derives it (`stableUuid`) and a retry never creates a second item. |
| **Withdraw, read back** | iFood answers 200 to a pause of an item it does not have, so its adapter reads the menu back and the row is WITHDRAWN only when that read shows the item off. The read is the category the item was last sent into; when that category does not list the item's own id, it is the whole menu. Off means the item is `UNAVAILABLE`, or absent from the whole menu, and no item with the same external code is on sale in what was read. Until then the adapter answers a `retry` marked `unconfirmed`. The wait is in the queue, never in a worker: the job's 3 attempts (about 0, 10 and 30 s) each repeat the pause and the read. Still on sale, or unreadable, on the last one: FAILED / WITHDRAW / `TIMEOUT`, and `withdraw` again retries. A product put back on sale meanwhile is published again. A category iFood no longer has (404) proves nothing by itself: the whole menu is read, and the item counts as withdrawn when it is nowhere on sale in it. A removal of the category waits for the withdraw (FUT-7685). A pull marketplace has nothing to read back. Limits: (1) with the item listed off in its category, another item with the same external code on sale in ANOTHER category is not seen, and the row is WITHDRAWN: iFood keeps an external code unique per merchant (409 when reused), and looking would cost the whole menu on every withdraw; (2) one entry the reader cannot read, in the category or in the menu when that is what is read, leaves the read not whole, so a withdraw there ends FAILED / `TIMEOUT` for as long as the entry stays. |
| **Pull** | `catalogue.menuDocument` builds the marketplace's menu document from every item ON (PUBLISHING or PUBLISHED, and one published before, not withdrawn since, whose re-publish FAILED, kept at the price last sent until it is withdrawn); the host serves it. `notifyMenuChanged` tells the marketplace to read it again; PUBLISHED / WITHDRAWN once it took the notice. |
| **Changes** | A push publish keeps what it sent: the price (`sent_price_cents`), each option's price, availability and photo (`sent_options`, FUT-7395), and the item's name, description, category, photo URL and option groups (`sent_item`, FUT-7396). `catalogueChanges` (exported, pure) compares the host's item at the marketplace's price with them; `engine.catalogueChanges` answers it per live push publication, with its status, in two reads (with the category sync bound, one more for the category rows, and one for the asks when a name is not confirmed or an item kept no category id), for the host to list what the marketplace does not have yet; the store's send is `publish` again on each publication with a change (the job sends only what changed), so an edit is sent when the store says so, not on save. The adapter hands the job's item `sentItem`, `sentPriceCents` and `live` and may send only what changed. |
| **Sweep** | The `marketplace.outbound-sweep` pass re-queues a row still PUBLISHING or WITHDRAWING after 10 minutes, and FAILS one 24 hours old, so no switch says "sending" forever. |

### What each marketplace offers, from its public documentation

Read 2026-11-13. CONFIRMED: read on the page linked. ESTIMATED: not stated
there, chosen in the adapter's code and marked so beside it.

**iFood — push, Catalog API v2.0** (`src/ifood/catalogue.ts`)

| fact | status |
|---|---|
| Base `https://merchant-api.ifood.com.br/catalog/v2.0/merchants/{merchantId}/…`; bearer token from the same OAuth grant as orders | CONFIRMED — [Introduction](https://developer.ifood.com.br/en-US/docs/food/guides/modules/catalog/introduction) |
| Hierarchy catalog → context (DEFAULT delivery, WHITELABEL, INDOOR) → category → item → products / option groups / options; each level has its own status | CONFIRMED — [Fundamentals](https://developer.ifood.com.br/en-US/docs/food/guides/modules/catalog/fundamentals) |
| `GET /catalogs` answers `[{ catalogId, context: ["DEFAULT"], status, … }]`; the categories live UNDER a catalog: `GET /catalogs/{catalogId}/categories` and `POST /catalogs/{catalogId}/categories` `{ name, status, template: "DEFAULT" }` → `{ id, … }`. There is no merchant-level `/categories` LIST: iFood answers it 404 `no Route matched with those values` (FUT-6146). The adapter works in the catalog whose `context` holds `DEFAULT` (when several do, the first `AVAILABLE` one, else the first: a choice, FUT-6257); a merchant with none is refused | CONFIRMED — live against iFood's sandbox, 2026-12-03 (FUT-6146: `/categories` 404, `/catalogs` 200, `/catalogs/{catalogId}/categories` 200); the same paths in the public [golang-ifood-sdk](https://pkg.go.dev/github.com/arxdsilva/golang-ifood-sdk@v1.1.1/services/catalog) (`category.go`) |
| `PUT /items` with `item`, `products`, `optionGroups`, `options` (all four always sent; the last two empty for an item with no option groups) creates or REPLACES the whole item; the item appears at once (synchronous). Merchant-level, not under a catalog, as are `PATCH /items/status` and `POST /image/upload` | CONFIRMED — Introduction, Endpoints |
| `item.id` and `products[].id` are UUID v4 the software generates (another shape answers 404); `externalCode` is the software's code, unique per merchant (409 when reused); `status` AVAILABLE / UNAVAILABLE; `price` `{ value, originalValue? }` in the major unit | CONFIRMED — Fundamentals, Introduction |
| `PATCH /items/status` `{ itemId, status }` and `PATCH /items/price` `{ itemId, price }`, synchronous; the batch forms (`/products/status`, `/products/price`) answer a `batchId` and run asynchronously | CONFIRMED — Endpoints, [Errors](https://developer.ifood.com.br/en-US/docs/food/guides/modules/catalog/errors-and-troubleshooting) |
| A re-publish of an item sent before sends only what changed (FUT-7396, `src/ifood/catalogue-patch.ts`): the item's price as `PATCH /items/price` `{ itemId, price: { value } }`, an option's price as `PATCH /options/price` `{ optionId, price: { value } }`, an option's availability as `PATCH /options/status` `{ optionId, status }`; a withdrawn item comes back through `PUT /items` (iFood answers a PATCH for an item it lost 200, so a PATCH alone could stamp an item tidied away on the portal as sent), then `PATCH /items/status` AVAILABLE and the PATCHes. When a later call fails after the PUT or a PATCH landed, the publish answers the failure with what landed (`partial`) and the engine keeps it as last sent, with `publishedAt` at that send. A name, description, category, photo or option-shape change goes through `PUT /items`, at the prices and availability last sent, then the PATCHes. Nothing changed, a first publish, or a row from before FUT-7396: the whole `PUT /items`, as before. Each PATCH answers 200 with an empty body | CONFIRMED — live against iFood's API on the test merchant, 2026-12-18 (each read back, then restored); an id iFood does not have answers 200 too, and a read lags a write by a few seconds |
| `POST /image/upload` `{ image: "data:image/png;base64,…" }` → `{ imagePath }`, reusable across items; jpg/jpeg/png, at most 5 MB (413 above) | CONFIRMED — Endpoints, Errors |
| The photo is uploaded once per photo URL, so the host's `imageUrl` must change when the photo does (a versioned URL); new bytes at an old URL are never re-uploaded: its `imagePath` is kept on the row and reused while the URL is the same; a loader that reads nothing keeps it (the PUT replaces the whole item); a refused upload (413, another 4xx) publishes without a photo with the warning IMAGE_TOO_LARGE / IMAGE_REFUSED | choice |
| Errors: 400 malformed, 401 token, 403 module not contracted (the catalogue module must be enabled for the app), 404, 409 `externalCode` reused, 422 business rule, 429 rate limit, 500; do not retry 4xx but 429 | CONFIRMED — Errors |
| `PATCH /catalogs/{catalogId}/categories/{categoryId}` renames a category in place (FUT-7684, `src/ifood/category-update.ts`) | CONFIRMED for `name` and `index`, by a direct call to iFood's test merchant on 2026-12-24: 200, same id. After an `index` another category holds, both keep it: iFood does not shift the others. The rest is DOCUMENTED (iFood's API reference, Catalog v2.0). The body takes `name` (up to 100), `externalCode`, `status` and `index`; a field not sent keeps its value; 409 for two categories of one name. `status` is never sent: it "may be applied to the items associated with the given category". If iFood refuses it, the sync is FAILED with iFood's words and nothing is created |
| The category order (FUT-7686) is that same `PATCH`, with `{ index }` alone; the list carries each category's `index`, and a new category takes the next one. Only a whole list (200, an array, an `id` on every row, a whole-number `index` where there is one) is acted on; anything else is tried again | CONFIRMED by a direct call to iFood's test merchant on 2026-12-24 that the list's `sequence` follows `index` and that iFood makes no room for it; on 2026-12-25 the list showed a create or a move up to about 1.4 s after the write's answer (6 of 15 late, 1 of 3 creates and 5 of 12 moves) and a delete at once (3 of 3), so the pass reads back after 3 s. NOT measured: whether iFood's app shows customers the categories in this order. The order pass has not run end to end there |
| `DELETE /categories/{categoryId}` (merchant-level, no catalog id) deletes a category AND every item in it, in all the merchant's services: 200, 400, 404 not found (FUT-7685, `src/ifood/category-removal.ts`) | CONFIRMED on an EMPTY category, by a direct call to iFood's test merchant on 2026-12-24: 200 with an empty body, then its items answer 404 and its id leaves the list. Not tried on a category that holds items: that part is DOCUMENTED (iFood's API reference, Catalog v2.0). It names no refusal for a category that still holds items, so none is deleted unless its list was read empty right before (a 200 with exactly the five measured keys, for that category; anything else is not a list). Reads lag writes by some seconds, so an item just made there can still be missed. A refusal is FAILED with iFood's words |
| Rate limits: 3000 req/min for `PUT /items` and the category calls, 5000 req/min for the item status and price PATCHes | CONFIRMED — [Rate limit](https://developer.ifood.com.br/en-US/docs/getting-started/documentation/rate-limit/) (it spells the PATCH paths `/item/status`, singular, where Endpoints spells `/items/status`; the adapter uses Endpoints') |
| The category list answers an array of `{ id, name }`, oldest first: after a create the adapter reads it again and adopts the first of that name, so a create whose answer was lost is not repeated | ESTIMATED |
| `item.productId` names the item's product, and `products[].imagePath` carries the uploaded photo (the answer gives it back as `https://static-images.ifood.com.br/pratos/<imagePath>`) | CONFIRMED — live against iFood's sandbox, 2026-12-17 (FUT-7395: `PUT /items` 200, echoed) |
| An item's option groups (FUT-7395): the item's product lists them, `products[].optionGroups: [{ id, min, max, index }]`; `optionGroups[]` is `{ id, name, status, index, externalCode, optionGroupType: "DEFAULT", optionIds }`; `options[]` is `{ id, status, index, productId, price, externalCode, contextModifiers }` over a product of its own in `products[]` (name, `imagePath`). iFood takes the group's min and max from the item's product and keeps an option's `UNAVAILABLE`; the option's `contextModifiers` status is kept apart (sent with no `contextModifiers` it stays `AVAILABLE`), so the adapter sends the same status in both | CONFIRMED — live against iFood's sandbox, 2026-12-17 and 18 (FUT-7395: `PUT /items` 200 echoing every group, option and product; `GET /categories/{id}/items` reads them back) |
| iFood ADOPTS a product by its `externalCode` across the whole merchant: a `PUT /items` naming a new product id with an external code it knows answers 200 with the OLD id. So an option's product carries `<option ref>-option`, a namespace apart from an item's `<product id>-product`, and one extra offered by many items is ONE product on iFood (its name and photo are the last publish's). An option's own `externalCode` is `<option ref>-choice`, apart from both: an option ref is often a product the store also sells alone, whose item carries the bare product id, and iFood does not refuse an option code equal to an item's (it answers 200), so that collision would be silent. The group's is the group ref (both may repeat across items) | CONFIRMED — live against iFood's sandbox, 2026-12-17 (FUT-7395); the `-choice` code, 2026-12-18 (FUT-7395 round 1) |
| An item whose product is sent with NO `optionGroups` loses the groups it had: the answer echoes `products[].optionGroups: []` and the category's read no longer lists the old group. So an item whose complements were all removed is published with none, and nothing has to delete them | CONFIRMED — live against iFood's sandbox, 2026-12-18 (FUT-7395: `PUT /items` 200, then `GET /categories/{id}/items`) |
| An option's photo follows the item's photo rules: uploaded once per photo URL, its `imagePath` kept on the row (`sent_options`) and reused; a refused upload sends the option without a photo and the publish warns IMAGE_TOO_LARGE / IMAGE_REFUSED (the item's own warning wins when both are refused); an upload with no final answer retries the whole publish. `sent_options` keeps, per option ref, the photo, the price and whether it went out available | choice |
| A group with no option is left out; a group's max is at least its min and at least 1 | choice |
| `PATCH /items/status` answers 200 for an item id iFood does not have, so a withdraw is read back with `GET /categories/{categoryId}/items`, which lists paused items as `UNAVAILABLE` | CONFIRMED live on the test merchant, 2026-12-24 |
| Cost of a withdraw: 1 PATCH and 1 GET per attempt, so 1 GET when the read is already current and 3 at most (P products: P to 3P GETs of the 3000/min, P to 3P PATCHes of the 5000/min; over the limit iFood answers 429 and the queue retries). When the category the item was last sent into does not list its id, or the row never kept one, the whole menu is read instead: 2 more GETs plus 1 per category | follows from the code |
| OFF is the item paused (`UNAVAILABLE`): no item delete is listed on the Endpoints page; a paused item is not shown in the app | ESTIMATED as the meaning of "removed"; the call is CONFIRMED |
| A 404 on the withdraw means iFood does not have that item id; the menu is read back all the same, since another item may sell the product | ESTIMATED |
| A category the store deleted on iFood's portal makes `PUT /items` refuse; on ANY final refusal (a 4xx that is not the token's 401 or the rate limit's 429) the list is read again, and a category of that name with another id (or none) means the stored id is stale: it is forgotten, found or created again, and the PUT sent once more. With the list unreadable, a refusal whose body names the id sent counts as stale (FUT-7680) | The status is NOT pinned: it was ESTIMATED 400 or 404, and a refusal on QA on 2026-12-21 did not recover, so no status is assumed (FUT-7680) |
| A PATCH-only re-publish first reads the category list (one `GET /catalogs` and one category list; for a host with no category table this read is also the find). It sends the whole item first, then the PATCHes, when the stored category is not in the list (the store deleted it on iFood's portal: the id is forgotten, then found or created again), when the category had to be created, or when the item was last sent into another category id (`sentItem.categoryId`). iFood answers 200 to a PATCH for an item it no longer has, so a PATCH alone would stamp as sent an item that is not on iFood. An unreadable list answers its failure (a retry) and sends nothing | CONFIRMED that a PATCH for an unknown item answers 200 (FUT-7396); the rest is the engine's own state (FUT-7680) |
| A publish lands in the DEFAULT (delivery) context only; the item sends no `contextModifiers`, an option sends its DEFAULT one only to carry its status | choice |

**Open Delivery v1.7.1, the standard — pull** (`src/open-delivery/merchant.ts`; Keeta is on it, below)

| fact | status |
|---|---|
| The SOFTWARE SERVICE (the host) serves `GET /v1/merchant`; the ordering application (the marketplace) pulls it. `Merchant` requires `lastUpdate`, `TTL` (500–86400 s: pulled again when it runs out), `id`, `status`, `basicInfo`, `services`, `items`, `menus`, `categories`, `itemOffers` | CONFIRMED — [openapi.yaml](https://abrasel-nacional.github.io/opendelivery/openapi.yaml), `getMerchant`, `Merchant` |
| `Menu { id, name, externalCode, categoryId[] }`; `Category { id (uuid), index, name, externalCode, status, itemOfferId[] }`; `Item { id (uuid), name, description, externalCode, unit, status?, image? { URL } }`; `ItemOffer { id, itemId, index, price { value, originalValue, currency } }` — the price lives on the offer | CONFIRMED — same, the schemas |
| `POST /v1/merchantUpdate` on the marketplace, sent with an EMPTY body, makes it read `GET /v1/merchant` again; 200 or 204 | CONFIRMED — same, operation `menuUpdated` |
| `GET /v1/merchantStatus?merchantId=` answers the last read's outcome (SUCCESS, PROCESSING, FAIL) | CONFIRMED — same; not called by any adapter (a later check) |
| The notification's path: the prose and the route table say `/v1/merchantUpdate`, the path key says `/v1/menuUpdated`; the former is sent | ESTIMATED |
| A product in the document is PUBLISHED once the marketplace took the notification, not once it read the menu | choice |

99Food states no `catalogue`: its menu is not read from the host, so
`catalogueMode` is null for it and a product published to it ends FAILED with
`UNSUPPORTED`.

**Keeta — pull, Open Delivery v1.5.0 + Keeta's changes** (`src/keeta/merchant.ts`)

| fact | status |
|---|---|
| `POST /v1/merchantUpdate/{merchantId}` (the SOFTWARE's merchant id in the path): an empty body makes Keeta call the host's `GET /v1/merchant` and reload everything; 204 | CONFIRMED — [merchantUpdate](https://api-docs.mykeeta.com/apis/opendelivery/merchantendpoints/merchantupdate) |
| `entityType` + `updatedObjects` applies only `ITEM_OFFER` / `OPTION` **status** as sent (since v1.0.8); `MENU`, `CATEGORY`, `ITEM`… still reload the whole menu: a product's name, photo and price reach Keeta only through the document, so the adapter is pull, not push | CONFIRMED — same; [general-info](https://api-docs.mykeeta.com/apis/opendelivery/general-info) ("only full-menu update") |
| The document's `items[].unit` must be `UN`, every item needs a status and a delivery price, `itemOffers[].price.originalValue` is required, `currency`, `lastUpdate` and `TTL` are ignored; `basicInfo.contactEmails` and `contactPhones.commercialNumber` are required (the host's part) | CONFIRMED — [getMerchant](https://api-docs.mykeeta.com/apis/opendelivery/merchantendpoints/getmerchant) |
| The document's URL is per merchant, registered at onboarding (`getMerchantURL.baseURL`, optional `apiKey`) | CONFIRMED — [putMerchantOnboarding](https://api-docs.mykeeta.com/apis/opendelivery/merchantendpoints/putmerchantonboarding) |
| An update with no body and no `Content-Type` is read as the documented "empty body" | ESTIMATED |
| `POST /v1/merchant/image/upload` (an image URL for the menu) | not used: the document carries the host's own `imageUrl` |

**Rappi — not supported** (no `catalogue` on the adapter)

| fact | status |
|---|---|
| The menu is written whole: `POST https://{COUNTRY_DOMAIN}/api/v2/restaurants-integrations-public-api/menu` with `{ storeId, items[] }` (`name`, `description`, `imageUrl`, `price`, `sku`, `category`, `children` toppings), parent stores only | CONFIRMED — [Managing Store Menus](https://dev-portal.rappi.com/en/managing-store-menus/) |
| A sent menu goes to approval ("Menu updated and ready to be validated"), its status at `GET …/menu/approved/{storeId}`; while one is in approval, every further menu of the store is IGNORED; a rejection is a 400 with each failed validation | CONFIRMED — same |
| Availability by SKU, `PUT …/availability/stores/items` `[{ store_integration_id, items: { turn_on, turn_off } }]`, only turns items Rappi already has on or off | CONFIRMED — [Managing Availability](https://dev-portal.rappi.com/en/managing-availability/) (the page's URL line says `/token`, its heading `availability/stores/items`) |

So a per-product switch cannot be built honestly on Rappi's public API: each
publish would REPLACE the store's whole Rappi menu with the products switched
on here (wiping what the store keeps on Rappi's portal), and a second switch
inside the approval window would be dropped while the row said "in the
catalogue". The capability is absent, `engine.catalogueMode("RAPPI")` is null,
and the host shows Rappi as not publishable. Supporting it later is a pull-like
whole-menu mode over the same rows, once a store accepts that its Rappi menu
is exactly what it switches on here.

## Catalogue reading

FUT-951: during onboarding a store imports the menu it already keeps on a
marketplace. The engine reads it through the store's OWN connection (its
merchant id and sealed credentials, the same client-credentials grant the
orders use): no platform app, no homologation credentials. Nothing is stamped
or queued; the host asks while the store waits.

```ts
const result = await engine.readCatalogue({ clientId, provider: "IFOOD" });
// { kind: "snapshot", snapshot: { categories, notices } }
// { kind: "refused", code: "UNSUPPORTED" | "NOT_CONNECTED" | "CREDENTIALS" | "NOT_AUTHORIZED" | "REFUSED", status, message }
// { kind: "retry", reason }   // 429, 5xx, a timeout: ask again later
```

| part | what it is |
|---|---|
| **The port** | `adapter.catalogueReader.read(ctx)` (`CatalogueReader`), optional and independent of `catalogue`: a marketplace may be read without being published to. `ctx` is the outbound context plus `externalMerchantId`. |
| **The snapshot** | `categories[]` → `items[]`, each with `externalId`, `externalCode`, `name`, `description`, `priceCents` (null when none), `photoUrl` (absolute, or null), `available`, `optionGroups[]` (`name`, `min`, `max`, `options[]` with `name`, `priceDeltaCents`, `photoUrl`, `available`) and `warnings[]`. Sizes, flavours and add-ons are all option groups. |
| **Money** | Integer cents of the menu's currency, `centsFromMajor(value)`: cut to 12 significant digits (no float error), then rounded half up to the cent (`1.005` → 101). A negative or non-numeric price is no price. |
| **Nothing dropped silently** | A field that cannot be mapped is a warning on its item (`PRICE_MISSING`, `OPTION_PRICE_MISSING`, `OPTION_GROUP_UNREADABLE`, `OPTION_UNREADABLE`, `PHOTO_UNREADABLE`, `ITEM_TYPE_UNSUPPORTED`), naming the group or option; an item or category that cannot be read at all is a notice on the snapshot (`ITEM_UNREADABLE`, `CATEGORY_UNREADABLE`). Codes are vocabulary: the host words them. |
| **Failures** | Before any call the engine refuses `UNSUPPORTED` (no reader), `NOT_CONNECTED` (no live connection with a merchant id), `CREDENTIALS` (none on file, or they do not open), with `status`/`message` null. From the marketplace: `CREDENTIALS` (the token grant refused), `NOT_AUTHORIZED` (this app may not read this merchant), `REFUSED` (another final 4xx, a 404 included, a catalog list with no DEFAULT catalog, or a category list that is not a list), or `retry`. One category answered in an unexpected shape is a `CATEGORY_UNREADABLE` notice, and the rest of the menu is still read. |

**iFood** (`src/ifood/catalogue-read.ts`, `src/ifood/catalogue-snapshot.ts`).
Read 2026-11-16: the Catalog module's Introduction was read whole; its
Endpoints, Fundamentals, How it works and Errors pages answered 403 to our
reader that day, so what they would settle is ESTIMATED below (the push's
2026-11-13 reading of them is cited where it applies).

| fact | status |
|---|---|
| Same base and bearer token as the push: `https://merchant-api.ifood.com.br/catalog/v2.0/merchants/{merchantId}/…`, client-credentials grant of the store's own app | CONFIRMED — [Introduction](https://developer.ifood.com.br/en-US/docs/food/guides/modules/catalog/introduction) |
| `GET /catalogs` then `GET /catalogs/{catalogId}/categories` (the `DEFAULT` context's catalog) lists the merchant's categories; the merchant-level `GET /categories` does not exist (404) | CONFIRMED — live against iFood's sandbox, 2026-12-03 (FUT-6146); see the push's table |
| `GET /categories/{categoryId}/items` (merchant-level) lists a category's items "with their associated complements" | CONFIRMED — Introduction, step 5 |
| An item is `item` (id, type, categoryId, status, `price { value }` in the major unit, externalCode), `products` (id, name, description, externalCode, and `optionGroups: [{ id, min, max }]` linking a product to its groups), `optionGroups` (id, name, status, `optionIds`), `options` (id, `productId` naming the product with its name, status, `price { value }`) | CONFIRMED as the `PUT /items` payload — Introduction, steps 3 and 4 |
| The category list answers an array of `{ id, name, status, externalCode }` | ESTIMATED (the push makes the same estimate) |
| `GET /categories/{categoryId}/items` answers the PUT's four lists as `{ categoryId, items, products, optionGroups, options }`; paused items are listed, `status: "UNAVAILABLE"`; an empty category is `items: []`; a category iFood does not have answers 404 | CONFIRMED live on the test merchant, 2026-12-24 (FUT-7685, FUT-8497) |
| `item.productId` names the item's product (its name, description, photo); without it the item's own `name` is used | ESTIMATED (the push sends the same field) |
| `products[].imagePath` is the photo, served under `https://static-images.ifood.com.br/image/upload/t_high/pratos/` (`IFOOD_IMAGE_BASE_URL`); an absolute https path is used as it is | ESTIMATED (the pages read name `imagePath` but not its host; the host is the one iFood's own app loads dish photos from) |
| No pagination: neither call shows a page, size or cursor parameter, so the menu is read one category per call | ESTIMATED |
| 401: the token is dropped and the call asked once more with a fresh one; a second 401 is a `retry` | choice (as the push's `call`) |
| The token grant refused (400/401/403) is `CREDENTIALS`; 403 on a catalogue call (the Errors page: the module is not enabled for the app) is `NOT_AUTHORIZED`; 429, 408, 425 and 5xx are a `retry`; another 4xx is `REFUSED` | CONFIRMED for the statuses — [Errors](https://developer.ifood.com.br/en-US/docs/food/guides/modules/catalog/errors-and-troubleshooting), as read 2026-11-13; the mapping is a choice |
| A 404 on the catalog or category list is `REFUSED` with iFood's status and words, never `NOT_AUTHORIZED`: a path or resource iFood does not have is not a permission problem (FUT-6146 read a wrong route as "not authorized"); a catalog list with no `DEFAULT` catalog is `REFUSED`; a 404 on one category's items (deleted between the calls) leaves that category out with a `CATEGORY_UNREADABLE` notice | choice (FUT-6146) |
| A photo path is used as a URL path as it is (an encoded `%20` stays); only characters a URL may not carry are encoded | choice |
| An item `type` other than `DEFAULT` (a pizza, a combo) is read as a plain item with `ITEM_TYPE_UNSUPPORTED` | choice |
| The read covers the DEFAULT (delivery) context's catalog; other catalogs and `contextModifiers` prices are not read | choice |

99Food, Keeta and Rappi state no `catalogueReader`: `engine.readCatalogue` answers
`UNSUPPORTED` for them.

## iFood is unverified

iFood's developer portal refused our reader, so the iFood adapter's ORDER URLs,
body fields and reason codes come from the portal's search snippets
(2026-11-11). (Its Catalog module's pages were read whole on 2026-11-13: see
[Catalogue publishing](#catalogue-publishing).)
They live only in `src/ifood/outbound.ts` and `src/ifood/copy.ts`, whose
headers say so, so the homologation run corrects two files.

The order read (FUT-5800) is partly verified. Only the EVENT shape was seen in
the sandbox (2026-11-27): iFood's events carry only the order id (`{ id, code,
fullCode, orderId, merchantId, createdAt }`), so a PLACED with no items is
fetched with `GET /order/v1.0/orders/{id}` by the `marketplace.fetch-order` job
and ingested like a PLACED carrying its body (`src/ifood/fetch-order.ts`). The
order body's field names are still the documented ones, not yet checked against
a real sandbox order. A 404 right after the PLACED is retried (ESTIMATED: not
yet served). The webhook and a poll run side by side (FUT-7392, amending
FUT-5798): the `marketplace.events-poll` job reads `events:polling?categories=ALL` every 30 s
for the stores linked through the app, and the inbox key drops whichever copy
of an event comes second. Tests never reach iFood: the HTTP client is the
host's port.

## iFood homologation conformity (FUT-5984, FUT-5653, FUT-5673)

What iFood's Order and Events homologation checks, and what the engine does
for it (contract, cases and host steps: [ADOPTING.md §12](./ADOPTING.md#12-ifood-homologation-conformity-fut-5984-fut-5653-fut-5673)):

- a recorded delivery is answered `202 Accepted`; the presence heartbeat
  (`KEEPALIVE`) is answered 202 with no statement, proved by the app's key;
- every recorded event is acknowledged (`events/acknowledgment`) by the
  `marketplace.acknowledge` job, batched per store; every event the
  `marketplace.events-poll` job reads is acknowledged by that job, a repeated
  or unclaimed one too;
- each order's own cancellation reasons are read once
  (`GET /orders/{id}/cancellationReasons`) by the
  `marketplace.cancellation-reasons` job; the static list is the fallback; a
  request sends `{ "reason": "<label>", "cancellationCode": "<code>" }`;
- a merchant bag is made ready (`readyToPickup`) before it is dispatched, and
  no step is told before the marketplace took the store's confirm;
- a token is renewed only once expired, or once, in the same call, on a 401 or on
  a store's first 403 (ADOPTING.md §9.2);
- an order accepted on iFood's own app (CFM) is accepted here through the
  host's admit, with no confirm sent back, and is never expired.

Type-level additions a TypeScript host meets on this bump (a minor):
`DeliveryOutcome` gains `confirmedByMarketplace`;
`MarketplaceOrderState.cancellationReasons` is a new required field;
`MarketplaceDb.marketplaceInboxEvent.updateMany` is a new required member.
Ship the migration `20261202120000_marketplace_ifood_conformity` with it.

## Linking a store through the software's own app (FUT-5613)

A store connects iFood WITHOUT typing a client id, a secret, a webhook key or a
webhook address: it authorizes the software's own iFood app (iFood's
"distributed app") on iFood's portal. The host's screen is three steps; the
engine supplies each one:

| step | engine | route (`marketplace:manage`) |
|---|---|---|
| the code to copy, and the portal link that already carries it | `startLink({ clientId, provider, environment? })` → `{ userCode, verificationUrl, verificationUrlComplete, expiresAt }` | `POST …/marketplace/link/start` |
| the screen after a reload | `linkState(...)` → `{ available, pending }` | `GET …/marketplace/link?provider=` |
| the authorization code pasted back | `finishLink({ clientId, provider, authorizationCode, actorId, enabled? })` → `{ integration, merchants }` | `POST …/marketplace/link/finish` |
| a grant covering several iFood stores | `linkedMerchants(...)`, `selectLinkedMerchant({ …, merchantId })` | `GET …/link/merchants`, `PUT …/link/merchant` |

- **The verifier never leaves the server.** `startLink` seals iFood's
  `authorizationCodeVerifier` with the host's secrets port into
  `marketplace_link_attempts` (one per store and marketplace; starting again
  replaces it; the exchange removes it). No answer carries a token, the
  verifier or the app's credentials.
- **The tokens.** `finishLink` stores the refresh token sealed in the
  connection's `credentials` and marks it `authMode: "LINKED"`, `VERIFIED`,
  unarchived (a disconnected store reconnecting gets its `unarchive` audit
  line). The merchant is selected when the grant covers exactly one, and
  never when another store's live connection holds it. The access token lives
  in the engine's token cache (ADOPTING.md §9.2), per STORE (never per app); a missing or expiring
  one is refreshed once however many calls ask at once, and a rotated refresh
  token is stored back. A refused refresh marks the connection `FAILED`: the
  store links again.
- **The app's credentials** are the host's, through the optional
  `appCredentials(provider, environment)` port (client id, secret, and
  optionally a separate key the app's deliveries are signed with; absent or
  empty, the client secret, which is what iFood signs with). Unbound, or null for a marketplace:
  `available: false`, and a store's own credentials keep working exactly as
  before. Typing credentials into a linked connection makes it `CREDENTIALS`
  again.
- **One webhook address for every linked store:** `POST
  /webhooks/marketplace/:provider`. The store is found by the merchant the
  delivery names, and the delivery must carry a valid signature by the app's
  key (unsigned is refused here, whatever the store's own setting). The
  per-store address keeps working, and a linked store's never accepts an
  unsigned delivery either. A merchant is held by one live connection of a
  marketplace at a time: every write refuses `MERCHANT_TAKEN` at
  `externalMerchantId`, and a partial unique index backs it. A linked
  connection with no merchant chosen yet (the list failed, or the grant covers
  several) has every delivery to this address refused, and iFood redelivers,
  until the store chooses one.

What iFood's pages settle, read 2026-11-26 as Markdown
(`developer.ifood.com.br/pt-BR/docs/guides/modules/authentication/distributed.md`,
`…/merchant/endpoints.md`), and what they do not:

| fact | status |
|---|---|
| `POST /authentication/v1.0/oauth/userCode`, form `clientId` → `userCode`, `authorizationCodeVerifier`, `verificationUrl`, `verificationUrlComplete`, `expiresIn` (600: ten minutes) | CONFIRMED |
| `POST /authentication/v1.0/oauth/token`, form `grantType=authorization_code`, `clientId`, `clientSecret`, `authorizationCode`, `authorizationCodeVerifier`; and `grantType=refresh_token` with `refreshToken` | CONFIRMED |
| The token answer: `accessToken`, `type`, `expiresIn` (21600: six hours) | CONFIRMED |
| The refresh token's FIELD in that answer (`refreshToken`, `refresh_token` as a fallback) | ESTIMATED: the page says one is returned, its table lists none |
| Whether a refresh rotates the refresh token | ESTIMATED: stored when answered, kept when not |
| The refresh token's lifetime | ESTIMATED: unstated; a refused refresh marks the connection FAILED |
| `GET /merchant/v1.0/merchants?page=&size=` (size 100) → `[{ id, name, corporateName }]` | CONFIRMED |
| The status of a wrong or used authorization code | ESTIMATED: any final 4xx is `CODE_REFUSED` |
| The key iFood signs an app's webhook deliveries with | CONFIRMED (`webhook-signature.md`): the app's `client_secret`, the default when `webhookSecret` is absent |

## 99Food

99Food's API is its own **Open Platform**, and the adapter, registered as
`NINETY_NINE_FOOD`, speaks it: the client, the per-store token (FUT-7704), the
webhook (FUT-7706), the order read (FUT-7707) and the order calls (FUT-7708),
all below. **No order call has been made against 99Food yet**: they follow its
documentation, and the homologation is what proves them. Only the optional store
pause (`pauseByStoreSwitch`, off by default) still speaks
[Open Delivery v1.7.1](https://abrasel-nacional.github.io/opendelivery/openapi.yaml),
**has never been seen to work against 99Food**, and must stay off until
FUT-7709 replaces it.

```ts
import { createNinetyNineFoodAdapter } from "@12-apps/marketplace/99food";
import { NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR } from "@12-apps/marketplace/99food/pt-BR";

createNinetyNineFoodAdapter({
  copy: NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR,
});
```

The host is built in (`NINETY_NINE_FOOD_API_URL`), one for SANDBOX and
PRODUCTION alike, and so is the merchant portal the app link opens
(`NINETY_NINE_FOOD_PORTAL_URL`).

### The Open Platform client and the store token (`client.ts`, `token.ts`)

| part | what it does |
|---|---|
| Answers | 99Food answers HTTP 200 for a failure too, so an answer is judged by its `errno`: 0 is success. No `errno`, an HTTP status outside 2xx or no answer is a retry. The app secret and the token never appear in a reason. |
| Ids | An `app_id` has 19 digits, past what a JavaScript number holds. It is sent as a string; as an exact integer only where the call takes no string (`appId: "integer"`, `getAuthorizedShops`). Ids in an answer are read as exact strings. |
| `sign` | MD5, in lowercase hex, of the non-empty fields sorted by name and joined as `k=v&k=v`, with the app secret appended. |
| Store token | `POST /v1/auth/authtoken/get`, kept until it expires. A token known to have expired: `refresh`, then `get`. A process that knows none and is answered 10102: `refresh`, and a retry that says the next `get` is 30 s away. |
| Limits | 99Food takes one `get` per 30 s and issues no new token within 2 minutes of a `refresh`, for one store. The engine keeps to both, per store, and never waits: an ask inside a limit is a retry at once, saying how many seconds are left, and `retryAfterMs` carries the time until 99Food can answer with a good token. The job's next attempt waits that long instead of its own backoff ([ADOPTING.md §22](./ADOPTING.md#22-when-a-marketplace-says-wait-fut-7876)). A `refresh` that fails says the 2 minutes of the next one. **The limits are kept per process**: two processes can both ask, and 99Food's refusal of the second is a retry. |
| A call as the store | `ninetyNineFoodStoreCall` adds the token; a 10102 renews it and repeats the call once. |

| `errno` | meaning | what the engine does |
|---|---|---|
| 10101 | the store's authorization does not exist | final; the connection is stamped FAILED (`AdapterCallContext.connectionRefused`) |
| 14105, 14106 | no such app, wrong app secret | final; the connection is left alone, the store did nothing |
| 10102 | the token expired | renewed, as above |
| 10100, 10103, 14103 and any other, on a token call | | a retry; the job's last attempt logs it once, with its `errno` |

### The webhook (`webhook.ts`)

One address per app, `POST /webhooks/marketplace/NINETY_NINE_FOOD`, checked with
the key the host gives for the app; or the store's own,
`POST /webhooks/marketplace/:tenantSlug/NINETY_NINE_FOOD`, checked with the
connection's `webhookSecret`. A connection without one refuses every delivery.

| part | what it does |
|---|---|
| Signature | The header `didi-header-sign`: MD5, in hex, of the raw body followed by the app secret. A delivery with no signature, or a wrong one, is a 401 and nothing is recorded. |
| Answer | `200 {"errno":0,"errmsg":"ok"}` for every delivery taken, recorded only and repeated included: 99Food sends again unless it reads `errno` 0. A refusal or a failure keeps the engine's own body. |
| Store | `app_shop_id`, at the top level of the event: the id the host gave the store. It is the connection's `externalMerchantId`. An event that names no known store is recorded with none and changes no store. |
| Ids | Read as exact strings. `data` may be an object, a list or a JSON string. |
| Repeats | 99Food sends no event id. `orderNew`, `orderConfirm`, `orderReady`, `orderCancel` and `orderFinish` happen once per order; `orderCancelApply` and `orderRefundApply` once per `apply_id`; any other type is the same event only with the same `timestamp` and `data`. |

| `type` | what the engine does |
|---|---|
| `orderNew` | creates the order from its own `data`, calling nobody; a `data` with no order that can be read queues the [order fetch](#the-order-read) |
| `orderConfirm` | the order was confirmed on 99Food: accepts one still waiting, and stamps `confirmedAt` |
| `orderCancel` | cancels the order, and answers a pending request; one that outruns the order leaves a marker, and the order is never created |
| `orderFinish` | the order is `CONCLUDED` |
| `orderCancelApply` | the customer asks to cancel: a dispute of the order, open for 5 minutes ([below](#the-customers-cancel-requests)) |
| `orderRefundApply` | the customer asks for a refund: a dispute of the order, open for 24 hours ([below](#the-customers-refund-requests)) |
| `orderPartialCancel` | a part of the order was cancelled: the order is read again, and a host that binds `order.onOrderChanged` is handed what is left. With no hook it is recorded, IGNORED, and the store still sees the whole order |
| any other (`orderReady`, `deliveryStatus`, `shopStatus`, `shopBindStatus`…) | recorded, IGNORED |

### The order read

`orderNew` and `GET /v1/order/order/detail` (as the store, by `order_id`) carry
the same order, and one reader (`src/99food/normalize.ts`) reads both. Amounts
are integer cents as sent. A missing field is null, never a failure. No real
order has been seen yet: the tests read the examples of 99Food's docs.

| the engine's order | from 99Food |
|---|---|
| a line | `order_items[]`: `amount`, `sku_price`, `remark`. Its SKU is `app_item_id`, else its `name`, else `mdu_id` (which changes with the options chosen). A weighed item (`sales_type` `Weight`) has its `weight` first in the note. The mark for hidden data is taken out of the note, as on the order's |
| an option | `sub_item_list[]`, nested ones flattened; its quantity is for the whole line |
| `totalCents` | `real_pay_price`, plus the tip when `customer_need_paying_money` holds it (the greater of the two). With no `real_pay_price`, a `customer_need_paying_money` above 0, else items + delivery + fees - discounts. A `real_pay_price` of 0 is a total of 0, except on a delivery by 99Food, whose price states no total (the legacy price, with no `items_discount`, does) |
| `deliveryFeeCents` | `delivery_price`, else `store_charged_delivery_price` less `delivery_discount`, else null |
| `additionalFees` | `others_fees`: `SMALL_ORDER_PRICE`, `SERVICE_PRICE`, `MEAL_TOP_UP_PRICE`, `TOTAL_TIP_MONEY` (the tip only when the total holds it) |
| `discounts` | `promotions[]`: `shop_subside_price` is `MERCHANT`, the rest `MARKETPLACE`; what no promotion explains is `OTHER`. Delivery promotions (types 3, 12, 20 and 30) are left out: the fee is net of them. The discounts never pass a stated `items_discount`: the types the docs do not list are cut first, and an amount whose payer is then not known is `OTHER`, whatever order the promotions come in |
| `payments` | `pay_channel`, never `pay_type`. Cash (153) and the card machine (154, 262-264) are paid at the door on a store delivery or a pickup. How much is pending: "What is collected at the door", below. **A delivery by 99Food is always already paid**, with no change, whatever the channel, a missing one included. On any other order **an unknown channel reads as not paid**. An unknown one is always reported to the adapter's optional `logger` |
| `orderType`, `deliveredBy` | `fulfillment_mode` 1 or `delivery_type` 0: `TAKEOUT`; `delivery_type` 1: `MARKETPLACE`; 2: `MERCHANT` |
| `deliveryAddress` | its parts, never `poi_display_name`; null on a pickup or with no street |
| `buyer` | what 99Food hides reads as null: a value holding "privacy protection", in any case and spacing. A hidden `last_name` leaves `first_name` alone, and no name when that is missing too. A masked phone gives way to `virtual_phone_number` |
| `note` | the order's own `remark`, a text or a list (joined with " · "). Each "privacy protection", in any case and spacing, becomes one space and nothing else is touched; null when no letter, number or emoji is left, or when the rest still spells it. Never put in a line's note |
| `needCutlery` | `need_cutlery`, true or false; null when unstated |
| `locator` | `receive_address.locator`, for the store's own courier; null when not sent (99Food sends it only to the apps on its list), on a pickup and on a delivery by 99Food |
| `handoverCode` | `handover_code` of a delivery by 99Food, always with `display: false`: 99Food asks that no screen shows it; null on any other order |

**What is collected at the door.** On every channel paid at the door, an unknown
one included, the pending amount is `customer_need_paying_money` when it is
above 0. A stated 0 means nothing to collect in cash only; on the other
channels a 0, and on every channel a missing amount, collects the total. The
rest of the total is prepaid, as a second method `OTHER`. Only cash has change,
and only when something is pending. `src/99food/__tests__/amounts-table.test.ts`
crosses the delivery kinds, the channels and both amounts.

An item's quantity is `amount` less `submit_refund_amount`, and an item with none
left is no line. `refundedCents` is `price.refund_price`, beside the total and
never taken off it: whether 99Food's total already leaves the refund out is not in
its docs.

What the store is paid (`logistics_cost`, `shop_paid_money`, `real_price`)
is not on the order. Not carried, for want of a field: the customer's codes
(`pickup_code`, `takeaway_code`).

The fetch settles an order 99Food does not know (`errno` 12004), one already
cancelled, one with no items or with all of them refunded, and one with another id as refused. An `orderNew`
whose order is already cancelled is fetched, and so refused the same way. A lost
answer, or an `errno` the client does not judge, is tried again.

### The order calls (`orders.ts`, FUT-7708)

Five calls, each `POST /v1/order/order/<call>` with the `order_id` (its 19
digits, as an integer) and the store's token. The engine's own jobs make them.

| the store | the call | when |
|---|---|---|
| accepts | `confirm` | first; 99Food takes no preparation time |
| refuses or cancels | `cancel` with `reason_id` and `reason` (the store's words, else the reason's label) | any time; 99Food judges it |
| marks ready | `ready` | after the confirm, every kind of order |
| hands over its own delivery | `delivered` | after `ready`, which is sent first when it is missing |
| hands over a pickup | `finish` | the same |

A delivery by 99Food ends at `ready` for the store, and no order has a dispatch
call. A step waits for the confirm (`statusAfterConfirm`) however long the confirm
takes, is then told once, and is not sent for an order whose confirm failed for
good.

**The answer is the outcome** (`asyncCancellationOutcome: false`): a cancel
99Food takes is CONFIRMED at once, and its `orderCancel` then changes nothing.

| the answer | what the engine does |
|---|---|
| `errno` 0 | done; with `data: false`, refused |
| 12000 to 12999 (no such order, 12010 a status that forbids the call) | refused, final |
| 10002 (malformed), 10050, 12005 (another store's order), or an order id that is not a number (no call made) | final, our own failure: a cancel fails UNREACHABLE |
| 12007 and any `errno` the docs do not list | a retry |
| the token's (10100 to 10103, 14103 to 14106) | as in the table of the client, above |

A retried confirm whose first answer was lost reads 12010, "não confirmou" with
the app link; the `orderConfirm` event then stamps it as confirmed.

The reasons are 99Food's twelve: 1010 (an item is unavailable), 1020, 1030,
1040, 1050, 1060, 1070, 1071, 1072, 1073, 1074 and 1080. The first offered is
1030. 1060, 1071 and 1072 are about the store's own delivery, so they are
offered, and accepted, only for an order the store delivers
(`MarketplaceAdapter.reasonApplies`, below).

**`reasonApplies(code, deliveredBy)`** is an optional function of any adapter:
whether a static reason is valid for an order carried by `deliveredBy` (null: a
pickup). An adapter that has it gets the narrowed list everywhere the engine
reads one: `orderStates(…).cancellationReasons`, the check of a refusal
(`INVALID_REASON` names the codes left), the reason chosen when none is named,
and the one sent. An adapter without it keeps every reason. A list the
marketplace itself answered for the order (iFood's) is never narrowed.

### The customer's cancel requests

`src/99food/cancel-requests.ts` (FUT-7710). The customer asks (`orderCancelApply`)
and the store answers inside 5 minutes, through the engine's disputes
([ADOPTING.md §15](./ADOPTING.md#15-buyer-disputes-ifoods-negotiation-platform-fut-6099)):

- the 5 minutes count from the first delivery of the request here. No call leaves
  at or after them, and the request then ends SETTLED, EXPIRED;
- yes is `POST /v1/order/apply/cancel` with no reason; no takes one of the
  reasons that came with the request, worded by the copy pack
  (`refusalReasonLabels`; `refusalWithoutReason` when none came);
- 99Food never says how a request ended
  (`disputes.announcesSettlement: false`), so the accepted answer settles it.
  Only `orderCancel` cancels the order;
- 99Food sends requests only for a store that asked. Once a store is connected, the
  `marketplace.after-link` job sends `POST /v1/shop/apply/set` with
  `receive_cancel_apply: 1` and `receive_refund_apply: 1`. At most six tries; the last
  failure is logged, the store stays connected, and connecting it again asks again.

### The customer's refund requests

`src/99food/refund-requests.ts` (FUT-7711). The customer asks for a refund
(`orderRefundApply`) and the store answers inside 24 hours. It is the same dispute,
the same answer job and the same opt-in as the cancel requests above. What differs:

- **silence agrees.** Unanswered, 99Food accepts the request, where it refuses a
  cancellation: the dispute's `timeoutAction` is `ACCEPT_CANCELLATION`, and it ends
  SETTLED, EXPIRED;
- it comes again every hour, 25 times, and stays one dispute with its first deadline.
  Its `disputeId` is `refund:<apply_id>`: 99Food's own examples give a cancellation
  and a refund the same `apply_id`;
- 99Food states no amount and no items, so the dispute has none. The customer's
  photos come as `evidenceUrls`, https alone;
- yes and no are `POST /v1/order/apply/refund`. A no sends the reason's id **and**
  99Food's own text, kept with the dispute; the store reads the copy pack's
  (`refundReasonLabels`). When none came, the docs' 430008 "Other" is the one offered;
- agreeing changes nothing else here: not the order, its stock or its money.

The order fixtures are the docs' examples (`src/99food/__tests__/order-bodies.ts`),
the events the Open Platform's (`src/99food/__tests__/fixtures.ts`).
`src/99food/__tests__/engine.test.ts` drives the engine through the adapter
end to end: event, fetch, ingest, aceite, confirm, cancel, the answer.

**ESTIMATED, to be checked live once 99Food grants partner access:**

- the answers of the five order calls: the docs' examples, none recorded;
- the customer's cancel and refund requests, their answers, `shop/apply/set` and a partial
  cancellation: the docs' examples, none recorded;
- whether `real_pay_price` already leaves `refund_price` out;
- what the merchant portal shows after sign-in, and the pause's host for
  `/v4/opendelivery`;
- how long a cancel may still be retried, 5 minutes (the docs name none);
- a sub-item's `amount` is per unit of its item.

## Keeta, on Open Delivery

Keeta's API is [Open Delivery v1.5.0 with Keeta's own changes](https://api-docs.mykeeta.com/apis/opendelivery/general-info)
("the definitions of this document prevail"; `openapi.json` and its
changelog to v1.0.9, read 2026-11-26). The adapter is built on the shared Open
Delivery module (`src/open-delivery/`: the readers, the token grant, the order
calls, the menu document, `merchantUpdate`), and is registered as `KEETA`. Its webhook is the engine's one route, `POST
/webhooks/marketplace/:tenantSlug/KEETA`, registered per store as
`ordersWebhookURL` at onboarding.

```ts
import { createKeetaAdapter, createKeetaAuthorization } from "@12-apps/marketplace/keeta";
import { KEETA_ADAPTER_COPY_PT_BR } from "@12-apps/marketplace/keeta/pt-BR";

createKeetaAdapter({ copy: KEETA_ADAPTER_COPY_PT_BR }); // apiBaseUrl and portalUrl default to Keeta's documented ones
const authorization = createKeetaAuthorization();       // the self-serve merchant authorization calls
```

What differs from Open Delivery v1.7.1, and where the adapter handles it:

| Keeta | Open Delivery v1.7.1 | in |
|---|---|---|
| **Every request** (the token grant included) carries `X-App-Signature`: Base64 HMAC-SHA256, keyed by the client secret, of the URL without its query + `&k=v` per query parameter sorted by key + `&` + the body, the body compact RFC 8785 JSON (an empty body or `{}` is left out with its `&`) | no request signature | `src/keeta/signature.ts`, `src/keeta/outbound.ts` |
| The webhook's `X-App-Signature` is Base64 HMAC-SHA256 of the body | lowercase hex | `src/keeta/signature.ts` |
| Token: JSON `{ client_id, client_secret, grant_type: "app_level_token" }` (v1.0.9; `client_credentials` stays accepted for certified integrations); ONE token per application, for every store that authorized it | form-encoded `client_credentials` | `src/keeta/outbound.ts` |
| Merchant authorization the software can automate: `GET /oauth/authorization/url`, the redirect's `authId`, `GET /oauth/authorized/{authId}/merchantInfo`, `PUT /v1/merchantOnboarding?merchantId=`, and the authorization webhook (`opType` 1 added, 2 revoked) | none | `src/keeta/authorization.ts` |
| `merchantUpdate/{merchantId}`: the path names the merchant | `merchantUpdate`, merchant in a header | `src/keeta/merchant.ts` |
| Menu: full reload only (`ITEM_OFFER` / `OPTION` status excepted) | full reload | `src/keeta/merchant.ts` |
| Personal data encrypted (`ENC_…`: the phone, the address's district, number, complement, formatted address); `POST /v1/batchDecrypt` (≤ 50 a call) only for the merchant's own delivery | plain | `src/keeta/normalize.ts` |
| No `CANCELLATION_REQUEST_DENIED`: a request Keeta does not grant is silent, so it ends TIMEOUT at the answer window | the denial event | the adapter's `cancellationAnswerWindowMs` |
| `outOfStockItems` carries the PDV codes (`externalCode`, Keeta's example `"PDV-1002"`): sent with an item-unavailable reason when the store named the SKUs | item uuids | `openDeliveryRequestCancellation` |
| No take-out (`PICKED_UP` "is not sent"), so no `pickedUp`; `delivered` only for the merchant's bag | `pickedUp` for a take-out | `openDeliveryStatus` |
| One public base URL (`https://open.mykeeta.com/api/open/opendelivery`) and Merchant Portal (`https://merchant.mykeeta.com/`) | given at onboarding: required config | defaults, overridable |

| part | from Keeta's documentation |
|---|---|
| Merchant id | A connection's `externalMerchantId` for Keeta is the SOFTWARE's merchant id: the `merchantId` the onboarding binds to `keetaMerchantId`, echoed as `X-App-MerchantId` and `Order.merchant.id`, and the `{merchantId}` of `merchantUpdate`. Keeta's own store id (`keetaMerchantId`, `authorizedShops[].id`) is the onboarding's. "Without onboarding there are no order events"; onboarding the same id again replaces the mapping. |
| Events | `CREATED` → fetch; `CANCELLED` (its `metadata` a JSON string with `reason`, `code`) → cancelled; `DISPATCHED`, `CONCLUDED` → lifecycle; `RIDER_ARRIVED_AT_STORE`, `ORDER_COLLECTED` → courier steps, the second a `COLLECTED` lifecycle too (FUT-5665, ESTIMATED); the rest (`CONFIRMED`, `READY_FOR_PICKUP`, `PICKUP_ONGOING`, `DELIVERED`, `CANCELLATION_REQUESTED`, the refund events, `RECOMMENDED_PREPARATION_START`) recorded and IGNORED. Keeta retries an unanswered webhook 3 times (1, 2 and 3 minutes later). |
| Confirm | `POST /v1/orders/{id}/confirm` `{ createdAt, orderExternalCode, preparationTime? }`; 202, then `CONFIRMED`; 422 "invalid or repeated state". Keeta cancels an order not accepted within 5 minutes and may close the store for it: a connection's acknowledgement window should be at most 300 s. |
| Cancel | `POST /v1/orders/{id}/requestCancellation` `{ reason, code, mode, outOfStockItems? }` with Keeta's eleven v1.0.7+ codes (the standard's); 202 "received for analysis", then `CANCELLED` or nothing. |
| Order | The standard's `Order`; `total.orderAmount` = items + fees − discounts is the total, no commission (`commissionCents` null). An encrypted value Keeta would not reveal (its own fleet, a refused or failed decrypt) is dropped, never shown: the number reads the copy's missing-number text, the phone is null. A failed decrypt never keeps the order out of the queue. |

The fixtures are Keeta's own examples (`src/keeta/__tests__/fixtures.ts`: the
Brazilian order of `orderDetails`' appendix, `newEvent`, `merchantInfo`, the
authorization webhook, the signature-string examples).
`src/keeta/__tests__/engine.test.ts` drives the engine through the adapter end
to end; `src/keeta/__tests__/keeta.test.ts` pins every request's shape and
signature.

**ESTIMATED, to be checked in Keeta's SIT:**

- the SANDBOX base URL: Keeta documents one host, and a test application (its
  own client id and secret, its test stores) is what makes a session a test
  one, so both environments default to it;
- query values are signed DECODED (only the authorization calls send one, and
  only `redirectUri` changes under encoding);
- the webhook signature covers the raw body as received; the authorization
  webhook uses the same Base64 HMAC (its schema says only "SHA256 hash of the
  body"); the answer it wants is `{ code: 0, message: "success" }`
  (`KEETA_AUTHORIZATION_WEBHOOK_ANSWER`: "JSON with `code` and `message`");
- the cancellation answer window, 5 minutes (Keeta names none, and sends no
  denial);
- `outOfStockItems` reads PDV codes (the example's), not Keeta's item ids;
- `OrderConfirmed.createdAt` is sent as the moment of the confirmation (as
  for 99Food; Keeta's example shows a minute after the order);
- a `batchDecrypt` entry with no `errorCode` is a success; decrypt runs only
  when `delivery.deliveredBy` is `MERCHANT`;
- an empty-body `merchantUpdate` is sent with no `Content-Type`;
- that Keeta sends every event by webhook: polling (`GET /v1/events:polling`,
  2 a minute, with acknowledgement) is not done by this adapter, though Keeta
  recommends it as a fallback.

Out of scope: refunds (`USER_REFUND_REQUEST`, `acceptRefund`, `rejectRefund`),
tracking (`POST /v1/orders/{id}/tracking`), the image upload, and serving
`GET /v1/merchant` and the authorization webhook, which are host routes.

## Rappi, from its public developer portal

Built now (owner, 2026-11-11) from what [dev-portal.rappi.com](https://dev-portal.rappi.com)
shows publicly (managing-user-orders, api-reference/orders, webhook-events,
authentication-process, read 2026-11-13), to be confirmed against Rappi's
sandbox once Rappi's account manager opens it. Registered as `RAPPI`; its
webhooks are the engine's one route, `POST /webhooks/marketplace/:tenantSlug/RAPPI`.

```ts
import { createRappiAdapter } from "@12-apps/marketplace/rappi";
import { RAPPI_ADAPTER_COPY_PT_BR } from "@12-apps/marketplace/rappi/pt-BR";

createRappiAdapter({
  copy: RAPPI_ADAPTER_COPY_PT_BR,
  apiBaseUrl: { SANDBOX: "https://…", PRODUCTION: "https://…" }, // https://{COUNTRY_DOMAIN}/api/v2/restaurants-integrations-public-api
  tokenUrl: { SANDBOX: "https://…", PRODUCTION: "https://…" },   // https://{NEW_DOMAIN}/restaurants/auth/v1/token/login/integrations
  portalUrl: "https://…",                                         // the partner portal
  amountUnit: "MINOR_UNITS",                                      // or "MAJOR_UNITS": how Rappi states money here
});
```

| part | from the portal |
|---|---|
| Webhook | Register `NEW_ORDER` and `ORDER_EVENT_CANCEL` (each its own subscription, both pointing at this one URL). `Rappi-Signature: t=<timestamp>,sign=<signature>`, HMAC-SHA256 of `<t>.<raw body>` keyed by the webhook's secret. A connection stores that secret as its `webhookSecret`, and a connection without one REFUSES every delivery. |
| Events | Rappi's bodies do not name their event, so the adapter reads the shape. An `order_detail` is `NEW_ORDER` → ingested (with `action: "scheduled"` / `"cancelled"`, the two scheduled notices → IGNORED). `{ event, order_id, store_id }` naming a cancellation (`canceled_with_charge`) → cancelled. `ORDER_OTHER_EVENT` (it carries `event_time`) → IGNORED. PING, menu and store events name no order and are acknowledged 200 and dropped. |
| Merchant id | A connection's `externalMerchantId` for Rappi is **Rappi's store id**: `store.internal_id` on `NEW_ORDER`, `store_id` on every other event. A `NEW_ORDER` naming another store is settled FAILED (so the reconciliation sweep ingests it once the id is corrected) and the webhook answers 500. |
| Auth | `POST {tokenUrl}` (the portal's `https://{NEW_DOMAIN}/restaurants/auth/v1/token/login/integrations`), JSON `{ client_id, client_secret }` → `access_token`, valid one week; sent as `x-authorization: Bearer <token>`; cached per process. |
| Take (the confirm) | `PUT {apiBaseUrl}/orders/{orderId}/take/{cookingTime}` (the portal's base is `https://{COUNTRY_DOMAIN}/api/v2/restaurants-integrations-public-api`), the store's preparation minutes (`take/` keeps the order's own). 400 "Invalid state transition" and 404 are refusals: "não confirmou" and the app link. |
| Reject (the cancel) | `PUT …/orders/{orderId}/reject` with `{ reason, cancel_type, items_skus }`: one of the portal's six `cancel_type`s, the three item ones requiring the offending SKUs. Only from SENT. The 200 IS the outcome (`asyncCancellationOutcome: false`): CONFIRMED at once. Every refused answer is a refusal (FAILED, the portal link). |
| Cancel after take | No public endpoint: `cancelAfterAccept: false`, so the store's cancel of a taken order is FAILED at once and opens the partner portal (`appLink`; Rappi names no per-order link). |
| Windows | Rappi gives a SENT order 6 minutes to be taken or rejected before its own TIMEOUT, so a reject still waiting 6 minutes after it was asked is failed as TIMEOUT (`cancellationAnswerWindowMs`). Rappi counts from the order's arrival and the engine from the request, so a reject asked late may still be sent after Rappi's TIMEOUT and come back 400 (FAILED, the portal link). A connection's acknowledgement window should be at most 360 s. |
| Order | `totals.total_order`, "the total amount that the restaurant receives", is the total; Rappi states no commission (`commissionCents` null). A line is an item at `price` plus its subitems, `× quantity`, so its rows add up exactly to it; subitems and comments go into the note; an item with no `sku` keys on Rappi's item id. `delivery` is Rappi's courier, `marketplace` the store's own, `pickup` a take-out. |

The fixtures are the portal's own examples (`src/rappi/__tests__/fixtures.ts`).
`src/rappi/__tests__/engine.test.ts` drives the engine through the adapter end
to end: webhook, ingest, aceite, take, reject, Rappi's cancel, and R3-N2.

**ESTIMATED, to be checked against the Rappi sandbox (api.dev.rappi.com):**

- the orders API's base and the token URL per environment, and the portal:
  Rappi names its domains by country, so they are required config (whole
  URLs, path included: the paths name the origin application's own noun);
- how money is stated: integers with no unit in the portal; `amountUnit` is
  required config (`MINOR_UNITS` cents, `MAJOR_UNITS` whole units);
- that the `NEW_ORDER` body is ONE `GET orders` element (the portal says "the
  same information" and shows no example);
- telling `ORDER_EVENT_CANCEL` from `ORDER_OTHER_EVENT`: no `event_time` or
  `additional_information`, and `cancel` in the `event` name; anything else is
  recorded and IGNORED, never a cancellation;
- the signature digest is lowercase hex (the example is 64 hex characters); no
  timestamp tolerance is applied (the portal states none; a replay is an inbox
  duplicate);
- the token answer's shape beyond `access_token`: an `expires_in` is read when
  present, else the portal's one week;
- a subitem's `price × quantity` is per unit of its item;
- an offending item with no `sku` is sent in `items_skus` under Rappi's item
  id, where the portal wants `items_ids`;
- no `PING` answer: the route answers `{ received: true }`, not Rappi's
  `{ "status": "OK" }`, so do not subscribe `PING` until the host answers it;
- that Rappi sends every order by webhook: `GET orders` / `orders/status/sent`
  polling is not done by this adapter;
- that Rappi serves `…/take/` with an empty cooking-time segment (the guide's
  spelling) when the store states no preparation time;
- the reject window counted from the request, where Rappi counts from the
  order's arrival (see Windows);
- that the 500 a merchant mismatch answers is harmless: Rappi redelivers, the
  redelivery is an inbox duplicate answered 200; whether Rappi throttles or
  disables a webhook after repeated 500s is not public.

Out of scope: the merchant check applies to the NEW_ORDER body only. An
`ORDER_EVENT_CANCEL` naming another `store_id` under this connection's secret
still cancels a matching order id: the signature binds the connection's own
secret, and judging event merchants in the engine would change iFood's path.

### A late synchronous answer (R3-N2)

A synchronous marketplace answers a cancellation in the response. When the
outbound sweep times a request out while the call is still in flight, the
store may accept the order before the answer lands. The accept clears the
request but keeps its `cancellation_requested_at` as a TOMBSTONE, and the job
matches a status-less row of a STILL ACCEPTED order carrying the same
instant: a late "rejected" to the call in flight still moves the order to
REJECTED (CONFIRMED) and tells the host `onCancellationConfirmed`. A late
refusal matches nothing and leaves the accepted order as it is; and once the
marketplace's own cancel event has rejected the order (telling the host), the
tombstone answers nothing more, so the host is told once.

What it does NOT cover: a call Rappi APPLIED but answered with a 5xx or not at
all. Its retry runs after the store's accept, finds no request and sends
nothing, so the order stays ACCEPTED here while cancelled on Rappi. The take
the accept queued is then answered 400, so the order shows "não confirmou"
with the portal link and a person settles it there.

## Following and informing an order's status (FUT-4653)

Two directions, both forward-only and neither ever refused, reverted or waited on.

**Inbound.** An iFood `DSP`/`CON`, a 99Food `orderFinish` (`CONCLUDED`)
and an Open Delivery `DISPATCHED`/`CONCLUDED`
normalize to `NormalizedEvent.lifecycle` (`"DISPATCHED"` or `"CONCLUDED"`).
The end of an off-platform iFood order (the store's own delivery) goes to the
`shippingEvent` port instead (ADOPTING §18.2).
iFood's codes are ESTIMATED (its portal refused our reader, 2026-11-25); Rappi
maps none (its `event` values are undocumented). With the connection's
`followStatus` ON (default; `marketplace_integrations.follow_status`) and a host
that binds `order.onLifecycle`, the engine asks the host to move the order
forward, after four rules of its own, each ending the delivery IGNORED with a
reason:

1. no acceptance yet: DEFERRED (PENDING, one attempt counted,
   `lifecycle before its order`), so the reconcile pass applies it after the
   order's own event ingests; retired after `maxInboxAttempts`;
2. the acceptance is not ACCEPTED (`the order is AWAITING, not ACCEPTED`);
3. a cancellation request is PENDING or REQUESTED;
4. the event echoes a step we informed (`echo of our DISPATCHED`; a CONCLUDED
   after our HANDED_OVER): without this, a store that dispatched, told iFood and
   dragged the bag back would have it dispatched again by iFood's own echo.

Whatever the host answers, the marketplace's word is NOTED (a
`marketplace_status_updates` row) so our own job never informs it back. The
host answers `"moved"`, `"unchanged"` or `{ kind: "unchanged", reason }` (its
reason becomes the inbox's; a bag whose store never named a courier is the
host's rule, not the engine's). The facts it gets are `{ deliveredBy }`
(`MERCHANT`, `MARKETPLACE`, null for a take-out). Switch OFF, no hook, or
settings built by hand without `followStatus`: byte-for-byte the old answer
(`no order body on <type>`).

**Outbound.** The host calls `engine.informStatus({ clientId, orderId, step,
at, delayMs? })` when an order reaches `READY`, `DISPATCHED` or `HANDED_OVER`:
one enqueue of `marketplace.outbound` (action `status`), no statement, never
throws. The job asks, in order, stopping at the first no, with no row and no
call: acceptance ACCEPTED and no cancellation request standing; the adapter
states the step (`capabilities.statusSteps`) and takes it for this order
(`statusSupported`); `order.statusHolds` says the order still holds it; no
status row exists for (order, step) and the marketplace has not CONCLUDED;
then it claims the row (STORE, SENDING, unique per (order, step)) and calls
`informStatus`. 2xx is SENT; a final 4xx FAILED (error log, never retried); a
5xx or timeout is retried (3 attempts, exponential from 30 s) and the last is
FAILED. A SENDING row left by a dead job is re-queued by the outbound sweep
after 10 minutes and failed after 24 hours.

| step | iFood (ESTIMATED) | 99Food | Keeta | Rappi |
|---|---|---|---|---|
| READY | `POST /orders/{id}/readyToPickup`, every bag (CONFIRMED, FUT-5984) | `POST /v1/order/order/ready` | `POST /v1/orders/{id}/readyForPickup` | `POST /orders/{id}/ready-for-pickup` (ESTIMATED verb; MANUAL-notification stores only) |
| DISPATCHED | `POST /orders/{id}/dispatch`, merchant bag only, strictly after its READY | none | `POST /v1/orders/{id}/dispatch`, merchant bag only | none |
| HANDED_OVER | none | merchant bag `delivered`, take-out `finish`, both strictly after its READY; fleet none | merchant bag `delivered`; no take-out (`PICKED_UP` is never sent), fleet none | none |

Sources: Open Delivery `openapi.yaml` (read 2026-11-25), Rappi's portal
"Managing User Orders" (read 2026-11-25); iFood's developer portal answered 403,
so every iFood row but confirm and requestCancellation is ESTIMATED, in
`src/ifood/outbound.ts` and `src/ifood/normalize.ts` only.

## The marketplace's own courier and the pickup code (FUT-5665)

For a bag the marketplace's fleet carries, four additive pieces, each optional
for the host (ADOPTING.md section 10):

- **Courier events.** `NormalizedEvent.courier` (`NormalizedCourierEvent`:
  `step`, `at`, `courier { name, photoUrl, vehicle }` on `ASSIGNED`,
  `returning`) reaches `order.onCourier` for an ACCEPTED order; it moves
  nothing. iFood: `ADR`/`ASSIGN_DRIVER` (metadata `workerName`,
  `workerPhotoUrl`, `workerVehicleType`), `GTO`, `AAO`, `CLT`,
  `DELIVERY_RETURNING_TO_ORIGIN`, `DELIVERY_RETURNED_TO_ORIGIN`. Keeta:
  `RIDER_ARRIVED_AT_STORE`, `ORDER_COLLECTED` (ESTIMATED). 99Food, Rappi:
  unsupported.
- **COLLECTED is a lifecycle step.** `CLT` / `ORDER_COLLECTED` also names
  `lifecycle: "COLLECTED"`, which follows the FUT-4653 rules like a
  `DISPATCHED` and is noted as the marketplace's `HANDED_OVER`, for a bag the
  marketplace carries only (a store-carried bag's COLLECTED is IGNORED, never
  noted, so the store's own "delivered" is still sent).
- **The pickup code.** `NormalizedMarketplaceOrder.pickupCode` (iFood
  `delivery.pickupCode`). After its local check and hand-over, the host calls
  `engine.validatePickupCode`, and the `marketplace.outbound` job (action
  `validatePickupCode`) posts `POST /order/v1.0/orders/{id}/validatePickupCode
  {"code"}` and hands `{"valid"}` to `order.onPickupCodeValidated` as `VALID`,
  `INVALID` or `UNVERIFIED`.
- **Tracking.** `engine.courierTracking` reads `GET
  /order/v1.0/orders/{id}/tracking` at once (404 is `notYet`); the host runs
  it from a job, at most once per 30 s.

Source: the iFood research of 2026-11-26 (Order module, marked confirmed
there). ESTIMATED, in `src/ifood/courier.ts` only: the values of
`workerVehicleType`, the names of the tracking body's second counts
(`pickupEtaStart` / `deliveryEtaEnd`, else `pickupEta` / `deliveryEta`), the
absence of short codes for the two return events, and whether a wrong code
answers `{"valid": false}` rather than a 4xx (a 4xx is `UNVERIFIED`, never
`INVALID`).

## Pausing a store (FUT-4851)

When the store's kitchen passes its cap, the host closes the store on every
connected marketplace until the kitchen's ESTIMATED reopening time, renews the
closure while the kitchen stays paused, and opens the store the moment the
pause is over. The host owns the debounce (a store setting, 3 minutes by
default); the engine only receives `pauseStore({ clientId, until, reason,
timeZone })` and `resumeStore({ clientId })`, and the screen reads
`availabilityState(clientId)`. The owner's rules and why each part is shaped
this way: [the decision draft](../../docs/marketplace/decisions/draft-a-store-pause-closes-every-marketplace.md).
What the host wires: [ADOPTING.md](./ADOPTING.md#7-pausing-a-store).

A marketplace is paused through an OPTIONAL adapter capability,
`availability`, in one of two shapes:

- **`interruption`**: the marketplace keeps a closure with its own id and an
  end. The engine stores the id and deletes that id and nothing else, so a
  closure the owner made by hand is never touched; and if every call after
  the pause is lost, the marketplace still opens the store at the end it was
  given.
- **`switch`**: a store-wide on/off with no id and no end. The engine turns a
  store on only if its own record says it turned it off, and turns it on by
  itself once `until` has passed unrenewed. It cannot tell its own closure
  from one the owner ALSO made by hand meanwhile, so a switch adapter offers
  the capability only when the host opts in (`pauseByStoreSwitch: true`).

### What each marketplace offers, from public documentation only

CONFIRMED = read in the cited public document. ESTIMATED = not shown there;
assumed in code, confined to the adapter's `pause.ts`, to be checked in the
marketplace's sandbox.

| marketplace | fact | status | source |
|---|---|---|---|
| iFood | Interruptions: `GET`/`POST /merchant/v1.0/merchants/{merchantId}/interruptions`, `DELETE …/interruptions/{interruptionId}` on `https://merchant-api.ifood.com.br`; a temporary closure that does not change the opening hours | ESTIMATED (two independent public clients agree; iFood's portal, developer.ifood.com.br, answers our reader 403) | npm `@theyahia/ifood-mcp` (`dist/tools/*-interruption.js`), npm `n8n-nodes-ifood-completo`, npm `n8n-nodes-ifood` |
| iFood | Create body `{ description, start, end }`, 201 with the interruption; delete answers 204 | ESTIMATED (same clients) | as above |
| iFood | The client may send its own `id` in the create body (sent, as the idempotency key) | ESTIMATED, and not relied on: every create is preceded by a list, and an interruption is ours when it carries our id OR, where iFood assigned its own, exactly the end and the description the create sent (the end compared as the string sent, as an instant, or as the store's wall clock without offset). A retry after a lost answer reuses it, and a resume by key deletes it; a hand-made interruption matches neither. The key and the end it carried are written BEFORE the call, so a lost answer is never forgotten | none public |
| iFood | Times are read as the store's local clock, the payload's offset discarded | ESTIMATED (one client says so); the adapter sends the store's wall clock WITH its offset, which reads the same either way | `@theyahia/ifood-mcp` |
| iFood | No call moves an interruption's end | ESTIMATED; on a renewal (a later end OR an earlier one) the engine creates the new interruption first, then deletes the old, so the store is never open between them | none found |
| iFood | iFood ACCEPTS two overlapping interruptions for the moment of a renewal | ESTIMATED. If it refuses the overlap, the renewal is FAILED (`PAUSE_REFUSED`, iFood's words) and the old interruption still holds to its own end | none found |
| iFood | Auth: the merchant app's client-credentials token (`POST /authentication/v1.0/oauth/token`), as every other call of the adapter | ESTIMATED (as the rest of the iFood adapter, "iFood is unverified" above); no public scope list for the merchant module was readable | the adapter's existing outbound |
| iFood | Limits (rate, interruptions per merchant, maximum length, description length) | ESTIMATED: none published that we could read; a refusal is FAILED with iFood's own words | none |
| Rappi | `PUT https://{COUNTRY_DOMAIN}/api/v2/restaurants-integrations-public-api/availability/stores/enable`, synchronous, `{ stores: [{ store_id, is_enabled }] }`; 200 with `results[]` (`store_id`, `is_enabled`, `operation_result`, `operation_result_type`, `operation_result_message`, `suspended_reason`, `suspended_at`, `suspended_time`), 400, 403, 422 (over 300 stores), 502 | CONFIRMED | [dev-portal.rappi.com/en/api-reference/availability](https://dev-portal.rappi.com/en/api-reference/availability/) |
| Rappi | No end time or duration on the request: a switch; a store turned off stays off until turned on | CONFIRMED (no such parameter; the portal's FAQ: it stays off until enabled again) | same page; [dev-portal.rappi.com/en/frequently-asked-questions](https://dev-portal.rappi.com/en/frequently-asked-questions/) |
| Rappi | `store_id` is the connection's merchant id (Rappi's store id) | ESTIMATED (the page says "the one from your system" for this call and "the one in the rappi system" for the massive one) | same page |
| Rappi | A per-store failure reads as `operation_result: false` or an error-named `operation_result_type` | ESTIMATED (types not shown) | same page |
| 99Food | Open Delivery v1.7.1: the software PUSHES `POST /v1/merchantUpdate` with only `merchantStatus` (`AVAILABLE`/`UNAVAILABLE`) to open or close the merchant, OAuth2 `od.all`; 204 (200 for compatibility), 400, 401, 403, 404, 503 | CONFIRMED for the standard | [openapi.yaml v1.7.1](https://abrasel-nacional.github.io/opendelivery/openapi.yaml), "New Merchant Update Notification" |
| 99Food | `merchantStatus` has no end ("you don't know when the service will be re-established"): a switch | CONFIRMED for the standard | same |
| 99Food | The path is `/v1/merchantUpdate` (the spec files the webhook under the key `/v1/menuUpdated`, while its description and route table say `POST /v1/merchantUpdate`) | ESTIMATED | same |
| 99Food | 99Food implements `merchantUpdate`, and the token names the merchant (the body names none) | ESTIMATED | none public for 99Food |
| Keeta | `POST /v1/merchantUpdate/{merchantId}` with only `merchantStatus` (`AVAILABLE`/`UNAVAILABLE`) opens or closes the store "without reloading the menu"; 204, 400, 401, 503; `merchantStatus` beside `entityType` makes Keeta ignore the rest | CONFIRMED | [merchantUpdate](https://api-docs.mykeeta.com/apis/opendelivery/merchantendpoints/merchantupdate) |
| Keeta | No end, no id: a switch, offered only with `pauseByStoreSwitch: true`; the store's open state also depends on its hours and items | CONFIRMED | same |
| 99Food | The marketplace PULLING the status (`GET /v1/merchant/{id}/status`, host: the software) | Not used: the engine pushes, and serving the status is a host route this package does not ship | same spec |

### Failure codes

No sentence a host shows is the engine's. A FAILED record carries a
`failureCode` (`UNSUPPORTED`, `NOT_CONNECTED`, `PAUSE_REFUSED`,
`PAUSE_UNANSWERED`, `RESUME_REFUSED`, `RESUME_UNANSWERED`) for the host's copy,
and the marketplace's own words, verbatim and cut to 300 characters, in
`failureDetail` — only for a refusal; an unanswered call, a missing connection
or an engine error leaves it null and goes to the logger.

### Tests

- `src/__tests__/store-pause.test.ts`: the engine through fake marketplaces
  (an interruption and a switch): fan-out, idempotency and renewal, the state
  machine, deleting only what it created, the races (resume before and during
  a pause, pause during a resume, a lost answer, two runs at once), the sweep.
- `src/ifood/__tests__/pause.test.ts`: the request shapes each adapter sends.
- `src/__tests__/store-pause-migration.test.ts`: the migration on PGlite,
  index names against Prisma's, and a pause and resume on real Postgres.
