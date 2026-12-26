import type { OutboundResult } from "./adapter";
import type { CataloguePublishResult } from "./catalogue-port";
import type { CatalogueRow } from "./catalogue-store";
import { tellLinksChanged } from "./links-changed-port";
import { resolveLinkTargets } from "./menu-links";
import type { EngineContext } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * Map the SKU the marketplace's orders will carry for a published item to the
 * host's product, so those orders arrive mapped instead of on the attention
 * list — only when the SKU has no link yet, or an unmapped one: a store that
 * mapped it to another product on purpose keeps its own mapping. Kept on a
 * withdraw: an order placed before it still maps. A product the host says is
 * a variation of another (`order.resolveLinkTarget`) is linked as that pair.
 * The host is told of a link made here (`publishLinksChanged`, FUT-9152).
 */
export async function mapPublishedSku(
  ctx: EngineContext,
  row: CatalogueRow,
  result: CataloguePublishResult | OutboundResult,
  name: string | undefined,
): Promise<void> {
  const sku = (result.kind === "published" ? result.sku : undefined) ?? row.productId;
  const db = await ctx.ports.db();
  const key = { clientId: row.clientId, provider: row.provider, externalSku: sku };
  const existing = (await db.marketplaceMenuLink.findMany({ where: key, select: { menuItemId: true }, take: 1 })) as {
    menuItemId: string | null;
  }[];
  if (existing[0]?.menuItemId) return;
  const [target] = await resolveLinkTargets(ctx, row.clientId, [{ menuItemId: row.productId, variationId: null }]);
  const link = target?.variationId ? { menuItemId: target.menuItemId, variationId: target.variationId } : { menuItemId: row.productId };
  await db.marketplaceMenuLink.upsert({
    where: { clientId_provider_externalSku: key },
    create: { ...key, externalName: name ?? null, ...link, lastSeenAt: ctx.ports.clock.now() },
    update: link,
  });
  tellLinksChanged(ctx, row.clientId, row.provider as MarketplaceProvider, [sku]);
}
