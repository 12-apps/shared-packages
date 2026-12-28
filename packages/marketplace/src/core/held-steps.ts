import type { MarketplaceAdapter } from "./adapter";
import { MARKETPLACE_OUTBOUND_JOB, enqueueOutbound, stepPayload, type OutboundJobPayload } from "./outbound-queue";
import type { EngineContext } from "./ports";
import { insertStatusRow, statusTable, type StatusRowStep, type StatusTable } from "./status-store";
import type { MarketplaceLifecycle } from "./types";

/**
 * The steps that wait for the store's confirm (FUT-5673, FUT-7708), for a
 * marketplace that states `statusAfterConfirm`: one rule for the `status` and
 * the `logistics` jobs.
 *
 * While the confirm is owed the job is retried, which covers a confirm that is
 * a little late. The confirm can also wait longer than the step's own three
 * attempts (FUT-7876: up to two minutes at a time). So the last attempt HOLDS
 * the step: a SENDING row whose claim key starts with `held:`, a step never
 * sent. {@link settleHeldSteps} is the only one that takes it further:
 *
 * - the confirm went through: the claim is taken over under a key of its own,
 *   predicated on the held one, and the step is queued once under it;
 * - the confirm failed, or the order ended: the row is dropped;
 * - still owed, or a cancellation request stands: left held.
 *
 * The marketplace may also announce the step itself while it is held: that is
 * news, never an echo of ours, and {@link dropAnnounced} lets the claim go.
 *
 * It runs after every confirm stamp, right after a step is held (the confirm
 * may have been stamped in between), and from the outbound sweep, which covers
 * a run that died on the way and a confirm whose last run threw.
 */

const HELD = "held:";
const RELEASED = "confirmed:";

interface GatedRow {
  orderId: string;
  confirmedAt?: Date | null;
  confirmFailedAt?: Date | null;
}

interface GateDeps {
  attempt: { attempt: number; maxAttempts: number };
  retryError: (message: string, retryAfterMs?: number) => Error;
}

const NEVER_TAKEN = "the marketplace never took the store's confirm";
/** Why a held step's run ends. */
export const CONFIRM_OWED = "the store's confirm has not reached the marketplace";

/** `send`, `hold` for the confirm, or why the run stops. */
export type ConfirmGate = "send" | "hold" | { stop: string };

/**
 * What the confirm lets a step's run do: `send`, `hold` (its last attempt with
 * the confirm still owed), or the reason it stops. Attempts left: throws a retry.
 */
export function confirmGate(row: GatedRow, adapter: MarketplaceAdapter, deps: GateDeps, what: string): ConfirmGate {
  if (!adapter.capabilities.statusAfterConfirm || row.confirmedAt) return "send";
  if (row.confirmFailedAt) return { stop: NEVER_TAKEN };
  if (deps.attempt.attempt < deps.attempt.maxAttempts) {
    throw deps.retryError(`${what} for order ${row.orderId}: ${CONFIRM_OWED} yet`);
  }
  return "hold";
}

/** An order, as a held step names it. */
interface HeldOrder {
  clientId: string;
  orderId: string;
  provider: string;
}

/** Hold a step for the confirm. A row that already stands for it is left as it is. */
export async function holdStep(ctx: EngineContext, table: StatusTable, order: HeldOrder, step: StatusRowStep, claimKey: string): Promise<void> {
  const { clientId, orderId, provider } = order;
  await insertStatusRow(table, { clientId, orderId, provider, step, source: "STORE", state: "SENDING", claimKey: `${HELD}${claimKey}` });
  await settleHeldSteps(ctx, order);
}

/** Whether a claim is a step still held. */
export function isHeld(claimKey: string | undefined): boolean {
  return claimKey?.startsWith(HELD) === true;
}

/** Let go of a claim nothing was sent under, so a later move of the same step can be told. */
async function dropClaim(table: StatusTable, where: { orderId: string; step: StatusRowStep; claimKey: string }): Promise<void> {
  const claim = { ...where, state: "SENDING" };
  if (table.deleteMany) await table.deleteMany({ where: claim });
  else await table.updateMany({ where: claim, data: { state: "FAILED" } });
}

/** What becomes of an order's held steps. */
async function fateOf(ctx: EngineContext, order: HeldOrder): Promise<"release" | "wait" | { drop: string }> {
  const db = await ctx.ports.db();
  const row = (await db.marketplaceAcceptance.findFirst({
    where: { orderId: order.orderId, clientId: order.clientId },
    select: { status: true, cancellationStatus: true, confirmedAt: true, confirmFailedAt: true },
  })) as { status: string; cancellationStatus: string | null; confirmedAt: Date | null; confirmFailedAt: Date | null } | null;
  if (row?.status !== "ACCEPTED") return { drop: `the order is ${row?.status ?? "gone"}, not ACCEPTED` };
  if (row.cancellationStatus !== null && row.cancellationStatus !== "FAILED") return "wait";
  if (row.confirmedAt) return "release";
  return row.confirmFailedAt ? { drop: NEVER_TAKEN } : "wait";
}

