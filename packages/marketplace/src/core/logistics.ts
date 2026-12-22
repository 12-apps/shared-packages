import type { AdapterCallContext, MarketplaceAdapter, MarketplaceCredentials, OutboundOrderRef, OutboundResult } from "./adapter";
import type { OutboundConnection } from "./integration";
import { readOutboundConnection } from "./integration";
import { MARKETPLACE_OUTBOUND_JOB, type OutboundJobPayload } from "./outbound-queue";
import type { MarketplaceAppCredentialsPort } from "./linking-port";
import type { EngineContext } from "./ports";
import { insertStatusRow, readStatusRows, settleStatusRow, statusTable, type StatusRow, type StatusRowStep } from "./status-store";
import { SWEPT_JOBS, waitThatFits } from "./retry-wait";

/**
 * The store's OWN courier carrying a marketplace order, reported to the
 * marketplace (FUT-5988, FUT-6166): iFood's Logistics module, so the buyer
 * follows the delivery in the marketplace's app.
 *
 * The host says the courier reached a step (`informLogistics`, one enqueue);
 * the `marketplace.outbound` job, action `logistics`, sends every step still
 * owed up to it, in the marketplace's one order, each under its own claim row
 * in the status table (`LOGISTICS_<STEP>`, unique per order and step, so a
 * step is never sent twice). Only for an ACCEPTED order the store carries
 * itself (`deliveredBy: MERCHANT`), only when the adapter has a Logistics
 * half and the host configured the Logistics app's credentials
 * (`logisticsCredentials`, the software's own app, never the store's PDV
 * credentials). The courier's name and phone are read from the host at send
 * time (`order.logisticsDriver`), never carried in the job's payload.
 *
 * A step that fails (a final refusal, or the last attempt) is FAILED and the
 * chain stops there: the marketplace refuses a later step out of order. A
 * failure never touches the order.
 */

/** The steps, in the one order a marketplace takes them. */
export const LOGISTICS_STEPS = ["ASSIGNED", "GOING_TO_ORIGIN", "ARRIVED_AT_ORIGIN", "DISPATCHED", "ARRIVED_AT_DESTINATION"] as const;

export type LogisticsStep = (typeof LOGISTICS_STEPS)[number];

/** How the courier travels, as the marketplace is told. */
export type LogisticsVehicle = "MOTORCYCLE" | "CAR" | "BICYCLE" | "ON_FOOT" | "SCOOTER";

/** Who carries the order, read from the host when ASSIGNED is sent. */
export interface LogisticsDriver {
  name: string;
  phone: string;
  vehicle: LogisticsVehicle;
}

/** An adapter's Logistics half: the wire calls, nothing else. */
export interface MarketplaceLogistics {
  assignDriver(ctx: AdapterCallContext, order: OutboundOrderRef, driver: LogisticsDriver): Promise<OutboundResult | { kind: "invalid"; reason: string }>;
  step(ctx: AdapterCallContext, order: OutboundOrderRef, step: Exclude<LogisticsStep, "ASSIGNED">): Promise<OutboundResult>;
  /** OPTIONAL (FUT-6167). The customer's delivery code, typed by the courier at the door. */
  verifyDeliveryCode?(ctx: AdapterCallContext, order: OutboundOrderRef, code: string): Promise<DeliveryCodeAnswer>;
}

/**
 * What the marketplace said of the customer's delivery code (FUT-6167).
 * UNAVAILABLE is never a refusal of the close: the host closes and records it.
 */
export type DeliveryCodeAnswer =
  | { kind: "VERIFIED" }
  /** Wrong, or not a code at all: the courier may type it again. */
  | { kind: "WRONG_CODE" }
  /** The marketplace never asked this order for a code. */
  | { kind: "NOT_REQUESTED" }
  | { kind: "UNAVAILABLE"; reason: string };

/** The adapter's Logistics half (`MarketplaceAdapter` extends it). */
export interface LogisticsAdapter {
  /** OPTIONAL (FUT-6166). The store's own courier reported to the marketplace. */
  readonly logistics?: MarketplaceLogistics;
}

