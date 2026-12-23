import type { OutboundResult } from "./adapter";
import { connectedCall, type StoreMerchantUnavailable } from "./merchant";
import type { LinkResult } from "./linking-port";
import type { OutboundAttempt } from "./outbound";
import {
  openingShiftsOf,
  type MarketplaceOpeningHoursAdapter,
  type MarketplaceOpeningHoursApi,
  type OpeningShift,
} from "./opening-hours-port";
import type { EngineContext, MarketplaceDb } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * The store's week on each marketplace (FUT-7394): the host saves its hours
 * (or links a store) and asks; the engine records the ask and queues one job
 * per marketplace that takes a week; the job reads the week from the host AT
 * SEND TIME and replaces the marketplace's whole week with it.
 *
 * The owner's rules (FUT-7394, 2026-12-17), as the engine keeps them:
 * - the local save always stands; a marketplace that refuses leaves the
 *   record FAILED with its own words, and the host offers to send again;
 * - a store with no week sends nothing: `EMPTY`;
 * - a week closed every day sends nothing either (a marketplace refuses an
 *   empty week and keeps the old one): `FAILED` `WEEK_ALL_CLOSED` (2026-12-18);
 * - the read-back is a live read of the marketplace, never the record.
 *
 * One row per (store, marketplace): `state` SENDING → SENT | FAILED | EMPTY.
 * `requestedAt` is the last ask; a run for an older ask skips, and every
 * write of a run is predicated on its ask, so a newer ask is never
 * overwritten by an older answer.
 */

export type OpeningHoursState = "SENDING" | "SENT" | "FAILED" | "EMPTY";

/**
 * Why a record is FAILED. Machine codes, never a sentence: the host renders
 * them, and the marketplace's own words travel in `failureDetail`.
 * - `NOT_CONNECTED`: no credentials or no merchant id on the connection by the time the job ran.
 * - `REFUSED`: the marketplace said no (a final 4xx).
 * - `UNANSWERED`: every attempt failed without an answer or threw, or the queue refused the job.
 * - `WEEK_ALL_CLOSED`: the store's week is closed on all seven days. Nothing is
 *   sent: a marketplace refuses an empty week and keeps its previous hours, so
 *   the host says so and points to the pause (owner, 2026-12-18).
 */
export type OpeningHoursFailureCode = "NOT_CONNECTED" | "REFUSED" | "UNANSWERED" | "WEEK_ALL_CLOSED";

export interface OpeningHoursRow {
  id: string;
  clientId: string;
  provider: string;
  state: OpeningHoursState;
  failureCode: OpeningHoursFailureCode | null;
  failureDetail: string | null;
  requestedAt: Date;
  sentAt: Date | null;
  failedAt: Date | null;
}

/** Where one marketplace's week stands, for the screen. */
export type OpeningHoursView = Omit<OpeningHoursRow, "id" | "clientId">;

/** The job's wire name. */
export const MARKETPLACE_OPENING_HOURS_JOB = "marketplace.opening-hours";

/** The job's payload: the store, the marketplace, and the ask it serves (ISO). */
export interface OpeningHoursJobPayload {
  clientId: string;
  provider: MarketplaceProvider;
  requestedAt: string;
}

/** What `sendOpeningHours` did on one marketplace. */
export type OpeningHoursAskOutcome = "queued" | "unsupported" | "not-connected" | "not-queued";

export interface SendOpeningHoursResult {
  marketplaces: { provider: MarketplaceProvider; outcome: OpeningHoursAskOutcome }[];
}

/** What one run did. */
export type OpeningHoursRunOutcome =
  | { kind: "skipped"; reason: string }
  | { kind: "done"; state: "SENT" | "EMPTY" }
  | { kind: "failed"; code: OpeningHoursFailureCode };

/** Thrown so the queue retries. Its message is what the job log reads. */
export class OpeningHoursRetryError extends Error {
  constructor(message: string, readonly retryAfterMs?: number) {
    super(message);
    this.name = "OpeningHoursRetryError";
  }
}

