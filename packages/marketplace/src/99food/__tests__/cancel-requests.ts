import { expect } from "vitest";

import type { MarketplaceAdapter, MarketplaceHttpResponse } from "../../core/adapter";
import type { MarketplaceDisputeView } from "../../core/dispute-store";
import type { MarketplaceEngine } from "../../core/engine";
import { MARKETPLACE_JOBS } from "../../server/jobs";
import { TENANT, createHarness, type Harness } from "../../__tests__/harness";
import { scriptedHttp } from "../../__tests__/scripted-http";
import { throughQueue } from "../../__tests__/waiting-queue";
import { createNinetyNineFoodAdapter } from "..";
import { NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR } from "../pt-BR";
import { foodEvent } from "./fixtures";
import { REFRESHED, answer, tokenAnswer } from "./open-platform";
import { P, SHOP, arrive, connect } from "./order-calls";
import { ORDER_ID, orderAnswer, storeDelivery } from "./order-bodies";

/**
 * What the suites of FUT-7710 share: the engine over the calls about a
 * customer's request to cancel, the opt-in and the order's detail.
 *
 * No real event and no real answer of these was ever recorded. The events and
 * the answers are the examples of 99Food's docs: `orderCancelApply` and
 * `orderPartialCancel` (page 1981), `order/apply/cancel` (1995),
 * `shop/apply/set` (1951), the order's detail (1983 and 1993).
 */

/** 19 digits, above 2^53: as a JavaScript number the last ones change. */
export const APPLY_ID = "1152921654813328101";
export const OTHER_APPLY_ID = "1152921654813328103";
export const SECOND = 1_000;
export const MINUTE = 60 * SECOND;
export const ANSWER_PATH = "/v1/order/apply/cancel";
export const OPT_IN_PATH = "/v1/shop/apply/set";
export const DETAIL_PATH = "/v1/order/order/detail";
const TOKEN_PATH = "/v1/auth/authtoken/";
const FAR = Date.parse("2030-01-01T00:00:00.000Z");

/** An answer that never came: 99Food may have acted on the call. */
export const timedOut = (): Error => new Error("The operation timed out");

type Scripted = MarketplaceHttpResponse | Error;
interface Script {
  /** `order/apply/cancel`. The docs' success is `data: {}`. */
  answer?: readonly Scripted[];
  /** `shop/apply/set`. */
  optIn?: readonly Scripted[];
  /** `order/order/detail`. Unscripted, it is an answer that never comes. */
  detail?: readonly Scripted[];
  get?: readonly Scripted[];
}

/** 99Food: each call answers from its list, in order (the last repeats). A store's token is `token-<shop>-<n>`. Any order call says yes. */
export function requestsPlatform(script: Script = {}) {
  const asked = new Map<string, number>();
  const turn = (key: string): number => {
    const count = (asked.get(key) ?? 0) + 1;
    asked.set(key, count);
    return count;
  };
  const played = (key: string, list: readonly Scripted[]): MarketplaceHttpResponse => {
    const next = list[Math.min(turn(key), list.length) - 1]!;
    if (next instanceof Error) throw next;
    return next;
  };
  const scripted = scriptedHttp((request) => {
    const { pathname } = new URL(request.url);
    if (pathname === `${TOKEN_PATH}refresh`) return REFRESHED;
    if (pathname === `${TOKEN_PATH}get`) {
      const shop = /"app_shop_id":"([^"]+)"/.exec(request.body ?? "")?.[1] ?? "none";
      return script.get ? played("get", script.get) : tokenAnswer(`token-${shop}-${turn(`get ${shop}`)}`, FAR);
    }
    if (pathname === ANSWER_PATH) return played("answer", script.answer ?? [answer(0, "ok")]);
    if (pathname === OPT_IN_PATH) return played("optIn", script.optIn ?? [answer(0, "ok")]);
    if (pathname === DETAIL_PATH) return played("detail", script.detail ?? [timedOut()]);
    return answer(0, "ok", "true");
  });
  /** The raw bodies sent to one path, so an id's digits are read as sent. */
  const bodies = (path: string): string[] =>
    scripted.requests.filter((request) => new URL(request.url).pathname === path).map((request) => request.body ?? "");
  const count = (path: string): number => bodies(path).length;
  /** Every request that is not about a token, by path. */
  const paths = (): string[] =>
    scripted.requests.map((request) => new URL(request.url).pathname).filter((called) => !called.startsWith(TOKEN_PATH));
  return { ...scripted, bodies, count, paths };
}

export type Platform = ReturnType<typeof requestsPlatform>;

export const foodAdapter = (): MarketplaceAdapter => createNinetyNineFoodAdapter({ copy: NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR });

/** The engine over 99Food, every row handed as the columns its read named. No store is connected. */
export const engineOver = (http: Platform, options: Parameters<typeof createHarness>[0] = {}): Harness =>
  createHarness({
    http,
    dedupeQueue: true,
    cancellationHooks: true,
    disputeHook: true,
    statusHolds: () => true,
    selectedColumnsOnly: true,
    adapters: [foodAdapter()],
    ...options,
  });

/** A connected store, with one order the store accepted and 99Food confirmed. */
export async function withOrder(http: Platform = requestsPlatform()) {
  const h = engineOver(http);
  await connect(h);
  const orderId = await arrive(h);
  await h.engine.decide({ clientId: TENANT, orderId, decision: "ACCEPT" });
  h.patchAcceptance(orderId, { confirmedAt: h.clock.at });
  return { h, http, orderId };
}

/** Seconds as 99Food writes them. The customer's request is resent with a new one. */
const seconds = (h: Harness): number => Math.floor(h.clock.at.getTime() / 1000);