/** The order port's Logistics half (`MarketplaceOrderPort` extends it). */
export interface LogisticsOrderPort {
  /**
   * OPTIONAL (FUT-6166). The store's courier carrying the order, read before a
   * Logistics run claims anything while ASSIGNED is still owed, or null when none
   * is. Null or absent: the run is skipped and claims nothing. Answer null after
   * the host's undo of a dispatch (ADOPTING §16).
   */
  logisticsDriver?(clientId: string, orderId: string): Promise<LogisticsDriver | null>;
  /**
   * OPTIONAL (FUT-6167). The marketplace asked the customer's delivery code for
   * an ACCEPTED order: store it, so the courier's close asks for the code.
   * Idempotent: a redelivery calls it again. Absent: the event is ignored.
   */
  onDeliveryCodeRequested?(clientId: string, orderId: string): Promise<void>;
}

/** The host's Logistics ports (`MarketplacePorts` extends it). */
export interface LogisticsPorts {
  /**
   * OPTIONAL (FUT-6166). The software's Logistics app on this marketplace (a
   * separate app from the one that links stores), or null. Absent or null: no
   * Logistics step is ever sent.
   */
  logisticsCredentials?: MarketplaceAppCredentialsPort;
}

/** What the host says when its courier reaches a step. */
export interface InformLogisticsInput {
  clientId: string;
  orderId: string;
  step: LogisticsStep;
  /** The move's instant: it keys the job and owns the claims it makes. */
  at: Date;
  /**
   * Hold the job this long (the host's undo window): a move undone inside it
   * leaves the order with no courier, and the job then sends nothing.
   */
  delayMs?: number;
}

/** The status-table step a Logistics claim is stored under. */
export const LOGISTICS_ROW_PREFIX = "LOGISTICS_";

const rowStep = (step: LogisticsStep): StatusRowStep => `${LOGISTICS_ROW_PREFIX}${step}` as StatusRowStep;

/** The dedupe key of one move. */
function logisticsDedupeKey(step: LogisticsStep, orderId: string, at: Date): string {
  return `${MARKETPLACE_OUTBOUND_JOB}:logistics:${step}:${orderId}:${at.getTime()}`;
}

/** One enqueue, never a statement, never thrown (as `informStatus`). */
async function informLogistics(ctx: EngineContext, input: InformLogisticsInput): Promise<boolean> {
  const payload: OutboundJobPayload = {
    clientId: input.clientId,
    orderId: input.orderId,
    action: "logistics",
    logisticsStep: input.step,
    // The step is in the key: two moves at one instant never share a claim.
    claimKey: `${input.step}:${input.at.getTime()}`,
  };
  try {
    const options = {
      dedupeKey: logisticsDedupeKey(input.step, input.orderId, input.at),
      ...(input.delayMs === undefined ? {} : { delayMs: input.delayMs }),
    };
    const outcome = await ctx.ports.enqueue.enqueue(MARKETPLACE_OUTBOUND_JOB, payload, options);
    if (!outcome.enqueued) ctx.ports.logger.warn(`${MARKETPLACE_OUTBOUND_JOB}: logistics ${input.step} for order ${input.orderId} was not queued`);
    return outcome.enqueued;
  } catch (error) {
    ctx.ports.logger.warn(
      `${MARKETPLACE_OUTBOUND_JOB}: logistics ${input.step} for order ${input.orderId} was not queued: ` +
        (error instanceof Error ? error.message : String(error)),
    );
    return false;
  }
}

/** The engine's Logistics half (`MarketplaceEngine` extends it). */
export interface MarketplaceLogisticsEngine {
  /**
   * The store's own courier reached a step (FUT-6166): ONE enqueue of the
   * `marketplace.outbound` job, action `logistics`, which sends every step
   * still owed up to it. Never throws. True when the queue took it.
   */
  informLogistics(input: InformLogisticsInput): Promise<boolean>;
}

export function logisticsEngine(ctx: EngineContext): MarketplaceLogisticsEngine {
  return { informLogistics: (input) => informLogistics(ctx, input) };
}