type Failure = Exclude<OutboundResult, { kind: "accepted" }>;

export type ReadOpeningHoursResult =
  | { kind: "ok"; value: { provider: string; shifts: OpeningShift[]; readAt: Date } }
  | StoreMerchantUnavailable
  | Failure;

/** The engine's opening-hours half (`MarketplaceEngine` extends it). */
export interface MarketplaceOpeningHoursEngine {
  /**
   * The store's hours changed (or a store was linked): queue the week for
   * every live connection whose marketplace takes one, or only `provider`'s.
   * Never throws for a marketplace; a host without the model gets an empty list.
   */
  sendOpeningHours(input: { clientId: string; provider?: string }): Promise<SendOpeningHoursResult>;
  /** Where the week stands on each marketplace, as recorded: no call goes out. */
  openingHoursState(clientId: string): Promise<OpeningHoursView[]>;
  /** The week the marketplace holds now: one live read. Never throws for the marketplace's answers. */
  readOpeningHours(input: { clientId: string; provider: string }): Promise<ReadOpeningHoursResult>;
  /** Send one store's week to one marketplace (the `marketplace.opening-hours` job's body). */
  runOpeningHours(payload: OpeningHoursJobPayload, attempt: OutboundAttempt): Promise<OpeningHoursRunOutcome>;
}

/** The marketplace's words are kept to this length: a line a person reads. */
const DETAIL_MAX = 300;

type Table = NonNullable<MarketplaceDb["marketplaceOpeningHours"]>;

function table(db: MarketplaceDb): Table | null {
  return db.marketplaceOpeningHours ?? null;
}

function capability(ctx: EngineContext, provider: string): MarketplaceOpeningHoursApi | null {
  const adapter = ctx.registry.get(provider) as (MarketplaceOpeningHoursAdapter & object) | null;
  return adapter?.openingHours ?? null;
}

/** A live connection as an ask judges it. */
interface ConnectionRow {
  provider: MarketplaceProvider;
  externalMerchantId: string | null;
  credentials: string;
}

/** The store's enabled, unarchived connections, in provider order (the category sync's asks read them too). */
export async function liveConnections(ctx: EngineContext, clientId: string, provider?: string): Promise<ConnectionRow[]> {
  const db = await ctx.ports.db();
  return (await db.marketplaceIntegration.findMany({
    where: { clientId, enabled: true, archivedAt: null, ...(provider ? { provider } : {}) },
    select: { provider: true, externalMerchantId: true, credentials: true },
    orderBy: { provider: "asc" },
  })) as ConnectionRow[];
}

const dedupeKey = (payload: OpeningHoursJobPayload): string =>
  `${MARKETPLACE_OPENING_HOURS_JOB}:${payload.clientId}:${payload.provider}:${Date.parse(payload.requestedAt)}`;

/** Write one run's outcome, only while the row still holds the ask the run serves. */
async function settle(ctx: EngineContext, payload: OpeningHoursJobPayload, data: Record<string, unknown>): Promise<boolean> {
  const rows = table(await ctx.ports.db());
  if (!rows) return false;
  const { count } = await rows.updateMany({
    where: { clientId: payload.clientId, provider: payload.provider, requestedAt: new Date(payload.requestedAt) },
    data,
  });
  if (count > 0) ctx.ports.publishChanged(payload.clientId);
  return count > 0;
}

function failed(code: OpeningHoursFailureCode, detail: string | null, now: Date): Record<string, unknown> {
  return { state: "FAILED", failureCode: code, failureDetail: detail ? detail.slice(0, DETAIL_MAX) : null, failedAt: now };
}

