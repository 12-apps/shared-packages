import { randomUUID } from "node:crypto";

import type { AdapterCallContext, OutboundResult } from "./adapter";
import { readOutboundConnection } from "./integration";
import type {
  MarketplaceMerchantAdapter,
  MarketplaceMerchantApi,
  MerchantDetails,
  MerchantInterruption,
  MerchantStatus,
} from "./merchant-port";
import { heldIds } from "./pause-retired";
import { hasPauseTable, readPause } from "./pause-store";
import type { EngineContext } from "./ports";

/**
 * The store card's engine half (FUT-7393): the store as the marketplace sees
 * it, and the closures a person sets on it by hand.
 *
 * - {@link MarketplaceMerchantEngine.storePauses} reads the details, the
 *   status and the closures in parallel, and marks the ones the store's
 *   automatic pause (`pauseStore`) holds (`./pause-job.ts`): those are read-only here.
 * - {@link MarketplaceMerchantEngine.upsertStorePauses} is the one write: rows
 *   that `create` or `remove` a closure, every row checked before anything is
 *   sent, `validateOnly` supported. A row that removes an automatic closure is
 *   refused, so the automatic pause stays its own.
 *
 * The marketplace itself cannot take a batch back: a call that fails after
 * other rows went out answers `failed` with the rows already done.
 */

/** Why there is no store card for this marketplace. */
export type StoreMerchantUnavailableCode = "NOT_SUPPORTED" | "NOT_CONNECTED";

export interface StoreMerchantUnavailable {
  kind: "unavailable";
  code: StoreMerchantUnavailableCode;
}

/** One closure on the marketplace, as the card lists it. */
export interface StorePauseView extends MerchantInterruption {
  /** The store's automatic pause (`pauseStore`) holds it: shown, never removed from here. */
  automatic: boolean;
}

export interface StoreMerchantView {
  provider: string;
  merchant: MerchantDetails;
  status: MerchantStatus;
  pauses: StorePauseView[];
}

type Failure = Exclude<OutboundResult, { kind: "accepted" }>;

export type StorePausesResult = { kind: "ok"; value: StoreMerchantView } | StoreMerchantUnavailable | Failure;

/** One row of the write. */
export type StorePauseRowInput =
  | { operation: "create"; description: string; start?: Date | null; end: Date }
  | { operation: "remove"; id: string };

export interface UpsertStorePausesInput {
  clientId: string;
  provider: string;
  rows: readonly StorePauseRowInput[];
  validateOnly?: boolean;
}

export type StorePauseProblemCode = "END_NOT_AFTER_START" | "END_IN_PAST" | "AUTOMATIC_PAUSE" | "REPEATED_ID";

export interface StorePauseProblem {
  row: number;
  field: "end" | "id";
  code: StorePauseProblemCode;
}

/** What one row did. */
export type StorePauseOutcome = { operation: "created"; pause: StorePauseView } | { operation: "removed"; id: string };

/** Why the write stopped at `row`: the marketplace's answer, or a closure it will not remove yet. */
export type StorePauseFailure = Failure | { kind: "tooRecent" };

export type UpsertStorePausesResult =
  | { kind: "saved"; validateOnly: boolean; rows: StorePauseOutcome[] }
  | { kind: "invalid"; problems: StorePauseProblem[] }
  | { kind: "failed"; row: number; failure: StorePauseFailure; done: StorePauseOutcome[] }
  | StoreMerchantUnavailable;

/** The engine's store-card half (`MarketplaceEngine` extends it). */
export interface MarketplaceMerchantEngine {
  /** The store on the marketplace, its status and its closures. Never throws for the marketplace's answers. */
  storePauses(input: { clientId: string; provider: string }): Promise<StorePausesResult>;
  /** Create and remove closures by hand, all rows checked first; `validateOnly` sends nothing. */
  upsertStorePauses(input: UpsertStorePausesInput): Promise<UpsertStorePausesResult>;
}

interface MerchantCall {
  api: MarketplaceMerchantApi;
  call: AdapterCallContext;
  merchantId: string;
}

/** The live connection's merchant id and a call context; or why there is none (FUT-7394 shares it). */
export async function connectedCall(
  ctx: EngineContext,
  clientId: string,
  provider: string,
): Promise<{ call: AdapterCallContext; merchantId: string } | StoreMerchantUnavailable> {
  const db = await ctx.ports.db();
  const integration = (await db.marketplaceIntegration.findUnique({
    where: { clientId_provider: { clientId, provider } },
    select: { externalMerchantId: true, enabled: true, archivedAt: true },
  })) as { externalMerchantId: string | null; enabled: boolean; archivedAt: Date | null } | null;
  if (!integration?.externalMerchantId || !integration.enabled || integration.archivedAt) {
    return { kind: "unavailable", code: "NOT_CONNECTED" };
  }
  const connection = await readOutboundConnection(ctx, clientId, provider);
  if (!connection) return { kind: "unavailable", code: "NOT_CONNECTED" };
  return {
    merchantId: integration.externalMerchantId,
    call: { http: ctx.ports.http, tokens: ctx.tokens, now: ctx.ports.clock.now(), ...connection },
  };
}

