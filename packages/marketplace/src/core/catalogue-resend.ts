import { catalogueChanges, type CatalogueChange } from "./catalogue-changes";
import { CATALOGUE_ROW_SELECT, catalogueTable, isLive, type CatalogueRow } from "./catalogue-store";
import { underCurrentCategoryNames } from "./category-sent-name";
import type { EngineContext } from "./ports";

/**
 * Changes a store made to a product after it went out to a marketplace, and
 * sending them (FUT-7396). An edit is NOT sent on save (ADR 0338): the host
 * lists what the marketplace does not have yet (`catalogueChanges`), and the
 * store's "send" publishes each product that has some again (the host's own
 * publish, one batch: a product's page for one product, an extra's page for
 * every product that offers it). The job then sends only what changed (the
 * adapter's plan).
 */

/** What a product has that its publication on one marketplace does not. */
export interface CataloguePendingChanges {
  provider: string;
  productId: string;
  /** Where the publication stands: PUBLISHING while a send is on its way, FAILED after a refused one. */
  status: "PUBLISHING" | "PUBLISHED" | "FAILED";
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
  if (!items) return [];
  return (await underCurrentCategoryNames(ctx, clientId, rows, items)).flatMap((row) => {
    const item = items.get(row.productId);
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
    status: row.status as CataloguePendingChanges["status"],
    changes,
  }));
}
