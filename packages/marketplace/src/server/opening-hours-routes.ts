import type { WireResponse, WireRoute } from "@12-apps/wiring";

import type { OpeningHoursView, ReadOpeningHoursResult } from "../core/opening-hours";
import { MARKETPLACE_MANAGE } from "./contribution";
import { iso, ok, parse, refuse, type MarketplaceActor, type MarketplaceApiConfig } from "./http";
import { readOpeningHoursQuery, sendOpeningHoursBody } from "./mcp-opening-hours";

/**
 * The store's week on each marketplace (FUT-7394), as HTTP, behind the
 * connection permission:
 *
 * - `GET …/marketplace/opening-hours` — where the last send stands on each
 *   marketplace, as recorded (no call goes out);
 * - `GET …/marketplace/opening-hours/live?provider=` — the week the
 *   marketplace holds now: one live read;
 * - `POST …/marketplace/opening-hours` — send the store's week again
 *   (`{ provider? }`); the host's own save sends it without this.
 *
 * Refusals of the live read: 409 `NOT_SUPPORTED`/`NOT_CONNECTED`; 502
 * `MARKETPLACE_FORBIDDEN` (its 403) or `MARKETPLACE_REFUSED`; 503
 * `MARKETPLACE_UNREACHABLE`.
 */

const PATH = "/admin/:tenantSlug/marketplace/opening-hours";

const viewOut = (view: OpeningHoursView) => ({
  ...view,
  requestedAt: iso(view.requestedAt),
  sentAt: iso(view.sentAt),
  failedAt: iso(view.failedAt),
});

function failed(config: MarketplaceApiConfig, result: Exclude<ReadOpeningHoursResult, { kind: "ok" }>): WireResponse {
  const words = config.copy.openingHours;
  if (result.kind === "unavailable") return refuse(409, words?.unavailable[result.code] ?? result.code, { code: result.code });
  if (result.kind === "retry") return refuse(503, words?.tryAgain ?? "MARKETPLACE_UNREACHABLE", { code: "MARKETPLACE_UNREACHABLE" });
  const code = result.status === 403 ? "MARKETPLACE_FORBIDDEN" : "MARKETPLACE_REFUSED";
  const sentence = code === "MARKETPLACE_FORBIDDEN" ? words?.forbidden : words?.refused;
  return refuse(502, sentence ?? code, { code, marketplaceStatus: result.status, marketplaceMessage: result.message });
}

function unknown(config: MarketplaceApiConfig, id: string | undefined): WireResponse | null {
  if (id === undefined || config.engine.knows(id)) return null;
  return refuse(422, config.copy.problems.UNKNOWN_PROVIDER, { code: "UNKNOWN_PROVIDER" });
}

function stateRoute(config: MarketplaceApiConfig): WireRoute<MarketplaceActor> {
  return {
    method: "GET",
    path: PATH,
    permission: MARKETPLACE_MANAGE,
    handle: async ({ actor }) => ok({ marketplaces: (await config.engine.openingHoursState(actor.clientId)).map(viewOut) }),
  };
}

function liveRoute(config: MarketplaceApiConfig): WireRoute<MarketplaceActor> {
  return {
    method: "GET",
    path: `${PATH}/live`,
    permission: MARKETPLACE_MANAGE,
    handle: async ({ actor, query }) => {
      const parsed = parse(readOpeningHoursQuery, query, config.copy);
      if (!parsed.ok) return parsed.response;
      const refusal = unknown(config, parsed.value.provider);
      if (refusal) return refusal;
      const result = await config.engine.readOpeningHours({ clientId: actor.clientId, provider: parsed.value.provider });
      if (result.kind !== "ok") return failed(config, result);
      return ok({ ...result.value, readAt: result.value.readAt.toISOString() });
    },
  };
}

function sendRoute(config: MarketplaceApiConfig): WireRoute<MarketplaceActor> {
  return {
    method: "POST",
    path: PATH,
    permission: MARKETPLACE_MANAGE,
    handle: async ({ actor, body }) => {
      const parsed = parse(sendOpeningHoursBody, body, config.copy);
      if (!parsed.ok) return parsed.response;
      const refusal = unknown(config, parsed.value.provider);
      if (refusal) return refusal;
      const result = await config.engine.sendOpeningHours({
        clientId: actor.clientId,
        ...(parsed.value.provider ? { provider: parsed.value.provider } : {}),
      });
      return ok(result);
    },
  };
}

/** The opening-hours routes, in mount order. */
export function openingHoursRoutes(config: MarketplaceApiConfig): WireRoute<MarketplaceActor>[] {
  return [stateRoute(config), liveRoute(config), sendRoute(config)];
}
