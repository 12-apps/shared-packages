import type { EngineContext } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * Tell the host which menu links the ENGINE wrote by itself (FUT-9152). A
 * write the host asked for (`upsertMenuLinks`, `setMenuLink`) answers its
 * caller, so the host already knows of it; these two have no caller to answer:
 * the link a publish makes, and the row of an SKU an order brought unmapped.
 */

/** One link by its key inside a store: the marketplace, and the SKU its orders carry. */
export interface MarketplaceLinkKey {
  provider: MarketplaceProvider;
  externalSku: string;
}

/** The ports' optional half for the links the engine writes by itself. */
export interface LinksChangedPorts {
  /**
   * OPTIONAL (FUT-9152). The engine wrote these links by itself: a publish
   * linked its SKU, or an order brought SKUs that nothing is mapped to (the
   * first time, and at each later order, which moves `lastSeenAt`). Never
   * called for a mapped SKU an order merely carried again. Called once the
   * write is in the database, one call per publish or order, each SKU once.
   * Fire-and-forget: the engine never waits for it, and a throw or a rejection
   * is logged. Absent: a screen sees the links at its next read.
   */
  publishLinksChanged?: (clientId: string, links: readonly MarketplaceLinkKey[]) => void | Promise<void>;
}

/** Hand the host the links written for one marketplace. Never throws, never waits. */
export function tellLinksChanged(ctx: EngineContext, clientId: string, provider: MarketplaceProvider, skus: readonly string[]): void {
  if (skus.length === 0) return;
  const links = [...new Set(skus)].map((externalSku) => ({ provider, externalSku }));
  const tell = async () => {
    try {
      await ctx.ports.publishLinksChanged?.(clientId, links);
    } catch (error) {
      ctx.ports.logger.warn(`marketplace: publishLinksChanged threw for ${links.length} ${provider} link(s)`, error);
    }
  };
  void tell();
}