/** What the job reads of the acceptance row. */
interface LogisticsJobRow {
  confirmedAt?: Date | null;
  confirmFailedAt?: Date | null;
  orderId: string;
  provider: string;
  status: string;
  cancellationStatus: string | null;
  deliveredBy: string | null;
}

type LogisticsJobOutcome =
  | { kind: "skipped"; reason: string }
  | { kind: "done"; action: "logistics" }
  | { kind: "failed"; action: "logistics"; reason: string };

interface LogisticsJobDeps {
  attempt: { attempt: number; maxAttempts: number };
  ref: OutboundOrderRef;
  retryError: (message: string, retryAfterMs?: number) => Error;
}

const skipped = (reason: string): LogisticsJobOutcome => ({ kind: "skipped", reason });

/** Why the order is not one to report, or null. */
function orderSkip(row: LogisticsJobRow, adapter: MarketplaceAdapter): string | null {
  if (!adapter.logistics) return "the marketplace has no Logistics half";
  if (row.deliveredBy !== "MERCHANT") return "the store does not carry this order";
  if (row.status !== "ACCEPTED") return `the order is ${row.status}, not ACCEPTED`;
  const standing = row.cancellationStatus !== null && row.cancellationStatus !== "FAILED";
  return standing ? `a cancellation request is ${row.cancellationStatus}` : null;
}

/**
 * As the status job (FUT-5673): a marketplace that wants its steps after the
 * store's confirm gets none before it. Still owed: retried while attempts are
 * left; failed or the last attempt: skipped.
 */
function confirmSkip(row: LogisticsJobRow, adapter: MarketplaceAdapter, deps: LogisticsJobDeps): string | null {
  if (!adapter.capabilities.statusAfterConfirm || row.confirmedAt) return null;
  if (row.confirmFailedAt) return "the marketplace never took the store's confirm";
  if (deps.attempt.attempt < deps.attempt.maxAttempts) throw deps.retryError(`logistics for order ${row.orderId}: the store's confirm has not reached the marketplace yet`);
  return "the store's confirm has not reached the marketplace";
}

/** The Logistics app's credentials, or null when the host configured none. */
async function logisticsAppOf(ctx: EngineContext, provider: string, environment: "SANDBOX" | "PRODUCTION"): Promise<MarketplaceCredentials | null> {
  const port = ctx.ports.logisticsCredentials;
  if (!port) return null;
  const credentials = await port(provider, environment);
  return credentials && credentials.clientId !== "" && credentials.clientSecret !== "" ? credentials : null;
}

/** The store's connection environment, or why there is none. */
async function environmentOf(
  ctx: EngineContext,
  clientId: string,
  provider: string,
): Promise<{ environment: OutboundConnection["environment"] } | { missing: string }> {
  try {
    const connection = await readOutboundConnection(ctx, clientId, provider);
    return connection ? { environment: connection.environment } : { missing: "no credentials on file" };
  } catch (error) {
    return { missing: `credentials do not open: ${error instanceof Error ? error.message : String(error)}` };
  }
}

/** The steps up to `target`, in order. */
function chainTo(target: LogisticsStep): LogisticsStep[] {
  return LOGISTICS_STEPS.slice(0, LOGISTICS_STEPS.indexOf(target) + 1);
}

interface ChainRun {
  ctx: EngineContext;
  table: NonNullable<ReturnType<typeof statusTable>>;
  payload: OutboundJobPayload;
  row: LogisticsJobRow;
  call: AdapterCallContext;
  logistics: MarketplaceLogistics;
  /** The courier, read before any claim; null once ASSIGNED was SENT (no later step needs him). */
  driver: LogisticsDriver | null;
  key: string;
  deps: LogisticsJobDeps;
}

/**
 * Wait for another run's claim: retried while attempts are left. On the last
 * attempt this run's own target is left owed (SENDING under its key), so the
 * outbound sweep re-queues it once the other run is done, and no move is lost.
 */
async function waitOrSkip(run: ChainRun, target: LogisticsStep, reason: string): Promise<LogisticsJobOutcome> {
  if (run.deps.attempt.attempt < run.deps.attempt.maxAttempts) throw run.deps.retryError(`logistics for order ${run.row.orderId}: ${reason}`);
  await claimStep(run, target, undefined);
  return skipped(reason);
}

