import type { WireRequest, WireResponse, WireRoute } from "@12-apps/wiring";

import type { PresenceProbe } from "../core/adapter";
import { deliverySettings } from "../core/delivery-owner";
import type { IngestionTarget } from "../core/integration";
import type { MarketplaceApiConfig } from "./http";

/**
 * `POST /webhooks/marketplace/:tenantSlug/:provider` — inbound deliveries for
 * ONE store, from any registered marketplace.
 *
 * PUBLIC by design (`kind: "webhook"`): a marketplace cannot authenticate as a
 * user. The store is attributed from the URL slug, then the delivery is
 * verified against THAT store's secret, through the provider's own adapter
 * (which header carries the signature, and how it is computed) — the route
 * itself knows no marketplace.
 *
 * It answers 2xx for almost everything, deliberately: 200, or the status the
 * adapter states (`webhookAnswerStatus`: iFood's 202, FUT-5984). A marketplace
 * redelivers on any non-2xx, so the only failures worth signalling are the
 * ones a redelivery could fix: a genuine processing failure answers 500, and
 * the inbox row it left is retried by the sweep regardless. Refusals (unknown
 * slug, no connection, bad signature) answer 401, indistinguishably, so a
 * prober cannot learn which stores exist. The bodies are machine codes: the
 * reader is a server, not a person.
 */

const UNAUTHORIZED: WireResponse = { status: 401, body: { error: "unauthorized" } };

/**
 * The tenant the slug names and its connection to this marketplace, or the
 * 401 that ends the request. A blob that will not open is a 401 too, logged:
 * a key problem must never read as "no secret configured".
 */
async function connectionOf(
  config: MarketplaceApiConfig,
  tenantSlug: string,
  provider: string,
): Promise<{ clientId: string; target: IngestionTarget } | WireResponse> {
  const clientId = await config.tenantBySlug(tenantSlug);
  if (!clientId) {
    config.logger.warn(`marketplace.webhook: unknown tenant slug "${tenantSlug}" (${provider})`);
    return UNAUTHORIZED;
  }
  try {
    const target = await config.engine.target(clientId, provider);
    // No connection at all: refused rather than stored — without one there is
    // no secret to verify against.
    return target ? { clientId, target } : UNAUTHORIZED;
  } catch (error) {
    config.logger.error(
      `marketplace.webhook: ${tenantSlug} ${provider} credentials do not open: ` +
        (error instanceof Error ? error.message : String(error)),
    );
    return UNAUTHORIZED;
  }
}

/** The verified, parsed delivery, or the answer that ends the request. */
async function admit(
  config: MarketplaceApiConfig,
  request: WireRequest<unknown>,
): Promise<{ clientId: string; provider: string; payload: unknown; target: IngestionTarget } | WireResponse> {
  const { tenantSlug = "", provider = "" } = request.params;
  const { engine } = config;
  if (!engine.knows(provider)) return { status: 404, body: { error: "unknown_provider" } };
  const raw = request.request;
  if (!raw) return { status: 400, body: { error: "raw_request_required" } };

  const connection = await connectionOf(config, tenantSlug, provider);
  if ("status" in connection) return connection;
  const rawBody = await raw.text();
  const signature = engine.readSignature(provider, (name) => raw.headers.get(name));
  if (!engine.verifySignature(provider, rawBody, signature, connection.target.webhookSecret)) {
    config.logger.warn(`marketplace.webhook: ${tenantSlug} ${provider} signature rejected`);
    return UNAUTHORIZED;
  }
  const payload = parsedDelivery(config, provider, rawBody);
  if (payload === undefined) return { status: 400, body: { error: "invalid_json" } };
  return { ...connection, provider, payload };
}

interface Admitted {
  clientId: string;
  provider: string;
  payload: unknown;
  target: IngestionTarget;
}

/** Record and act on one verified delivery. */
async function handleWebhook(config: MarketplaceApiConfig, request: WireRequest<unknown>): Promise<WireResponse> {
  const admitted = await admit(config, request);
  if ("status" in admitted) return admitted;
  return deliverAdmitted(config, admitted);
}

/**
 * The answer to a proven presence heartbeat (FUT-5984, iFood's `KEEPALIVE`):
 * 202, and in the per-merchant mode every merchant it asked about named
 * online. Nothing is recorded.
 */
function presenceAnswer(probe: PresenceProbe): WireResponse {
  return probe.merchantIds === null
    ? { status: 202, body: { received: true } }
    : { status: 202, body: { merchantIds: [...probe.merchantIds] } };
}

