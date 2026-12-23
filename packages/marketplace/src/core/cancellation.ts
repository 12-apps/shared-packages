import type { AcceptanceStatus, CancellationStatus } from "./acceptance";
import type { CancellationReason, MarketplaceAdapter } from "./adapter";
import { failedRequestData, tellCancellationFailed } from "./cancellation-outcome";
import type { EngineContext } from "./ports";
import { reasonsForOrder, resolveReason } from "./registry";
import type { MarketplaceProvider } from "./types";

/**
 * The store's own CANCELLATION REQUEST — the half of a refusal that must reach
 * the marketplace. Lives on the acceptance row:
 *
 *     null ──refuse/cancel──▶ PENDING ──job 2xx──▶ REQUESTED ──event──▶ CONFIRMED
 *                                │   ├──job 4xx / last attempt / event──▶ FAILED (REFUSED) ──event──▶ CONFIRMED
 *                                │   └──past the window (sweep)──▶ FAILED (TIMEOUT)
 *                                └──event (the marketplace cancelled)──▶ CONFIRMED
 *
 * CONFIRMED is terminal; every write is predicated on the statuses it may come
 * from, so an out-of-order event cannot undo it. A FAILED request stands for
 * nothing: the order may be decided again, or the cancellation asked again
 * (FUT-4758: a refused or timed-out request leaves the order as it was).
 */

/** No request of the store's is waiting on the marketplace: never asked, or asked and FAILED. */
function noStandingRequest(cancellationStatus: string | null): boolean {
  return cancellationStatus === null || cancellationStatus === "FAILED";
}

/** The same, as the `where` a claim is predicated on. */
export const NO_STANDING_REQUEST = { OR: [{ cancellationStatus: null }, { cancellationStatus: "FAILED" }] } as const;

/** Why a decision (or a store cancellation) was refused. Vocabulary, not copy. */
export type DecisionProblemCode =
  | "DUPLICATE"
  | "NOT_FOUND"
  | "ALREADY_DECIDED"
  | "EXPIRED"
  | "CONFLICT"
  | "INVALID_REASON"
  | "ITEMS_REQUIRED"
  | "UNKNOWN_ITEM"
  | "HOST_REFUSED";

/** One refusal, with the path of the input it is about. Nothing was written. */
export interface DecisionProblem {
  path: (string | number)[];
  code: DecisionProblemCode;
  /** The row's current status, for NOT-pending refusals (ALREADY_DECIDED, EXPIRED). */
  status?: AcceptanceStatus;
  /** The marketplace's codes, for INVALID_REASON. */
  validCodes?: string[];
  /** The host's own refusal, for HOST_REFUSED. */
  host?: { code: string; message: string; details?: unknown };
}

/** The acceptance row a claim reads first. */
export interface ClaimRow {
  orderId: string;
  provider: string;
  status: string;
  cancellationStatus: string | null;
  lineSkus: unknown;
  /** The order's own reasons, when the marketplace lists them per order (FUT-5984). */
  cancellationReasons?: unknown;
  /** Who carries the order (null: a take-out): it decides which static reasons apply (FUT-7708). */
  deliveredBy: string | null;
}

export const CLAIM_SELECT = {
  orderId: true,
  provider: true,
  status: true,
  cancellationStatus: true,
  lineSkus: true,
  cancellationReasons: true,
  deliveredBy: true,
} as const;

/** The refusal a row that is no longer on the clock earns, or null. */
export function notPendingProblem(
  row: ClaimRow | undefined | null,
  path: (string | number)[],
  allowed: readonly string[] = ["AWAITING"],
): DecisionProblem | null {
  if (!row) return { path: [...path, "orderId"], code: "NOT_FOUND" };
  if (allowed.includes(row.status) && noStandingRequest(row.cancellationStatus)) return null;
  const status = row.status as AcceptanceStatus;
  return { path: [...path, "orderId"], code: status === "EXPIRED" ? "EXPIRED" : "ALREADY_DECIDED", status };
}

/** What a refusal stamps, and with which reason and SKUs. */
export interface CancellationPlan {
  status: CancellationStatus | null;
  reason: CancellationReason | null;
  skus: string[];
}

function lineSkusOf(row: ClaimRow): Set<string> | null {
  return Array.isArray(row.lineSkus) ? new Set(row.lineSkus.map(String)) : null;
}

/** Every refusal the named SKUs earn: none when the reason needs some, an unknown one. */
function skuProblems(
  reason: CancellationReason | null,
  skus: string[],
  row: ClaimRow,
  path: (string | number)[],
): DecisionProblem[] {
  if (reason?.needsItems && skus.length === 0) return [{ path: [...path, "offendingSkus"], code: "ITEMS_REQUIRED" }];
  const known = lineSkusOf(row);
  // A row from before `line_skus` existed cannot be checked; its SKUs pass.
  if (!known) return [];
  return skus.flatMap((sku, index) =>
    known.has(sku) ? [] : [{ path: [...path, "offendingSkus", index], code: "UNKNOWN_ITEM" as const }],
  );
}