/** Send one step under a claim this run holds. */
async function send(run: ChainRun, step: LogisticsStep): Promise<OutboundResult | { kind: "invalid"; reason: string }> {
  if (step !== "ASSIGNED") return run.logistics.step(run.call, run.deps.ref, step);
  if (!run.driver) return { kind: "invalid", reason: "the host names no courier for this order" };
  return run.logistics.assignDriver(run.call, run.deps.ref, run.driver);
}

/** Stamp a step's answer: SENT, a thrown retry, or FAILED (which stops the chain). `claimedAt` is the claim's date. */
async function settle(
  run: ChainRun,
  step: LogisticsStep,
  claimedAt: Date,
  result: OutboundResult | { kind: "invalid"; reason: string },
): Promise<string | null> {
  const where = { orderId: run.row.orderId, step: rowStep(step), claimKey: run.key };
  if (result.kind === "accepted") {
    await settleStatusRow(run.table, where, "SENT");
    return null;
  }
  const reason = result.kind === "refused" ? `refused ${result.status}: ${result.message}` : result.reason;
  if (result.kind === "retry" && run.deps.attempt.attempt < run.deps.attempt.maxAttempts) {
    const wait = waitThatFits(run.ctx, result.retryAfterMs, { job: SWEPT_JOBS.outbound, askedAt: claimedAt }, run.deps.attempt);
    throw run.deps.retryError(`logistics ${step} for order ${run.row.orderId}: ${reason}`, wait);
  }
  await settleStatusRow(run.table, where, "FAILED");
  run.ctx.ports.logger.error(`${MARKETPLACE_OUTBOUND_JOB}: logistics ${step} for order ${run.row.orderId} failed: ${reason}`);
  return reason;
}

/** Claim one step, or say why this run does not send it ("sent": it already went). */
async function claimStep(run: ChainRun, step: LogisticsStep, found: StatusRow | undefined): Promise<"mine" | "sent" | { stop: string } | { wait: string }> {
  if (found?.state === "SENT") return "sent";
  if (found?.state === "FAILED") return { stop: `${step} failed earlier` };
  if (found?.state === "SENDING") return found.claimKey === run.key ? "mine" : { wait: `${step} is being sent by another run` };
  const claimed = await insertStatusRow(run.table, {
    clientId: run.payload.clientId,
    orderId: run.row.orderId,
    provider: run.row.provider,
    step: rowStep(step),
    source: "STORE",
    state: "SENDING",
    claimKey: run.key,
  });
  return claimed ? "mine" : { wait: `another run holds the claim on ${step}` };
}

/** The Logistics app's call context for this order, or why nothing is sent. */
export async function logisticsCallContext(ctx: EngineContext, clientId: string, provider: string): Promise<AdapterCallContext | string> {
  const connection = await environmentOf(ctx, clientId, provider);
  if ("missing" in connection) return connection.missing;
  const app = await logisticsAppOf(ctx, provider, connection.environment);
  if (!app) return "no Logistics app credentials are configured";
  return { http: ctx.ports.http, tokens: ctx.tokens, now: ctx.ports.clock.now(), environment: connection.environment, credentials: app };
}

/** An earlier step FAILED: fail what this run still holds of the chain, so the sweep stops re-queuing it. */
async function stopChain(run: ChainRun, chain: readonly LogisticsStep[], reason: string): Promise<LogisticsJobOutcome> {
  for (const step of chain) await settleStatusRow(run.table, { orderId: run.row.orderId, step: rowStep(step), claimKey: run.key }, "FAILED");
  return { kind: "failed", action: "logistics", reason };
}

/**
 * The courier, read before any claim while ASSIGNED is still owed: once it went,
 * the later steps need nobody (a host may clear the courier on a later move).
 * "none": the order has no courier now, a dispatch undone in the host's window.
 */
