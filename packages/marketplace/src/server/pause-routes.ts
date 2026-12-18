import type { WireResponse, WireRoute } from "@12-apps/wiring";

import type {
  StoreMerchantUnavailable,
  StorePauseFailure,
  StorePauseOutcome,
  StorePauseProblem,
  StorePauseView,
} from "../core/merchant";
import { MARKETPLACE_MANAGE } from "./contribution";
import { iso, ok, parse, refuse, type MarketplaceActor, type MarketplaceApiConfig } from "./http";
import { listMarketplacePausesQuery, upsertMarketplacePausesBody } from "./mcp-pauses";

/**
 * The store card (FUT-7393), as HTTP, behind the connection permission:
 *
 * - `GET …/marketplace/pauses?provider=` — the store on the marketplace, its status and its closures;
 * - `PUT …/marketplace/pauses` — create and remove closures by hand, all-or-nothing, `validateOnly`.
 *
 * A removal is a row of the write, never a DELETE route. Refusals:
 * - 409 `NOT_SUPPORTED`/`NOT_CONNECTED`: no store card for this marketplace;
 * - 422 with `problems`: a row that cannot be written, nothing sent;
 * - 409 `PAUSE_TOO_RECENT`: the marketplace will not remove a pause yet;
 * - 502 `MARKETPLACE_FORBIDDEN` (its 403: no Merchant module) or `MARKETPLACE_REFUSED`;
 * - 503 `MARKETPLACE_UNREACHABLE`.
 * A failed write carries `row` (where it stopped) and `done` (what went out before).
 */

const PATH = "/admin/:tenantSlug/marketplace/pauses";

const pauseOut = (pause: StorePauseView) => ({ ...pause, start: iso(pause.start), end: iso(pause.end) });

const outcomeOut = (outcome: StorePauseOutcome) =>
  outcome.operation === "created" ? { operation: outcome.operation, pause: pauseOut(outcome.pause) } : outcome;

function unavailable(config: MarketplaceApiConfig, result: StoreMerchantUnavailable): WireResponse {
  return refuse(409, config.copy.pauses?.unavailable[result.code] ?? result.code, { code: result.code });
}

/** A marketplace refusal: its 403 is the app without access to the store, anything else a refusal. */
function refused(config: MarketplaceApiConfig, failure: { status: number; message: string }, extra: Record<string, unknown>): WireResponse {
  const code = failure.status === 403 ? "MARKETPLACE_FORBIDDEN" : "MARKETPLACE_REFUSED";
  const sentence = code === "MARKETPLACE_FORBIDDEN" ? config.copy.pauses?.forbidden : config.copy.pauses?.refused;
  return refuse(502, sentence ?? code, { code, marketplaceStatus: failure.status, marketplaceMessage: failure.message, ...extra });
}

/** The marketplace's answer as the routes word it, with anything extra beside it. */
function failed(config: MarketplaceApiConfig, failure: StorePauseFailure, extra: Record<string, unknown> = {}): WireResponse {
  const words = config.copy.pauses;
  if (failure.kind === "tooRecent") return refuse(409, words?.tooRecent ?? "PAUSE_TOO_RECENT", { code: "PAUSE_TOO_RECENT", ...extra });
  if (failure.kind === "retry") {
    return refuse(503, words?.tryAgain ?? "MARKETPLACE_UNREACHABLE", { code: "MARKETPLACE_UNREACHABLE", ...extra });
  }
  return refused(config, failure, extra);
}

function invalid(config: MarketplaceApiConfig, problems: readonly StorePauseProblem[]): WireResponse {
  return refuse(422, config.copy.nothingSaved, {
    problems: problems.map((problem) => ({
      path: ["rows", problem.row, problem.field],
      code: problem.code,
      message: config.copy.pauses?.problems[problem.code] ?? problem.code,
    })),
  });
}

/** An unknown provider, before anything is asked of the engine. */
function unknown(config: MarketplaceApiConfig, id: string): WireResponse | null {
  return config.engine.knows(id) ? null : refuse(422, config.copy.problems.UNKNOWN_PROVIDER, { code: "UNKNOWN_PROVIDER" });
}

function readRoute(config: MarketplaceApiConfig): WireRoute<MarketplaceActor> {
  return {
    method: "GET",
    path: PATH,
    permission: MARKETPLACE_MANAGE,
    handle: async ({ actor, query }) => {
      const parsed = parse(listMarketplacePausesQuery, query, config.copy);
      if (!parsed.ok) return parsed.response;
      const refusal = unknown(config, parsed.value.provider);
      if (refusal) return refusal;
      const result = await config.engine.storePauses({ clientId: actor.clientId, provider: parsed.value.provider });
      if (result.kind === "unavailable") return unavailable(config, result);
      if (result.kind !== "ok") return failed(config, result);
      return ok({ ...result.value, pauses: result.value.pauses.map(pauseOut) });
    },
  };
}

function writeRoute(config: MarketplaceApiConfig): WireRoute<MarketplaceActor> {
  return {
    method: "PUT",
    path: PATH,
    permission: MARKETPLACE_MANAGE,
    handle: async ({ actor, body }) => {
      const parsed = parse(upsertMarketplacePausesBody, body, config.copy);
      if (!parsed.ok) return parsed.response;
      const refusal = unknown(config, parsed.value.provider);
      if (refusal) return refusal;
      const rows = parsed.value.rows.map((row) =>
        row.operation === "remove"
          ? row
          : { operation: row.operation, description: row.description, start: row.start ? new Date(row.start) : null, end: new Date(row.end) },
      );
      const result = await config.engine.upsertStorePauses({
        clientId: actor.clientId,
        provider: parsed.value.provider,
        rows,
        validateOnly: parsed.value.validateOnly,
      });
      if (result.kind === "unavailable") return unavailable(config, result);
      if (result.kind === "invalid") return invalid(config, result.problems);
      if (result.kind === "failed") return failed(config, result.failure, { row: result.row, done: result.done.map(outcomeOut) });
      return ok({ validateOnly: result.validateOnly, rows: result.rows.map(outcomeOut) });
    },
  };
}

/** The store-card routes, in mount order. */
export function pauseRoutes(config: MarketplaceApiConfig): WireRoute<MarketplaceActor>[] {
  return [readRoute(config), writeRoute(config)];
}
