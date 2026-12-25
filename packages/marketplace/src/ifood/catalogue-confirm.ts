import type { OutboundResult } from "../core/adapter";
import type { CatalogueCallContext, CatalogueItemRef } from "../core/catalogue-port";
import type { CatalogueReadNotice, CatalogueReadResult, CatalogueSnapshotItem } from "../core/catalogue-read-port";
import { IFOOD_CATALOGUE_READER, itemsIn } from "./catalogue-read";

/**
 * Whether iFood SHOWS an item off, read back after its withdraw (FUT-8497).
 *
 * iFood answers 200 to a status PATCH of an id it does not have, so the PATCH
 * alone proves nothing. The category the item was last sent into is read, one
 * call (`GET /categories/{categoryId}/items`, which lists paused items too:
 * measured on the test merchant, 2026-12-24). When that category does not list
 * OUR id (it is gone, the item left it, only another item with our code is
 * there, or the row never kept it), the whole menu is read before the item is
 * called off: two calls plus one per category.
 *
 * Off means: no item with our id or our external code is available in what was
 * read, and it was read whole. So with our item listed off in its category,
 * another one with our code on sale in ANOTHER category is not seen: iFood keeps
 * an external code unique per merchant, and looking would cost the whole menu on
 * every withdraw. Anything else is `unconfirmed`, never a refusal: a read
 * lags a write by a few seconds, so the engine's queue asks again (it repeats
 * the PATCH, which is idempotent). Nothing waits in here.
 */

type Seen = { items: CatalogueSnapshotItem[]; notices: CatalogueReadNotice[] };

const unconfirmed = (reason: string): OutboundResult => ({ kind: "retry", unconfirmed: true, reason });

/** What the read says of the item: `off` (our id listed, off), `absent` (our id not listed), or why it is not off. */
function verdictOf(seen: Seen, item: CatalogueItemRef, itemId: string): "off" | "absent" | OutboundResult {
  const ours = seen.items.filter((entry) => entry.externalId === itemId || entry.externalCode === item.productId);
  const onSale = ours.find((entry) => entry.available);
  if (onSale) return unconfirmed(`iFood still shows item ${onSale.externalId} of ${item.productId} on sale`);
  const [notice] = seen.notices;
  if (notice) return unconfirmed(`iFood's menu was not read whole (${notice.code}): ${notice.detail}`);
  return ours.some((entry) => entry.externalId === itemId) ? "off" : "absent";
}

/** The category the item was last sent into, or null when it cannot answer for the item. */
async function lastCategory(ctx: CatalogueCallContext, item: CatalogueItemRef): Promise<Seen | null | OutboundResult> {
  if (item.categoryId === undefined) return null;
  const notices: CatalogueReadNotice[] = [];
  const items = await itemsIn(ctx, item.categoryId, notices);
  if (items === "gone") return null;
  if (items && "kind" in items) return unconfirmed(reasonOf(items));
  return { items: items ?? [], notices };
}

async function wholeMenu(ctx: CatalogueCallContext): Promise<Seen | OutboundResult> {
  const result = await IFOOD_CATALOGUE_READER.read(ctx);
  if (result.kind !== "snapshot") return unconfirmed(reasonOf(result));
  return { items: result.snapshot.categories.flatMap((category) => category.items), notices: result.snapshot.notices };
}

const reasonOf = (failure: Exclude<CatalogueReadResult, { kind: "snapshot" }>): string =>
  `the read back failed: ${failure.kind === "retry" ? failure.reason : `refused ${failure.status ?? failure.code}: ${failure.message ?? ""}`}`;

async function readBack(ctx: CatalogueCallContext, item: CatalogueItemRef, itemId: string): Promise<OutboundResult> {
  const near = await lastCategory(ctx, item);
  if (near && "kind" in near) return near;
  const verdict = near ? verdictOf(near, item, itemId) : "absent";
  if (typeof verdict === "object") return verdict;
  if (verdict === "off") return { kind: "accepted" };
  const menu = await wholeMenu(ctx);
  if ("kind" in menu) return menu;
  const last = verdictOf(menu, item, itemId);
  return typeof last === "object" ? last : { kind: "accepted" };
}

/** `accepted` when iFood shows the item off, else an `unconfirmed` retry (a read that threw included). */
export async function confirmWithdrawn(ctx: CatalogueCallContext, item: CatalogueItemRef, itemId: string): Promise<OutboundResult> {
  try {
    return await readBack(ctx, item, itemId);
  } catch (error) {
    return unconfirmed(`the read back failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}