async function sendOpeningHours(ctx: EngineContext, input: { clientId: string; provider?: string }): Promise<SendOpeningHoursResult> {
  const rows = table(await ctx.ports.db());
  if (!rows || !ctx.ports.openingHours) return { marketplaces: [] };
  const now = ctx.ports.clock.now();
  const marketplaces: SendOpeningHoursResult["marketplaces"] = [];
  for (const connection of await liveConnections(ctx, input.clientId, input.provider)) {
    const { provider } = connection;
    if (!capability(ctx, provider)) {
      marketplaces.push({ provider, outcome: "unsupported" });
      continue;
    }
    if (connection.credentials === "" || !connection.externalMerchantId) {
      marketplaces.push({ provider, outcome: "not-connected" });
      continue;
    }
    const payload: OpeningHoursJobPayload = { clientId: input.clientId, provider, requestedAt: now.toISOString() };
    const asked = { state: "SENDING", requestedAt: now, failureCode: null, failureDetail: null };
    await rows.upsert({
      where: { clientId_provider: { clientId: input.clientId, provider } },
      create: { clientId: input.clientId, provider, ...asked },
      update: asked,
    });
    const queued = await ctx.ports.enqueue.enqueue(MARKETPLACE_OPENING_HOURS_JOB, payload, { dedupeKey: dedupeKey(payload) });
    if (queued.enqueued) {
      marketplaces.push({ provider, outcome: "queued" });
      continue;
    }
    // No sweep owes this ask: a job that never runs is a send that failed, and the screen offers it again.
    ctx.ports.logger.warn(`${MARKETPLACE_OPENING_HOURS_JOB}: ${provider} for ${input.clientId} was not queued (${queued.reason ?? "no reason"})`);
    await settle(ctx, payload, failed("UNANSWERED", null, now));
    marketplaces.push({ provider, outcome: "not-queued" });
  }
  if (marketplaces.some((entry) => entry.outcome === "queued")) ctx.ports.publishChanged(input.clientId);
  return { marketplaces };
}

/** Why this run owes no send, or null when it does: no model or port, a newer ask, or an ask already settled. */
async function staleReason(ctx: EngineContext, payload: OpeningHoursJobPayload): Promise<string | null> {
  const rows = table(await ctx.ports.db());
  if (!rows || !ctx.ports.openingHours) return "the host has no opening-hours model or port";
  const row = (await rows.findFirst({ where: { clientId: payload.clientId, provider: payload.provider } })) as OpeningHoursRow | null;
  if (!row || row.requestedAt.getTime() !== Date.parse(payload.requestedAt)) return "a newer ask replaced this one";
  return row.state === "SENDING" ? null : `already ${row.state}`;
}

/** Record the marketplace's answer to the send: taken, refused, or (on the last attempt) unanswered. */
async function settleAnswer(
  ctx: EngineContext,
  payload: OpeningHoursJobPayload,
  attempt: OutboundAttempt,
  result: LinkResult<void>,
): Promise<OpeningHoursRunOutcome> {
  const now = ctx.ports.clock.now();
  const who = `${payload.provider} for ${payload.clientId}`;
  if (result.kind === "ok") {
    await settle(ctx, payload, { state: "SENT", sentAt: now, failureCode: null, failureDetail: null, failedAt: null });
    return { kind: "done", state: "SENT" };
  }
  if (result.kind === "refused") {
    ctx.ports.logger.error(`${MARKETPLACE_OPENING_HOURS_JOB}: ${who} refused ${result.status}: ${result.message}`);
    await settle(ctx, payload, failed("REFUSED", result.message, now));
    return { kind: "failed", code: "REFUSED" };
  }
  if (attempt.attempt < attempt.maxAttempts) throw new OpeningHoursRetryError(`${who}: ${result.reason}`, result.retryAfterMs);
  ctx.ports.logger.error(`${MARKETPLACE_OPENING_HOURS_JOB}: ${who} unanswered: ${result.reason}`);
  await settle(ctx, payload, failed("UNANSWERED", null, now));
  return { kind: "failed", code: "UNANSWERED" };
}

