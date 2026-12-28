import type { MarketplaceEngine } from "../core/engine";
import type { MarketplaceApiConfig } from "./http";
import { marketplaceRoutes, type MarketplaceRoute } from "./routes";

/**
 * `@12-apps/marketplace/server` — the engine's HTTP surface, jobs, MCP tools
 * and permissions, as wiring-contract values.
 *
 * ```ts
 * const engine = createMarketplaceEngine({ …ports, adapters });
 * const api = createApiMarketplace({ engine, copy, tenantBySlug, logger });
 * // api.routes: mount under `/api` (the hono adapter does it in one line)
 * ```
 */

/** What `createApiMarketplace` hands back: the routes, and the engine they serve. */
export interface ApiMarketplace {
  routes: MarketplaceRoute[];
  engine: MarketplaceEngine;
}

/** Build the route table over a mounted engine. */
export function createApiMarketplace(config: MarketplaceApiConfig): ApiMarketplace {
  if (!config.logger) {
    throw new Error("@12-apps/marketplace: the observability namespace needs a logger; pass `logger`.");
  }
  return { routes: marketplaceRoutes(config), engine: config.engine };
}

export type { MarketplaceActor, MarketplaceApiConfig } from "./http";
export type { MarketplaceRoute } from "./routes";
export type { MarketplaceLinkCopy, MarketplaceServerCopy } from "./copy";
export {
  MARKETPLACE_DECIDE,
  MARKETPLACE_MANAGE,
  MARKETPLACE_PERMISSIONS,
} from "./contribution";
export {
  MARKETPLACE_AVAILABILITY_ATTEMPTS,
  MARKETPLACE_FETCH_ORDER_ATTEMPTS,
  MARKETPLACE_JOBS,
  MARKETPLACE_OUTBOUND_ATTEMPTS,
  MARKETPLACE_SWEEP_QUEUE,
  type MarketplaceJobDeps,
} from "./jobs";
export { MARKETPLACE_AFTER_LINK_ATTEMPTS } from "./jobs-after-link";
export { MARKETPLACE_OPENING_HOURS_ATTEMPTS } from "./jobs-opening-hours";
export { MARKETPLACE_CATEGORIES_ATTEMPTS } from "./jobs-categories";
export {
  MARKETPLACE_MCP_TOOLS,
  decideMarketplaceOrdersBody,
  listMarketplaceAcceptancesQuery,
  listMarketplaceIntegrationsQuery,
  listMarketplaceMenuLinksQuery,
  marketplaceParams,
  upsertMarketplaceIntegrationsBody,
  upsertMarketplaceMenuLinksBody,
} from "./mcp";
export { readOpeningHoursQuery, sendOpeningHoursBody } from "./mcp-opening-hours";
export { listMarketplacePausesQuery, upsertMarketplacePausesBody } from "./mcp-pauses";
export { ORDER_NOT_PENDING_CODE } from "./routes";
export type { MarketplaceProblemCode } from "./copy";
