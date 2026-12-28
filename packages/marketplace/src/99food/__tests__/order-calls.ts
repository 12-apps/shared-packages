import type { MarketplaceHttpResponse, StatusStep } from "../../core/adapter";
import { createIfoodAdapter } from "../../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../../ifood/en-US";
import { TENANT, createHarness, type Harness } from "../../__tests__/harness";
import { scriptedHttp } from "../../__tests__/scripted-http";
import { createNinetyNineFoodAdapter, NINETY_NINE_FOOD_PROVIDER } from "..";
import { NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR } from "../pt-BR";
import { foodEvent } from "./fixtures";
import { REFRESHED, answer, tokenAnswer } from "./open-platform";
import { ORDER_ID, pickup, platformDelivery, storeDelivery } from "./order-bodies";

/**
 * What the order-call suites share: the engine over 99Food's five order calls.
 *
 * No real answer of these five calls was ever recorded. The answers are the
 * docs' examples: `data: true` for confirm (page 1985) and cancel (1991),
 * `data: {}` for ready (1987), delivered (1989) and finish (2215).
 */

export const P = NINETY_NINE_FOOD_PROVIDER;
export const SHOP = "shop-1";
export const FIRST = { attempt: 1, maxAttempts: 3 };
export const LAST = { attempt: 3, maxAttempts: 3 };
export const MINUTE = 60_000;

type OrderCall = "confirm" | "cancel" | "ready" | "delivered" | "finish";
type Answer = MarketplaceHttpResponse | Error;

/** 99Food's documented success of each call. */
export const DONE: Record<OrderCall, MarketplaceHttpResponse> = {
  confirm: answer(0, "ok", "true"),
  cancel: answer(0, "ok", "true"),
  ready: answer(0, "ok", "{}"),
  delivered: answer(0, "ok", "{}"),
  finish: answer(0, "ok", "{}"),
};

const FAR = Date.parse("2030-01-01T00:00:00.000Z");
const ORDER_PATH = "/v1/order/order/";
const TOKEN_PATH = "/v1/auth/authtoken/";

/**
 * 99Food: each order call answers from its list, in order (the last repeats), else the documented
 * success. A store's token is `token-<shop>-<n>`, new at every `get`; `get` and `refresh` take a
 * list too. Any other path is a 404.
 */
export function food(script: Partial<Record<OrderCall | "get" | "refresh", readonly Answer[]>> = {}) {
  const asked = new Map<string, number>();
  const turn = (key: string): number => {
    const count = (asked.get(key) ?? 0) + 1;
    asked.set(key, count);
    return count;
  };
  /** The next answer of a list. */
  const played = (key: string, list: readonly Answer[]): MarketplaceHttpResponse => {
    const next = list[Math.min(turn(key), list.length) - 1]!;
    if (next instanceof Error) throw next;
    return next;
  };
  const scripted = scriptedHttp((request) => {
    const { pathname } = new URL(request.url);
    if (pathname === `${TOKEN_PATH}refresh`) return played("refresh", script.refresh ?? [REFRESHED]);
    if (pathname === `${TOKEN_PATH}get`) {
      if (script.get) return played("get", script.get);
      const shop = /"app_shop_id":"([^"]+)"/.exec(request.body ?? "")?.[1] ?? "none";
      return tokenAnswer(`token-${shop}-${turn(`get ${shop}`)}`, FAR);
    }
    const call = pathname.startsWith(ORDER_PATH) ? (pathname.slice(ORDER_PATH.length) as OrderCall) : null;
    if (call === null || !(call in DONE)) return { status: 404, body: "not one of 99Food's order calls" };
    return played(call, script[call] ?? [DONE[call]]);
  });
  /** Every request that is not about a token, as `METHOD path`. An order call reads as its last word. */
  const calls = (): string[] =>
    scripted.requests
      .map((request) => ({ method: request.method, route: new URL(request.url).pathname }))
      .filter(({ route }) => !route.startsWith(TOKEN_PATH) && !route.endsWith("/oauth/token"))
      .map(({ method, route }) => (method === "POST" && route.startsWith(ORDER_PATH) ? route.slice(ORDER_PATH.length) : `${method} ${route}`));
  /** The raw bodies sent to one order call, so an id's digits are read as sent. */
  const bodies = (call: OrderCall): string[] =>
    scripted.requests.filter((request) => new URL(request.url).pathname === `${ORDER_PATH}${call}`).map((request) => request.body ?? "");
  /** Everything asked, tokens included, by last path word. */
  const everything = (): string[] => scripted.requests.map((request) => new URL(request.url).pathname.split("/").at(-1) ?? "");
  return { ...scripted, calls, bodies, everything };
}

type Food = ReturnType<typeof food>;