/** Read the week and send it: not connected, no week (EMPTY), closed all week, or the marketplace's answer. */
async function sendWeek(ctx: EngineContext, payload: OpeningHoursJobPayload, attempt: OutboundAttempt): Promise<OpeningHoursRunOutcome> {
  const api = capability(ctx, payload.provider);
  const target = await connectedCall(ctx, payload.clientId, payload.provider);
  if (!api || "kind" in target) {
    await settle(ctx, payload, failed("NOT_CONNECTED", null, ctx.ports.clock.now()));
    return { kind: "failed", code: "NOT_CONNECTED" };
  }
  const week = await ctx.ports.openingHours?.week(payload.clientId);
  if (!week) {
    await settle(ctx, payload, { state: "EMPTY" });
    return { kind: "done", state: "EMPTY" };
  }
  const shifts = openingShiftsOf(week);
  if (shifts.length === 0) {
    await settle(ctx, payload, failed("WEEK_ALL_CLOSED", null, ctx.ports.clock.now()));
    return { kind: "failed", code: "WEEK_ALL_CLOSED" };
  }
  return settleAnswer(ctx, payload, attempt, await api.replace(target.call, target.merchantId, shifts));
}

/** On the last attempt a throw (the host's read, the lookup, a write) would leave the ask SENDING for good: record it unanswered first. */
async function settleThrown(ctx: EngineContext, payload: OpeningHoursJobPayload, error: unknown): Promise<void> {
  ctx.ports.logger.error(`${MARKETPLACE_OPENING_HOURS_JOB}: ${payload.provider} for ${payload.clientId} threw: ${String(error)}`);
  try {
    await settle(ctx, payload, failed("UNANSWERED", null, ctx.ports.clock.now()));
  } catch (settleError) {
    ctx.ports.logger.error(`${MARKETPLACE_OPENING_HOURS_JOB}: could not record it unanswered: ${String(settleError)}`);
  }
}

async function runOpeningHours(ctx: EngineContext, payload: OpeningHoursJobPayload, attempt: OutboundAttempt): Promise<OpeningHoursRunOutcome> {
  try {
    const stale = await staleReason(ctx, payload);
    if (stale !== null) return { kind: "skipped", reason: stale };
    return await sendWeek(ctx, payload, attempt);
  } catch (error) {
    const last = attempt.attempt >= attempt.maxAttempts;
    if (last && !(error instanceof OpeningHoursRetryError)) await settleThrown(ctx, payload, error);
    throw error;
  }
}

async function openingHoursState(ctx: EngineContext, clientId: string): Promise<OpeningHoursView[]> {
  const rows = table(await ctx.ports.db());
  if (!rows) return [];
  const found = (await rows.findMany({ where: { clientId }, orderBy: { provider: "asc" } })) as OpeningHoursRow[];
  return found.map(({ provider, state, failureCode, failureDetail, requestedAt, sentAt, failedAt }) => ({
    provider,
    state,
    failureCode,
    failureDetail,
    requestedAt,
    sentAt,
    failedAt,
  }));
}

async function readOpeningHours(ctx: EngineContext, input: { clientId: string; provider: string }): Promise<ReadOpeningHoursResult> {
  const api = capability(ctx, input.provider);
  if (!api) return { kind: "unavailable", code: "NOT_SUPPORTED" };
  const target = await connectedCall(ctx, input.clientId, input.provider);
  if ("kind" in target) return target;
  const result = await api.read(target.call, target.merchantId);
  if (result.kind !== "ok") return result;
  return { kind: "ok", value: { provider: input.provider, shifts: result.value, readAt: target.call.now } };
}

/** Bind the opening-hours half to the engine's context. */
export function openingHoursEngine(ctx: EngineContext): MarketplaceOpeningHoursEngine {
  return {
    sendOpeningHours: (input) => sendOpeningHours(ctx, input),
    openingHoursState: (clientId) => openingHoursState(ctx, clientId),
    readOpeningHours: (input) => readOpeningHours(ctx, input),
    runOpeningHours: (payload, attempt) => runOpeningHours(ctx, payload, attempt),
  };
}