/** Record and act on a delivery whose store and signature are proven. */
async function deliverAdmitted(config: MarketplaceApiConfig, admitted: Admitted): Promise<WireResponse> {
  const { clientId, provider, payload, target } = admitted;
  const { engine } = config;
  const probe = engine.presence(provider, payload);
  if (probe) return presenceAnswer(probe);
  const status = engine.answerStatus(provider);

  const event = engine.normalize(provider, payload);
  if (!event) {
    // Nothing the adapter can key on. 2xx: redelivering an unreadable payload
    // produces an identical unreadable payload.
    config.logger.warn(`marketplace.webhook: ${provider} payload did not normalize`);
    return answered(config, provider, status, { received: true, ignored: "unrecognized_payload" });
  }
  const outcome = await engine.deliver({
    clientId,
    event,
    payload,
    // The same settings the events poll acts on (FUT-7392): null for a DISABLED connection.
    settings: deliverySettings(target),
  });
  if (outcome.kind === "failed") {
    return { status: 500, body: { received: true, error: outcome.reason } };
  }
  // After the inbox row is written: iFood's 202 means "recorded" (FUT-5984).
  return answered(config, provider, status, { received: true, outcome: outcome.kind });
}

/**
 * A 2xx answer to a delivery: the engine's own body, or the one the adapter
 * states (`webhookAnswerBody`, FUT-7702: 99Food redelivers unless it reads
 * `{"errno":0,"errmsg":"ok"}`), the same for a duplicate as for a first delivery.
 */
function answered(config: MarketplaceApiConfig, provider: string, status: number, body: Record<string, unknown>): WireResponse {
  const own = config.engine.answerBody(provider);
  return { status, body: own ? { ...own } : body };
}

/** A delivery's body read the adapter's way (FUT-7702), or undefined when it is not readable. */
function parsedDelivery(config: MarketplaceApiConfig, provider: string, rawBody: string): unknown {
  try {
    return config.engine.parseDelivery(provider, rawBody);
  } catch {
    return undefined;
  }
}

/** A proven delivery to the app's address that no single store holds: recorded with no store, never acted on. */
interface Unclaimed {
  unclaimed: true;
  provider: string;
  payload: unknown;
}

/**
 * The store a delivery to the APP's single address belongs to, and its
 * connection (FUT-5613).
 *
 * The marketplace signs every delivery to this address with the APP's key
 * (its webhook key, else its client secret), whichever way the store's own
 * connection authenticates (FUT-6363): a store connected through the
 * credentials form keeps its own key, or none, and checking an app delivery
 * against it refused every order event while the heartbeat, already checked
 * against the app, passed. So the app's key is checked FIRST, before any
 * store is looked up; a store's own key is still accepted once the store is
 * found. Nothing unsigned is ever admitted.
 *
 * An app-signed delivery whose merchant no single live connection holds is
 * genuine, so it is answered 2xx and recorded with no store (`Unclaimed`):
 * a 401 would only make the marketplace redeliver it until it disabled the
 * subscription, and the stored row is how a half-finished link is found.
 */
async function admitApp(
  config: MarketplaceApiConfig,
  request: WireRequest<unknown>,
): Promise<Admitted | Unclaimed | WireResponse> {
  const read = await readAppDelivery(config, request);
  if ("status" in read) return read;
  const { provider, payload } = read;
  const signedByApp = await appSigned(config, read);
  // A presence heartbeat names no store: proved by the app's own key, with no statement (FUT-5984).
  const probe = config.engine.presence(provider, payload);
  if (probe) return signedByApp ? presenceAnswer(probe) : UNAUTHORIZED;
  const found = await appConnection(config, provider, payload);
  if ("status" in found) return found;
  if ("unheld" in found) {
    if (!signedByApp) return UNAUTHORIZED;
    config.logger.warn(`marketplace.webhook: app ${provider} delivery names a merchant no single store holds; recorded`);
    return { unclaimed: true, provider, payload };
  }
  // The app's address never takes an unsigned delivery, whatever the store's own setting.
  if (!signedByApp && !signedByStore(config, read, found.target.webhookSecret)) {
    config.logger.warn(`marketplace.webhook: app ${provider} delivery for ${found.clientId} refused`);
    return UNAUTHORIZED;
  }
  return { ...found, provider, payload };
}

/** A delivery to the app's address, read: its marketplace, bytes, JSON and signature, or the answer that ends it. */
interface AppDelivery {
  provider: string;
  rawBody: string;
  payload: unknown;
  signature: string | null;
}

