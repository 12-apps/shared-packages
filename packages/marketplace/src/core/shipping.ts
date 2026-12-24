import type { AdapterCallContext } from "./adapter";
import { deferInboxEvent, settleInboxEvent } from "./inbox";
import { connectionMerchantId, readOutboundConnection } from "./integration";
import { shippingPayload } from "./off-platform-end";
import type { EngineContext } from "./ports";
import type { MarketplaceProvider, NormalizedEvent } from "./types";

/**
 * A marketplace's SHIPPING module (FUT-6430, FUT-6431, FUT-5666): the
 * marketplace's own courier carrying a delivery the store would otherwise
 * carry (iFood's "Entrega Sob Demanda"), for an order placed on the
 * marketplace or off it (the store's own storefront, phone, counter).
 *
 * The wire calls are the adapter's, at its own subpath (`./ifood`'s
 * `IFOOD_SHIPPING`). What the engine adds is the one thing a host cannot do
 * itself: open the store's connection (the same app, credentials or linked
 * grant the ingest uses for that marketplace, whose token carries the
 * Shipping scope) and hand the module a call context for it. When a call is
 * made, the job that makes it and what the store sees stay the host's.
 *
 * Shipping events ride the marketplace's ordinary event stream (the same
 * webhook, inbox, acknowledgement and dedupe). An event the adapter marks
 * `shipping` is offered to the host's `shippingEvent` port first; the host
 * routes it by its own delivery's external id, or answers `notMine` and the
 * engine processes it as before.
 */

/** One store's opened connection, as a Shipping module binds its calls to it. */
export interface ShippingConnection {
  readonly clientId: string;
  readonly provider: MarketplaceProvider;
  /** The store's id on the marketplace (the connection's merchant id). */
  readonly merchantId: string;
  /** A context for ONE call: the connection's app and token source, the clock read now. */
  context(): AdapterCallContext;
}

/**
 * An adapter's Shipping module: binds its calls to one store's connection.
 * `Calls` is the adapter's own interface (`IfoodShippingCalls`).
 */
export interface MarketplaceShippingModule<Calls extends object = object> {
  bind(connection: ShippingConnection): Calls;
}

/** The adapter's Shipping half (`MarketplaceAdapter` extends it). */
export interface ShippingAdapter {
  /** OPTIONAL (FUT-6430). The marketplace's courier for the store's own deliveries. */
  readonly shipping?: MarketplaceShippingModule;
  /**
   * OPTIONAL (FUT-8992). For an event that ends a delivery and does not say
   * where its order was placed: the same payload, stating it was placed off
   * the platform. Null for any other event. The engine offers it to the host
   * only when it already knows the order as off-platform.
   */
  unstatedOffPlatformEnd?(payload: unknown): object | null;
}

/** One recorded delivery the adapter marked as a Shipping event, as the host is handed it. */
export interface ShippingEventDelivery {
  clientId: string;
  provider: MarketplaceProvider;
  /** The inbox's dedupe key: a redelivery never reaches the host twice. */
  eventId: string;
  eventType: string;
  /** The id the event names: the marketplace's order, or the delivery a Shipping create answered. */
  externalOrderId: string | null;
  /**
   * The raw payload, for the adapter's reader (`readIfoodShippingEvent`). One
   * event is completed: the end of an order the engine knows as off-platform,
   * whose event does not say so, states it here (FUT-8992). The inbox row
   * keeps it as it came.
   */
  payload: unknown;
}

/** What the host did with a Shipping event. */
export type ShippingEventAnswer =
  /** Applied to the host's delivery: the inbox row is PROCESSED. */
  | { kind: "processed" }
  /** The host's delivery, nothing to do (a late event for a cleared run): IGNORED. */
  | { kind: "ignored"; reason: string }
  /** Not yet routable (the create's answer is not committed): left PENDING for the retry sweep. */
  | { kind: "deferred"; reason: string }
  /** No delivery of the host's: the engine processes the event as any other. */
  | { kind: "notMine" };