async function courierWhileOwed(
  ctx: EngineContext,
  table: ChainRun["table"],
  payload: OutboundJobPayload,
  orderId: string,
): Promise<LogisticsDriver | null | "none"> {
  const [assigned] = await readStatusRows(table, orderId, [rowStep("ASSIGNED")]);
  if (assigned?.state === "SENT") return null;
  return (await ctx.ports.order.logisticsDriver?.call(ctx.ports.order, payload.clientId, orderId)) ?? "none";
}

/** No courier now: skipped, never failed, and this run lets go of its claims so a later dispatch sends. */
async function releaseHeld(ctx: EngineContext, table: ChainRun["table"], orderId: string, chain: readonly LogisticsStep[], key: string): Promise<LogisticsJobOutcome> {
  await table.deleteMany?.({ where: { orderId, step: { in: chain.map(rowStep) }, state: "SENDING", claimKey: key } });
  ctx.ports.logger.info(`${MARKETPLACE_OUTBOUND_JOB}: logistics for order ${orderId} not sent: the host names no courier for it now`);
  return skipped("the host names no courier for this order");
}

/** Claim and send each step of the chain in order; stops at the first failure or wait. */
async function runChain(run: ChainRun, chain: readonly LogisticsStep[]): Promise<LogisticsJobOutcome> {
  const rows = await readStatusRows(run.table, run.row.orderId, chain.map(rowStep));
  for (const step of chain) {
    const found = rows.find((row) => row.step === rowStep(step));
    const claim = await claimStep(run, step, found);
    if (claim === "sent") continue;
    if (typeof claim === "object") return "wait" in claim ? waitOrSkip(run, chain.at(-1)!, claim.wait) : stopChain(run, chain, claim.stop);
    const failed = await settle(run, step, found?.updatedAt ?? run.ctx.ports.clock.now(), await send(run, step));
    if (failed) return stopChain(run, chain, failed);
  }
  return { kind: "done", action: "logistics" };
}

/** Run one `logistics` job. `row` is the acceptance the outbound job already read. */
export async function runLogistics(
  ctx: EngineContext,
  payload: OutboundJobPayload,
  row: LogisticsJobRow,
  adapter: MarketplaceAdapter,
  deps: LogisticsJobDeps,
): Promise<LogisticsJobOutcome> {
  const target = payload.logisticsStep;
  if (!target || !LOGISTICS_STEPS.includes(target)) return skipped("a logistics call names no step");
  const stopped = orderSkip(row, adapter) ?? confirmSkip(row, adapter, deps);
  if (stopped) return skipped(stopped);
  const table = statusTable(await ctx.ports.db());
  if (!table) return skipped("the host has not composed the status model");
  const call = await logisticsCallContext(ctx, payload.clientId, row.provider);
  if (typeof call === "string") {
    ctx.ports.logger.info(`${MARKETPLACE_OUTBOUND_JOB}: logistics ${target} for order ${row.orderId} not sent: ${call}`);
    return skipped(call);
  }
  const chain = chainTo(target);
  const key = payload.claimKey ?? "";
  const driver = await courierWhileOwed(ctx, table, payload, row.orderId);
  if (driver === "none") return releaseHeld(ctx, table, row.orderId, chain, key);
  return runChain({ ctx, table, payload, row, call, logistics: adapter.logistics!, driver, key, deps }, chain);
}

/**
 * The last attempt died on a throw: every SENDING claim of this run is FAILED,
 * so nothing stays owed, and the failure is logged.
 */
export async function failLogisticsJob(ctx: EngineContext, payload: OutboundJobPayload, error: unknown): Promise<LogisticsJobOutcome> {
  const reason = error instanceof Error ? error.message : String(error);
  const table = statusTable(await ctx.ports.db());
  for (const step of table && payload.logisticsStep ? chainTo(payload.logisticsStep) : []) {
    await settleStatusRow(table!, { orderId: payload.orderId, step: rowStep(step), claimKey: payload.claimKey ?? "" }, "FAILED");
  }
  ctx.ports.logger.error(`${MARKETPLACE_OUTBOUND_JOB}: logistics ${payload.logisticsStep ?? ""} for order ${payload.orderId} failed: ${reason}`);
  return { kind: "failed", action: "logistics", reason };
}