/** The refusal of a named code that is not the marketplace's, or null. */
function invalidReasonProblem(
  adapter: MarketplaceAdapter,
  reason: CancellationReason | null,
  input: { code: string | null | undefined; row: ClaimRow },
  path: (string | number)[],
): DecisionProblem | null {
  if (input.code === null || input.code === undefined || reason) return null;
  const validCodes = reasonsForOrder(adapter, input.row.cancellationReasons, input.row.deliveredBy).map((candidate) => candidate.code);
  return { path: [...path, "reasonCode"], code: "INVALID_REASON", validCodes };
}

/**
 * Plan the cancellation half of a refusal, or say what is wrong with it.
 *
 * - No adapter (a provider nobody registers any more): nothing goes out.
 * - The code must be the marketplace's; with none, its first reason is taken.
 * - A reason that `needsItems` needs offending SKUs, each one of the order's.
 * - An API that cannot cancel — at all, or after an accept — stamps FAILED at
 *   once: the request cannot be made from here, and FAILED is what puts the
 *   adapter's app link in front of a person.
 * - Otherwise PENDING, for the outbound job.
 */
export function planCancellation(
  adapter: MarketplaceAdapter | null,
  input: { reasonCode?: string | null; offendingSkus?: readonly string[] },
  row: ClaimRow,
  path: (string | number)[],
): CancellationPlan | DecisionProblem[] {
  if (!adapter) return { status: null, reason: null, skus: [] };
  // The order's own reasons when the marketplace listed them, else the static ones that apply to it (FUT-5984).
  const reason = resolveReason(adapter, input.reasonCode, row.cancellationReasons, row.deliveredBy);
  const invalid = invalidReasonProblem(adapter, reason, { code: input.reasonCode, row }, path);
  if (invalid) return [invalid];
  const skus = [...new Set(input.offendingSkus ?? [])];
  const problems = skuProblems(reason, skus, row, path);
  if (problems.length > 0) return problems;
  const { apiCancel, cancelAfterAccept } = adapter.capabilities;
  const canAsk = apiCancel && reason !== null && (row.status === "AWAITING" || cancelAfterAccept);
  return { status: canAsk ? "PENDING" : "FAILED", reason, skus };
}

/** The columns one refusal writes, from the status it leaves. */
export function refusalData(plan: CancellationPlan, fromStatus: string, now: Date): Record<string, unknown> {
  return {
    status: "REJECTED",
    // An accepted row keeps the instant it was accepted; a row leaving the
    // clock is acknowledged now (the table's CHECK pairs the two).
    ...(fromStatus === "AWAITING" ? { acknowledgedAt: now } : {}),
    cancellationStatus: plan.status,
    cancellationReasonCode: plan.reason?.code ?? null,
    cancellationOffendingSkus: plan.skus.length > 0 ? plan.skus : null,
    cancellationRequestedAt: plan.status === "PENDING" ? now : null,
    // FAILED here means the adapter has no cancellation API to call: the marketplace's own limit, REFUSED.
    cancellationFailureReason: plan.status === "FAILED" ? "REFUSED" : null,
  };
}

/**
 * The columns the store's own cancellation REQUEST writes (FUT-4758): the
 * request alone. The decision status stays as it is (AWAITING or ACCEPTED)
 * while the marketplace answers, so a refused or timed-out request leaves the
 * order acceptable and still on the acceptance clock; only the marketplace's
 * confirmation moves it to REJECTED.
 */
export function requestData(plan: CancellationPlan, now: Date): Record<string, unknown> {
  return {
    cancellationStatus: plan.status,
    cancellationReasonCode: plan.reason?.code ?? null,
    cancellationOffendingSkus: plan.skus.length > 0 ? plan.skus : null,
    cancellationRequestedAt: plan.status === "PENDING" ? now : null,
    // FAILED here means the adapter has no cancellation API to call: the marketplace's own limit, REFUSED.
    cancellationFailureReason: plan.status === "FAILED" ? "REFUSED" : null,
  };
}

/**
 * The marketplace refused the store's cancellation request: its denial event.
 * FAILED (REFUSED),
 * from PENDING or REQUESTED only: CONFIRMED is terminal, so a refusal arriving
 * after the cancellation changes nothing. The host hears it once, from the
 * call that moved the row. Returns whether a row moved.
 */
export async function failCancellationRequest(
  ctx: EngineContext,
  input: { clientId: string; provider: MarketplaceProvider; externalOrderId: string },
): Promise<boolean> {
  const db = await ctx.ports.db();
  const where = { clientId: input.clientId, provider: input.provider, externalOrderId: input.externalOrderId };
  const row = (await db.marketplaceAcceptance.findFirst({ where, select: { orderId: true } })) as { orderId: string } | null;
  if (!row) return false;
  const moved = await db.marketplaceAcceptance.updateMany({
    where: { ...where, cancellationStatus: { in: ["PENDING", "REQUESTED"] } },
    data: failedRequestData("REFUSED"),
  });
  if (moved.count === 0) return false;
  ctx.ports.publishChanged(input.clientId);
  await tellCancellationFailed(ctx, input.clientId, row.orderId, "REFUSED");
  return true;
}