/** The capability, the live connection's merchant id and a call context; or why there is none. */
async function merchantCall(ctx: EngineContext, clientId: string, provider: string): Promise<MerchantCall | StoreMerchantUnavailable> {
  const adapter = ctx.registry.get(provider) as (MarketplaceMerchantAdapter & object) | null;
  const api = adapter?.merchant;
  if (!api) return { kind: "unavailable", code: "NOT_SUPPORTED" };
  const target = await connectedCall(ctx, clientId, provider);
  return "kind" in target ? target : { api, ...target };
}

/** The closure ids the store's automatic pause holds on this marketplace. */
async function automaticIds(ctx: EngineContext, clientId: string, provider: string): Promise<Set<string>> {
  if (!hasPauseTable(await ctx.ports.db())) return new Set();
  const row = await readPause(ctx, clientId, provider);
  return new Set(row ? heldIds(row) : []);
}

async function storePauses(ctx: EngineContext, input: { clientId: string; provider: string }): Promise<StorePausesResult> {
  const target = await merchantCall(ctx, input.clientId, input.provider);
  if ("kind" in target) return target;
  const { api, call, merchantId } = target;
  const [details, status, list, automatic] = await Promise.all([
    api.details(call, merchantId),
    api.status(call, merchantId),
    api.interruptions(call, merchantId),
    automaticIds(ctx, input.clientId, input.provider),
  ]);
  if (details.kind !== "ok") return details;
  if (status.kind !== "ok") return status;
  if (list.kind !== "ok") return list;
  const pauses = list.value
    .map((entry) => ({ ...entry, automatic: automatic.has(entry.id) }))
    .sort((a, b) => (a.start?.getTime() ?? 0) - (b.start?.getTime() ?? 0));
  return { kind: "ok", value: { provider: input.provider, merchant: details.value, status: status.value, pauses } };
}

function createProblem(row: Extract<StorePauseRowInput, { operation: "create" }>, index: number, now: Date): StorePauseProblem | null {
  if (row.end.getTime() <= now.getTime()) return { row: index, field: "end", code: "END_IN_PAST" };
  if (row.start && row.end.getTime() <= row.start.getTime()) return { row: index, field: "end", code: "END_NOT_AFTER_START" };
  return null;
}

/** Every problem of every row, before anything is sent. */
function problemsOf(rows: readonly StorePauseRowInput[], automatic: Set<string>, now: Date): StorePauseProblem[] {
  const seen = new Set<string>();
  return rows.flatMap((row, index): StorePauseProblem[] => {
    if (row.operation === "create") return [createProblem(row, index, now)].filter((problem) => problem !== null);
    const repeated = seen.has(row.id);
    seen.add(row.id);
    if (automatic.has(row.id)) return [{ row: index, field: "id", code: "AUTOMATIC_PAUSE" }];
    return repeated ? [{ row: index, field: "id", code: "REPEATED_ID" }] : [];
  });
}

/** One row sent: what it did, or why the write stops there. */
async function sendRow(target: MerchantCall, row: StorePauseRowInput): Promise<StorePauseOutcome | StorePauseFailure> {
  const { api, call, merchantId } = target;
  if (row.operation === "remove") {
    const removed = await api.removeInterruption(call, merchantId, row.id);
    if (removed.kind !== "ok") return removed;
    return removed.value === "tooRecent" ? { kind: "tooRecent" } : { operation: "removed", id: row.id };
  }
  // A start already past (or none) is now: a closure cannot begin before it is made.
  const start = row.start && row.start.getTime() > call.now.getTime() ? row.start : call.now;
  const created = await api.interrupt(call, merchantId, { key: randomUUID(), description: row.description, start, end: row.end });
  if (created.kind !== "ok") return created;
  return { operation: "created", pause: { ...created.value, automatic: false } };
}

async function upsertStorePauses(ctx: EngineContext, input: UpsertStorePausesInput): Promise<UpsertStorePausesResult> {
  const target = await merchantCall(ctx, input.clientId, input.provider);
  if ("kind" in target) return target;
  const automatic = await automaticIds(ctx, input.clientId, input.provider);
  const problems = problemsOf(input.rows, automatic, target.call.now);
  if (problems.length > 0) return { kind: "invalid", problems };
  const validateOnly = input.validateOnly === true;
  if (validateOnly) return { kind: "saved", validateOnly, rows: [] };
  const done: StorePauseOutcome[] = [];
  for (const [index, row] of input.rows.entries()) {
    const outcome = await sendRow(target, row);
    if ("kind" in outcome) return { kind: "failed", row: index, failure: outcome, done };
    done.push(outcome);
  }
  return { kind: "saved", validateOnly, rows: done };
}

/** Bind the store-card half to the engine's context. */
export function merchantEngine(ctx: EngineContext): MarketplaceMerchantEngine {
  return {
    storePauses: (input) => storePauses(ctx, input),
    upsertStorePauses: (input) => upsertStorePauses(ctx, input),
  };
}