/** Take one held claim over and queue its step. False when another run took it first, or the queue refused. */
async function release(ctx: EngineContext, table: StatusTable, order: HeldOrder, held: { step: StatusRowStep; claimKey: string }): Promise<boolean> {
  const claimKey = `${RELEASED}${held.claimKey.slice(HELD.length)}`;
  const taken = await table.updateMany({
    where: { orderId: order.orderId, step: held.step, state: "SENDING", claimKey: held.claimKey },
    data: { claimKey },
  });
  if (taken.count === 0) return false;
  // Refused by the queue: the row is an ordinary claim now, and the outbound sweep queues it again.
  const dedupeKey = `${MARKETPLACE_OUTBOUND_JOB}:${held.step}:${order.orderId}:${claimKey}`;
  return enqueueOutbound(ctx, { clientId: order.clientId, orderId: order.orderId, claimKey, ...stepPayload(held.step) }, order.provider, dedupeKey);
}

/** The order's held claims. */
async function heldClaims(table: StatusTable, order: HeldOrder): Promise<{ step: StatusRowStep; claimKey: string }[]> {
  const sending = (await table.findMany({
    where: { orderId: order.orderId, clientId: order.clientId, source: "STORE", state: "SENDING" },
    select: { step: true, claimKey: true },
  })) as { step: StatusRowStep; claimKey: string }[];
  return sending.filter((row) => isHeld(row.claimKey));
}

async function settle(ctx: EngineContext, order: HeldOrder): Promise<number> {
  const table = statusTable(await ctx.ports.db());
  const held = table ? await heldClaims(table, order) : [];
  // The order is read AFTER its held rows: a confirm stamped meanwhile is seen here or by its own run.
  const fate = held.length > 0 ? await fateOf(ctx, order) : "wait";
  if (!table || fate === "wait") return 0;
  let queued = 0;
  for (const claim of held) {
    if (fate === "release") {
      queued += (await release(ctx, table, order, claim)) ? 1 : 0;
      continue;
    }
    await dropClaim(table, { orderId: order.orderId, ...claim });
    ctx.ports.logger.info(`${MARKETPLACE_OUTBOUND_JOB}: ${claim.step} for order ${order.orderId} not sent: ${fate.drop}`);
  }
  return queued;
}

/**
 * Take an order's held steps as far as its confirm allows (see the top of the
 * file); how many were queued. Never throws: the row stays, and the outbound
 * sweep comes back to it.
 */
export async function settleHeldSteps(ctx: EngineContext, order: HeldOrder): Promise<number> {
  if (!ctx.registry.get(order.provider)?.capabilities.statusAfterConfirm) return 0;
  try {
    return await settle(ctx, order);
  } catch (error) {
    ctx.ports.logger.error(`${MARKETPLACE_OUTBOUND_JOB}: the steps held for order ${order.orderId} were not settled; the outbound sweep will`, error);
    return 0;
  }
}

/** The held steps a marketplace's own word overtakes: a CONCLUDED ends every one, the courier's too. */
const OVERTAKEN: Record<MarketplaceLifecycle, readonly StatusRowStep[] | "all"> = {
  DISPATCHED: ["READY", "DISPATCHED"],
  COLLECTED: ["READY", "DISPATCHED", "HANDED_OVER"],
  CONCLUDED: "all",
};

/**
 * The marketplace announced where the order is: the held steps it overtakes are
 * let go, so its note can take the row and the confirm tells none of them.
 */
export async function dropAnnounced(ctx: EngineContext, table: StatusTable, order: HeldOrder, lifecycle: MarketplaceLifecycle): Promise<void> {
  if (!ctx.registry.get(order.provider)?.capabilities.statusAfterConfirm) return;
  const overtaken = OVERTAKEN[lifecycle];
  for (const claim of await heldClaims(table, order)) {
    if (overtaken === "all" || overtaken.includes(claim.step)) await dropClaim(table, { orderId: order.orderId, ...claim });
  }
}

/**
 * A released step whose first run was skipped sent nothing (the order no longer
 * holds the step, the store is disconnected): its claim is let go, as a step
 * told in time leaves no row.
 */
export async function dropSkippedRelease(ctx: EngineContext, payload: OutboundJobPayload, attempt: { attempt: number }): Promise<void> {
  const step: StatusRowStep | undefined = payload.logisticsStep ? `LOGISTICS_${payload.logisticsStep}` : payload.step;
  if (attempt.attempt !== 1 || !step || !payload.claimKey?.startsWith(RELEASED)) return;
  const table = statusTable(await ctx.ports.db());
  if (table) await dropClaim(table, { orderId: payload.orderId, step, claimKey: payload.claimKey });
}