/** The host's Shipping port (`MarketplacePorts` extends it). */
export interface ShippingPorts {
  /**
   * OPTIONAL (FUT-6431). A Shipping event for one of the host's deliveries.
   * Called before the engine's own processing, even while the store's
   * marketplace ingest is switched off (a store may use the courier without
   * selling on the marketplace). Absent: every event is processed as before.
   */
  shippingEvent?: (delivery: ShippingEventDelivery) => Promise<ShippingEventAnswer>;
}

/** The engine's Shipping half (`MarketplaceEngine` extends it). */
export interface MarketplaceShippingEngine {
  /**
   * The marketplace's Shipping calls bound to one store's connection, or why
   * there are none: the marketplace has no such module, the store has no live
   * connection (or no merchant id), no credentials on file, or credentials
   * that do not open. `module` is the adapter's own (`IFOOD_SHIPPING`), which
   * types the answer; any other object is refused. Opens the connection once:
   * open it per job, never keep it.
   */
  shipping<Calls extends object>(clientId: string, provider: string, module: MarketplaceShippingModule<Calls>): Promise<Calls | string>;
}

/** The opened connection, or why there is none. */
async function openShippingConnection(
  ctx: EngineContext,
  clientId: string,
  provider: string,
  module: MarketplaceShippingModule,
): Promise<ShippingConnection | string> {
  const adapter = ctx.registry.get(provider);
  if (!adapter?.shipping) return `${provider} has no Shipping module`;
  if (adapter.shipping !== module) return `the Shipping module given is not ${provider}'s`;
  const merchantId = await connectionMerchantId(ctx, clientId, adapter.provider);
  if (merchantId === null) return `the store has no live ${provider} connection`;
  let opened: Awaited<ReturnType<typeof readOutboundConnection>>;
  try {
    opened = await readOutboundConnection(ctx, clientId, adapter.provider);
  } catch (error) {
    return `credentials do not open: ${error instanceof Error ? error.message : String(error)}`;
  }
  if (!opened) return "no credentials on file";
  const connection = opened;
  return {
    clientId,
    provider: adapter.provider,
    merchantId,
    context: () => ({ ...connection, http: ctx.ports.http, tokens: ctx.tokens, now: ctx.ports.clock.now() }),
  };
}

export function shippingEngine(ctx: EngineContext): MarketplaceShippingEngine {
  return {
    shipping: async <Calls extends object>(clientId: string, provider: string, module: MarketplaceShippingModule<Calls>) => {
      const connection = await openShippingConnection(ctx, clientId, provider, module);
      return typeof connection === "string" ? connection : module.bind(connection);
    },
  };
}

/** What the pipeline answers for a Shipping event the host took. */
type ShippingDeliveryOutcome = { kind: "shipping" } | { kind: "ignored"; reason: string } | { kind: "failed"; reason: string };

/**
 * Offer a recorded Shipping event to the host. Null when it is not one, the
 * host binds no port, or the host answered `notMine`: the engine goes on as
 * before. Never throws: a throw, the host's or a read's, is a FAILED row.
 */
export async function offerShippingEvent(
  ctx: EngineContext,
  inboxId: string,
  clientId: string,
  event: NormalizedEvent,
  payload: unknown,
): Promise<ShippingDeliveryOutcome | null> {
  const port = ctx.ports.shippingEvent;
  if (!port) return null;
  let answer: ShippingEventAnswer;
  try {
    const offered = await shippingPayload(ctx, clientId, event, payload);
    if (!offered) return null;
    const { provider, eventId, eventType, externalOrderId } = event;
    answer = await port({ clientId, provider, eventId, eventType, externalOrderId, payload: offered.payload });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    await settleInboxEvent(ctx, inboxId, "FAILED", reason);
    return { kind: "failed", reason };
  }
  if (answer.kind === "notMine") return null;
  if (answer.kind === "processed") {
    await settleInboxEvent(ctx, inboxId, "PROCESSED");
    return { kind: "shipping" };
  }
  if (answer.kind === "deferred") await deferInboxEvent(ctx, inboxId, answer.reason);
  else await settleInboxEvent(ctx, inboxId, "IGNORED", answer.reason);
  return { kind: "ignored", reason: answer.reason };
}
