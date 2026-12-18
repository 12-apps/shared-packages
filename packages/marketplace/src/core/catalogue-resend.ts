import { catalogueChanges, type CatalogueChange } from "./catalogue-changes";
import { catalogueDedupeKey, enqueueCatalogue, type CatalogueJobPayload } from "./catalogue-job";
import { CATALOGUE_ROW_SELECT, NO_FAILURE, catalogueTable, isLive, viewOf, type CataloguePublicationView, type CatalogueRow } from "./catalogue-store";
import { connectionMerchantId } from "./integration";
import type { EngineContext } from "./ports";

/**
 * Changes a store made to a product after it went out to a marketplace, and
 * sending them (FUT-7396). An edit is NOT sent on save (ADR 0338): the host
 * lists what the marketplace does not have yet (`catalogueChanges`), and the
 * store's "send" re-publishes each product that has some (`sendCatalogueChanges`),
 * a product's own page for one product, an extra's page for every product that
 * offers it. The job then sends only what changed (the adapter's plan).
 */

/** What a product has that its publication on one marketplace does not. */
export interface CataloguePendingChanges {
  provider: string;
  productId: string;
  /** Empty: the marketplace shows the product as it is here. */
  changes: CatalogueChange[];
}

/** Which products, on which marketplaces. */
export interface CatalogueChangesInput {
  clientId: string;
  productIds: readonly string[];
  providers?: readonly string[];
}

/** Rows a change can be sent to: a push marketplace's, in its catalogue now, not on its way out. */
const SENDABLE = ["PUBLISHING", "PUBLISHED", "FAILED"];

async function sendableRows(ctx: EngineContext, input: CatalogueChangesInput): Promise<CatalogueRow[]> {
  const table = await catalogueTable(ctx);
  if (!table || !ctx.ports.catalogue || input.productIds.length === 0) return [];
  const rows = (await table.findMany({
    where: {
      clientId: input.clientId,
      productId: { in: [...input.productIds] },
      status: { in: SENDABLE },
      ...(input.providers ? { provider: { in: [...input.providers] } } : {}),
    },
    select: CATALOGUE_ROW_SELECT,
  })) as CatalogueRow[];
  return rows.filter((row) => isLive(row) && ctx.registry.get(row.provider)?.catalogue?.mode === "push");
}

/** Each row's changes, from ONE read of the host's items with their option groups. */
async function changesOf(ctx: EngineContext, clientId: string, rows: readonly CatalogueRow[]) {
  if (rows.length === 0) return [];
  const productIds = [...new Set(rows.map((row) => row.productId))];
  const items = await ctx.ports.catalogue?.items(clientId, productIds, { optionGroups: true });
  return rows.flatMap((row) => {
    const item = items?.get(row.productId);
    if (!item) return [];
    const sent = { priceCents: row.sentPriceCents, item: row.sentItem, options: row.sentOptions };
    return [{ row, changes: catalogueChanges(sent, { ...item, priceCents: row.priceCents ?? item.priceCents }) }];
  });
}

/**
 * What each product has that the marketplace does not, for every publication
 * in a push marketplace's catalogue now: one read of the rows, one of the
 * host's items. A publication from before FUT-7396 compares its price and
 * options only, until its next publish keeps the rest.
 */
export async function readCatalogueChanges(ctx: EngineContext, input: CatalogueChangesInput): Promise<CataloguePendingChanges[]> {
  const rows = await sendableRows(ctx, input);
  return (await changesOf(ctx, input.clientId, rows)).map(({ row, changes }) => ({
    provider: row.provider,
    productId: row.productId,
    changes,
  }));
}

/**
 * Send what changed: every publication of these products in a push
 * marketplace's catalogue now that has a change goes out again, at its stored
 * price (a new ask, so a run already on its way misses its stamp and the new
 * one reads the product as it is now). One read, one write; one job each.
 * Answers the publications queued; none when nothing changed.
 */
export async function sendCatalogueChanges(ctx: EngineContext, input: CatalogueChangesInput): Promise<CataloguePublicationView[]> {
  const table = await catalogueTable(ctx);
  const rows = await sendableRows(ctx, input);
  const changed = (await changesOf(ctx, input.clientId, rows)).filter(({ changes }) => changes.length > 0).map(({ row }) => row);
  const providers = [...new Set(changed.map((row) => row.provider))];
  const connected = new Set<string>();
  for (const provider of providers) {
    if ((await connectionMerchantId(ctx, input.clientId, provider)) !== null) connected.add(provider);
  }
  const due = changed.filter((row) => connected.has(row.provider));
  if (!table || due.length === 0) return [];
  const now = ctx.ports.clock.now();
  await table.updateMany({
    where: { id: { in: due.map((row) => row.id) }, status: { in: SENDABLE } },
    data: { status: "PUBLISHING", requestedAt: now, ...NO_FAILURE },
  });
  const queued = (await table.findMany({
    where: { id: { in: due.map((row) => row.id) }, status: "PUBLISHING", requestedAt: now },
    select: CATALOGUE_ROW_SELECT,
  })) as CatalogueRow[];
  for (const row of queued) {
    const payload: CatalogueJobPayload = { clientId: row.clientId, publicationId: row.id, action: "publish" };
    await enqueueCatalogue(ctx, payload, catalogueDedupeKey(payload, now));
  }
  if (queued.length > 0) ctx.ports.publishChanged(input.clientId);
  return queued.map(viewOf);
}
