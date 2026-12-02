import type { WireRequest, WireResponse, WireRoute } from "@12-apps/wiring";

import type { PresenceProbe } from "../core/adapter";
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
  try {
    return { ...connection, provider, payload: JSON.parse(rawBody) as unknown };
  } catch {
    return { status: 400, body: { error: "invalid_json" } };
  }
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
    return { status, body: { received: true, ignored: "unrecognized_payload" } };
  }
  const outcome = await engine.deliver({
    clientId,
    event,
    payload,
    // A DISABLED connection still stores its deliveries and ingests nothing;
    // the retry sweep ingests them if the store turns it back on.
    settings: target.enabled
      ? { autoAccept: target.autoAccept, ackSlaSeconds: target.ackSlaSeconds, followStatus: target.followStatus }
      : null,
  });
  if (outcome.kind === "failed") {
    return { status: 500, body: { received: true, error: outcome.reason } };
  }
  // After the inbox row is written: iFood's 202 means "recorded" (FUT-5984).
  return { status, body: { received: true, outcome: outcome.kind } };
}

/**
 * The store a delivery to the APP's single address belongs to, and its
 * connection: resolved from the merchant the payload names, then proved by
 * the signature (FUT-5613). The payload is read before it is verified only to
 * find whose key verifies it; nothing of it is acted on until it is.
 */
async function admitApp(
  config: MarketplaceApiConfig,
  request: WireRequest<unknown>,
): Promise<Admitted | WireResponse> {
  const { provider = "" } = request.params;
  if (!config.engine.knows(provider)) return { status: 404, body: { error: "unknown_provider" } };
  const raw = request.request;
  if (!raw) return { status: 400, body: { error: "raw_request_required" } };
  const rawBody = await raw.text();
  const payload = parsedJson(rawBody);
  if (payload === undefined) return { status: 400, body: { error: "invalid_json" } };
  // A presence heartbeat names no store: proved by the app's own key, with no statement (FUT-5984).
  const probe = config.engine.presence(provider, payload);
  if (probe) {
    const signature = config.engine.readSignature(provider, (name) => raw.headers.get(name));
    return (await config.engine.signedByApp(provider, rawBody, signature)) ? presenceAnswer(probe) : UNAUTHORIZED;
  }
  const found = await appConnection(config, provider, payload);
  if ("status" in found) return found;
  // The app's address never takes an unsigned delivery, whatever the store's own setting.
  const signature = config.engine.readSignature(provider, (name) => raw.headers.get(name));
  const secret = found.target.webhookSecret;
  if (!secret || !config.engine.verifySignature(provider, rawBody, signature, secret)) {
    config.logger.warn(`marketplace.webhook: app ${provider} delivery for ${found.clientId} refused`);
    return UNAUTHORIZED;
  }
  return { ...found, provider, payload };
}

/** A JSON body, or undefined when it is not JSON. */
function parsedJson(rawBody: string): unknown {
  try {
    return JSON.parse(rawBody) as unknown;
  } catch {
    return undefined;
  }
}

/** The store whose live connection holds the merchant a delivery names, or the 401. */
async function appConnection(
  config: MarketplaceApiConfig,
  provider: string,
  payload: unknown,
): Promise<{ clientId: string; target: IngestionTarget } | WireResponse> {
  const merchantId = config.engine.normalize(provider, payload)?.externalMerchantId ?? null;
  const clientId = merchantId === null ? null : await config.engine.tenantFor(provider, merchantId);
  if (!clientId) return UNAUTHORIZED;
  try {
    const target = await config.engine.target(clientId, provider);
    return target ? { clientId, target } : UNAUTHORIZED;
  } catch (error) {
    config.logger.error(`marketplace.webhook: app ${provider} key of ${clientId} unavailable: ${String(error)}`);
    return UNAUTHORIZED;
  }
}

/**
 * `POST /webhooks/marketplace/:provider` — the ONE address the software's own
 * app registers with a marketplace, for every store linked through it
 * (FUT-5613). The store is found by the merchant id the delivery names, and
 * the delivery must carry a valid signature: unsigned is refused here.
 */
export function appWebhookRoute(config: MarketplaceApiConfig): WireRoute<unknown> {
  return {
    method: "POST",
    path: "/webhooks/marketplace/:provider",
    kind: "webhook",
    handle: async (request) => {
      const admitted = await admitApp(config, request);
      return "status" in admitted ? admitted : deliverAdmitted(config, admitted);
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