/** The webhook of page 1981 for one order, as the route delivers it. */
export async function delivered(h: Harness, type: string, data: Record<string, unknown> = {}, to: { clientId?: string; shop?: string; orderId?: string; sentAt?: number } = {}) {
  const clientId = to.clientId ?? TENANT;
  const payload = { ...foodEvent(type, to.orderId ?? ORDER_ID, data), app_shop_id: to.shop ?? SHOP, timestamp: to.sentAt ?? seconds(h) };
  const normalized = h.engine.normalize(P, payload);
  const target = await h.engine.target(clientId, P);
  if (!normalized || !target) throw new Error(`${type} was not delivered`);
  const { autoAccept, ackSlaSeconds, followStatus } = target;
  return h.engine.deliver({ clientId, event: normalized, payload, settings: { autoAccept, ackSlaSeconds, followStatus } });
}

/** The four reasons of the docs' example, in its order. */
export const REASONS = ["preparing", "prepared", "courier arrived", "courier taken"];

/** `orderCancelApply`, the docs' example with `patch` over it. */
export const apply = (h: Harness, patch: Record<string, unknown> = {}, to: Parameters<typeof delivered>[3] = {}) =>
  delivered(h, "orderCancelApply", { apply_reason: "do not want", apply_id: APPLY_ID, reason_list: REASONS.map((reason) => ({ reason })), ...patch }, to);

/** A second request, another `apply_id`. */
export const applyAgain = (h: Harness) => apply(h, { apply_id: OTHER_APPLY_ID });

export const disputes = (h: Harness, orderId: string): Promise<MarketplaceDisputeView[]> =>
  h.engine.disputes({ clientId: TENANT, orderIds: [orderId] });

/** The order's only dispute, as the screens read it. */
export async function dispute(h: Harness, orderId: string): Promise<MarketplaceDisputeView | undefined> {
  const views = await disputes(h, orderId);
  expect(views).toHaveLength(1);
  return views[0];
}

/** An order whose customer asked to cancel it. */
export async function requested(http: Platform = requestsPlatform(), patch: Record<string, unknown> = {}) {
  const seat = await withOrder(http);
  expect(await apply(seat.h, patch)).toMatchObject({ kind: "dispute", change: "opened" });
  return seat;
}

const YES = { kind: "ACCEPT" } as const;
export const NO = { kind: "REJECT", reasonCode: "preparing" } as const;

/** The store answers. */
export const decide = (h: Harness, reply: typeof YES | { kind: "REJECT"; reasonCode: string }, disputeId = APPLY_ID) =>
  h.engine.answerDispute({ clientId: TENANT, disputeId, answer: reply });
export const agree = (h: Harness) => decide(h, YES);
export const refuse = (h: Harness) => decide(h, NO);

const ANSWER_JOB = { clientId: TENANT, disputeId: APPLY_ID };
export const sendOnce = (h: Harness) => h.engine.runDisputeAnswer(ANSWER_JOB, { attempt: 1, maxAttempts: 3 });

/** Move the clock on. */
export const later = (h: Harness, ms: number): void => h.setNow(new Date(h.clock.at.getTime() + ms));

/** The answer job through its queue: three attempts, the clock moved by each wait. */
export async function sent(h: Harness) {
  const from = h.clock.at.getTime();
  return throughQueue({
    backoffMs: 10 * SECOND,
    run: (attempt) => h.engine.runDisputeAnswer(ANSWER_JOB, attempt),
    at: (ms) => h.setNow(new Date(from + ms)),
  });
}

interface Blueprint {
  attempts?: number;
  backoff?: { delayMs: number };
  handle(payload: unknown, deps: { engine: MarketplaceEngine }, context: unknown): Promise<void>;
}

/** One run of a job by its wire name, whatever the engine calls it. */
async function runJob(h: Harness, name: string, payload: unknown, attempt: { attempt: number; maxAttempts: number }): Promise<void> {
  const blueprints = MARKETPLACE_JOBS.blueprints as unknown as Record<string, Blueprint>;
  const quiet = () => undefined;
  const log = { info: quiet, warn: quiet, error: quiet, debug: quiet };
  const blueprint = blueprints[name.replace("marketplace.", "")];
  if (!blueprint) throw new Error(`${name} is a job no blueprint runs`);
  await blueprint.handle(payload, { engine: h.engine }, { ...attempt, logger: log });
}

/** A job through its own attempts, the clock moved by each wait. */
async function runToTheEnd(h: Harness, job: { name: string; payload: unknown }): Promise<void> {
  const { attempts = 1, backoff } = (MARKETPLACE_JOBS.blueprints as unknown as Record<string, Blueprint>)[job.name.replace("marketplace.", "")] ?? {};
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const failure = await runJob(h, job.name, job.payload, { attempt, maxAttempts: attempts }).then(
      () => null,
      (error: unknown) => error as { retryAfterMs?: number },
    );
    if (failure === null) return;
    later(h, Math.max((backoff?.delayMs ?? 0) * 2 ** (attempt - 1), failure.retryAfterMs ?? 0));
  }
}

/** Run every job queued from `since` on, each through its own attempts. The calls an accepted order owes are not this suite's. */
export async function drain(h: Harness, since = 0): Promise<void> {
  const owed = h.queued.slice(since).filter((job) => job.name !== "marketplace.outbound");
  for (const job of owed) await runToTheEnd(h, job);
}

/** One pass of each scheduled sweep that needs no lease of a host's: the minute's and the five minutes'. */
export async function sweeps(h: Harness): Promise<void> {
  for (const name of ["expire-acceptances", "outbound-sweep"]) await runJob(h, name, undefined, { attempt: 1, maxAttempts: 1 });
}

/** The order's detail: the docs' order with `patch` over it. */
export const detailOf = (patch: Record<string, unknown> = {}) => orderAnswer(storeDelivery(patch));