export function mount(http: Food = food(), options: { queueDown?: boolean } = {}) {
  const h = createHarness({
    http,
    dedupeQueue: true,
    queueDown: options.queueDown,
    cancellationHooks: true,
    statusHolds: () => true,
    lifecycle: ["moved"],
    adapters: [
      createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US }),
      createNinetyNineFoodAdapter({ copy: NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR }),
    ],
  });
  return { h, http };
}

/** Who delivers: the store, 99Food, or nobody (the customer picks it up). */
export type Kind = "store" | "platform" | "pickup";
const BODY = { store: storeDelivery, platform: platformDelivery, pickup };

export async function connect(h: Harness, clientId = TENANT, shop = SHOP, autoAccept = false): Promise<void> {
  await h.engine.saveIntegration({
    clientId,
    provider: P,
    enabled: true,
    externalMerchantId: shop,
    autoAccept,
    credentials: { clientId: "1152921557674426643", clientSecret: "made-up app+secret/1=", webhookSecret: null },
  });
}

/** One 99Food webhook, as the route delivers it. */
export async function event(h: Harness, type: string, data: Record<string, unknown> = {}, clientId = TENANT, shop = SHOP) {
  const payload = { ...foodEvent(type, ORDER_ID, data), app_shop_id: shop };
  const normalized = h.engine.normalize(P, payload);
  if (!normalized) throw new Error(`${type} did not normalize`);
  const target = await h.engine.target(clientId, P);
  if (!target) throw new Error("not connected");
  const { autoAccept, ackSlaSeconds, followStatus } = target;
  return h.engine.deliver({ clientId, event: normalized, payload, settings: { autoAccept, ackSlaSeconds, followStatus } });
}

/** An order arrives whole in its `orderNew`: no call is made for it. */
export async function arrive(h: Harness, kind: Kind = "store", clientId = TENANT, shop = SHOP, orderId = ORDER_ID): Promise<string> {
  const outcome = await event(h, "orderNew", BODY[kind]({ order_id: orderId, shop: { app_shop_id: shop } }), clientId, shop);
  if (outcome.kind !== "ingested") throw new Error(outcome.kind);
  return outcome.orderId;
}

/** A connected store with one order waiting for its aceite. */
export async function waiting(http: Food, kind: Kind = "store", options: Parameters<typeof mount>[1] = {}) {
  const { h } = mount(http, options);
  await connect(h);
  const orderId = await arrive(h, kind);
  return { h, orderId };
}

/** The same, accepted by the store: its confirm is owed. */
export async function accepted(http: Food, kind: Kind = "store", options: Parameters<typeof mount>[1] = {}) {
  const seat = await waiting(http, kind, options);
  await seat.h.engine.decide({ clientId: TENANT, orderId: seat.orderId, decision: "ACCEPT" });
  return seat;
}

/** The same, with 99Food's yes to the confirm stamped. */
export async function confirmed(http: Food, kind: Kind = "store", options: Parameters<typeof mount>[1] = {}) {
  const seat = await accepted(http, kind, options);
  seat.h.patchAcceptance(seat.orderId, { confirmedAt: seat.h.clock.at });
  return seat;
}

/** The store refuses an order still waiting, for `reasonCode`: its cancel is owed. */
export async function refusing(http: Food, kind: Kind = "store", reasonCode = "1030") {
  const seat = await waiting(http, kind);
  await seat.h.engine.decide({ clientId: TENANT, orderId: seat.orderId, decision: "REJECT", reasonCode });
  return seat;
}

export const runConfirm = (h: Harness, orderId: string, attempt = FIRST, clientId = TENANT) =>
  h.engine.runOutbound({ clientId, orderId, action: "confirm" }, attempt);
export const runCancel = (h: Harness, orderId: string, attempt = FIRST) =>
  h.engine.runOutbound({ clientId: TENANT, orderId, action: "requestCancellation" }, attempt);
export const runStep = (h: Harness, orderId: string, step: StatusStep, attempt = FIRST, claimKey = "k1") =>
  h.engine.runOutbound({ clientId: TENANT, orderId, action: "status", step, claimKey }, attempt);

/** What a run ended as: its outcome's kind, or `retry` when it asked the queue to run it again. */
export async function ended(run: Promise<{ kind: string }>): Promise<string> {
  try {
    return (await run).kind;
  } catch (error) {
    return error instanceof Error && error.name === "OutboundRetryError" ? "retry" : `threw ${String(error)}`;
  }
}

/** The status rows as `STEP STATE`. */
export const steps = (h: Harness): string[] =>
  h.memory.tables.marketplaceStatusUpdate.rows.map((row) => `${String(row.step)} ${String(row.state)}`);

/** Move the clock on by `ms`. */
export const wait = (h: Harness, ms: number): void => h.setNow(new Date(h.clock.at.getTime() + ms));