async function readAppDelivery(config: MarketplaceApiConfig, request: WireRequest<unknown>): Promise<AppDelivery | WireResponse> {
  const { provider = "" } = request.params;
  if (!config.engine.knows(provider)) return { status: 404, body: { error: "unknown_provider" } };
  const raw = request.request;
  if (!raw) return { status: 400, body: { error: "raw_request_required" } };
  const rawBody = await raw.text();
  const payload = parsedDelivery(config, provider, rawBody);
  if (payload === undefined) return { status: 400, body: { error: "invalid_json" } };
  return { provider, rawBody, payload, signature: config.engine.readSignature(provider, (name) => raw.headers.get(name)) };
}

/**
 * Whether the app's key signed the delivery. A host credentials port that
 * throws proves nothing (logged): the store's own key may still prove it, and
 * the marketplace redelivers a refusal.
 */
async function appSigned(config: MarketplaceApiConfig, delivery: AppDelivery): Promise<boolean> {
  try {
    return await config.engine.signedByApp(delivery.provider, delivery.rawBody, delivery.signature);
  } catch (error) {
    config.logger.error(`marketplace.webhook: app ${delivery.provider} key unavailable: ${String(error)}`);
    return false;
  }
}

/** Whether the store's OWN key, when it has one, signed the delivery. An absent key proves nothing. */
function signedByStore(config: MarketplaceApiConfig, delivery: AppDelivery, secret: string | null): boolean {
  if (secret === null || secret === "") return false;
  return config.engine.verifySignature(delivery.provider, delivery.rawBody, delivery.signature, secret);
}

/** Record a proven delivery no store holds (`no tenant claims this merchant`), and answer it as recorded. */
async function deliverUnclaimed(config: MarketplaceApiConfig, unclaimed: Unclaimed): Promise<WireResponse> {
  const { provider, payload } = unclaimed;
  const status = config.engine.answerStatus(provider);
  const event = config.engine.normalize(provider, payload);
  if (!event) return answered(config, provider, status, { received: true, ignored: "unrecognized_payload" });
  const outcome = await config.engine.deliver({ clientId: null, event, payload, settings: null });
  if (outcome.kind === "failed") return { status: 500, body: { received: true, error: outcome.reason } };
  return answered(config, provider, status, { received: true, outcome: outcome.kind });
}

/** The store whose live connection holds the merchant a delivery names, or the 401. */
async function appConnection(
  config: MarketplaceApiConfig,
  provider: string,
  payload: unknown,
): Promise<{ clientId: string; target: IngestionTarget } | { unheld: true } | WireResponse> {
  const merchantId = config.engine.normalize(provider, payload)?.externalMerchantId ?? null;
  // The lookup the events poll shares (FUT-7392), so both doors attribute an event alike.
  const owner = await config.engine.owner(provider, merchantId);
  // No single live connection holds the merchant: the only case a proven delivery may be recorded with no store.
  if (!owner) return { unheld: true };
  if (owner.unavailable !== undefined) {
    config.logger.error(`marketplace.webhook: app ${provider} key of ${owner.clientId} unavailable: ${String(owner.unavailable)}`);
    return UNAUTHORIZED;
  }
  return owner.target ? { clientId: owner.clientId, target: owner.target } : UNAUTHORIZED;
}

/**
 * `POST /webhooks/marketplace/:provider` — the ONE address the software's own
 * app registers with a marketplace, for every store linked through it
 * (FUT-5613). The delivery must carry the app's valid signature (or, once its
 * store is found, that store's own): unsigned or mis-signed is refused here.
 * The store is found by the merchant id the delivery names; a proven delivery
 * no single store holds is recorded with none (FUT-6363).
 */
export function appWebhookRoute(config: MarketplaceApiConfig): WireRoute<unknown> {
  return {
    method: "POST",
    path: "/webhooks/marketplace/:provider",
    kind: "webhook",
    handle: async (request) => {
      const admitted = await admitApp(config, request);
      if ("status" in admitted) return admitted;
      return "unclaimed" in admitted ? deliverUnclaimed(config, admitted) : deliverAdmitted(config, admitted);
    },
  };
}

/** The webhook descriptor. Raw body required: signatures are computed over bytes. */
export function webhookRoute(config: MarketplaceApiConfig): WireRoute<unknown> {
  return {
    method: "POST",
    path: "/webhooks/marketplace/:tenantSlug/:provider",
    kind: "webhook",
    handle: (request) => handleWebhook(config, request),
  };
}
