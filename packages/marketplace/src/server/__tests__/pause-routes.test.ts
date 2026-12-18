import { describe, expect, it } from "vitest";

import type { WireResponse, WireRoute } from "@12-apps/wiring";

import type { MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import { TENANT, createHarness, scriptedHttp, type Harness } from "../../__tests__/harness";
import { MARKETPLACE_MANAGE, createApiMarketplace, type MarketplaceActor } from "..";
import { MARKETPLACE_SERVER_COPY_PT_BR } from "../pt-BR";

/**
 * The store-card routes (FUT-7393) over a real engine and the real iFood
 * adapter, with a fake iFood that keeps its interruptions and answers the
 * Merchant API's shapes: each engine answer becomes its status, code and
 * pt-BR sentence.
 */

const PATH = "/admin/:tenantSlug/marketplace/pauses";
const MERCHANT = "https://merchant-api.ifood.com.br/merchant/v1.0/merchants/merchant-IFOOD";
/** The harness's clock, `n` minutes on, as ISO. */
const later = (n: number): string => new Date(Date.parse("2026-11-11T12:00:00.000Z") + n * 60_000).toISOString();

interface Fake {
  interruptions: { id: string; description: string; start: string; end: string }[];
  /** An answer that overrides every Merchant API call. */
  override: MarketplaceHttpResponse | null;
  /** The answer to the next DELETE. */
  deleteAnswer: MarketplaceHttpResponse | null;
}

function ifood(fake: Fake) {
  return scriptedHttp((request: MarketplaceHttpRequest): MarketplaceHttpResponse => {
    if (request.url.includes("/oauth/token")) return { status: 200, body: JSON.stringify({ accessToken: "tok", expiresIn: 3600 }) };
    if (fake.override) return fake.override;
    if (request.url === MERCHANT) return { status: 200, body: JSON.stringify({ id: "merchant-IFOOD", name: "Loja Teste" }) };
    if (request.url === `${MERCHANT}/status`) {
      return { status: 200, body: JSON.stringify([{ operation: "delivery", available: true, state: "OK", message: { title: "Loja aberta" } }]) };
    }
    if (request.method === "GET") return { status: 200, body: JSON.stringify(fake.interruptions) };
    if (request.method === "POST") {
      const sent = JSON.parse(request.body ?? "{}") as { description: string; start: string; end: string };
      const made = { ...sent, id: `own-${fake.interruptions.length + 1}`, start: sent.start.slice(0, 19), end: sent.end.slice(0, 19) };
      fake.interruptions.push(made);
      return { status: 201, body: JSON.stringify(made) };
    }
    const answer = fake.deleteAnswer ?? { status: 204, body: "" };
    fake.deleteAnswer = null;
    if (answer.status === 204) fake.interruptions = fake.interruptions.filter((entry) => !request.url.endsWith(`/${entry.id}`));
    return answer;
  });
}

function api(h: Harness) {
  return createApiMarketplace({
    engine: h.engine,
    copy: MARKETPLACE_SERVER_COPY_PT_BR,
    tenantBySlug: async () => TENANT,
    logger: { info: () => undefined, warn: () => undefined, error: () => undefined },
  });
}

/** A fresh fake iFood and harness per case, iFood connected, and the two routes to call. */
async function setup() {
  const fake: Fake = { interruptions: [], override: null, deleteAnswer: null };
  const h = createHarness({ http: ifood(fake) });
  await h.connect("IFOOD");
  const call = (method: "GET" | "PUT", parts: { query?: Record<string, string>; body?: unknown }): Promise<WireResponse> => {
    const route = api(h).routes.find((candidate) => candidate.method === method && candidate.path === PATH) as WireRoute<MarketplaceActor>;
    const actor = { clientId: TENANT, userId: "user-1" };
    return Promise.resolve(route.handle({ actor, params: { tenantSlug: "the-store" }, query: parts.query ?? {}, body: parts.body }));
  };
  const read = () => call("GET", { query: { provider: "IFOOD" } });
  const write = (rows: unknown[], validateOnly?: boolean) =>
    call("PUT", { body: { provider: "IFOOD", rows, ...(validateOnly ? { validateOnly } : {}) } });
  return { fake, h, call, read, write };
}
const body = (response: WireResponse) => response.body as Record<string, unknown>;

describe("the store-card routes", () => {
  it("are GET and PUT on one path, gated by marketplace:manage", async () => {
    const routes = api((await setup()).h).routes.filter((candidate) => candidate.path === PATH);
    expect(routes.map((candidate) => [candidate.method, candidate.permission])).toEqual([
      ["GET", MARKETPLACE_MANAGE],
      ["PUT", MARKETPLACE_MANAGE],
    ]);
  });

  it("creates a pause, reads it back with ISO times, and removes it", async () => {
    const { read, write } = await setup();
    const created = await write([{ operation: "create", description: "Reforma", end: later(30) }]);
    expect(created.status).toBe(200);
    expect((body(created).data as { rows: unknown[] }).rows).toEqual([
      {
        operation: "created",
        pause: { id: "own-1", description: "Reforma", start: later(0), end: later(30), automatic: false },
      },
    ]);
    const listed = await read();
    expect(listed.status).toBe(200);
    expect(body(listed).data).toMatchObject({
      provider: "IFOOD",
      merchant: { id: "merchant-IFOOD", name: "Loja Teste" },
      status: { available: true, title: "Loja aberta" },
      pauses: [{ id: "own-1", start: later(0), end: later(30), automatic: false }],
    });
    const removed = await write([{ operation: "remove", id: "own-1" }]);
    expect(body(removed).data).toEqual({ validateOnly: false, rows: [{ operation: "removed", id: "own-1" }] });
    expect((body(await read()).data as { pauses: unknown[] }).pauses).toEqual([]);
  });

  it("answers iFood's 403 as MARKETPLACE_FORBIDDEN with the pt-BR sentence", async () => {
    const { fake, read } = await setup();
    // eslint-disable-next-line test-flakiness/no-test-isolation -- `fake` is this case's own iFood, built above.
    fake.override = { status: 403, body: JSON.stringify({ message: "Forbidden" }) };
    const response = await read();
    expect(response.status).toBe(502);
    expect(body(response)).toMatchObject({
      error: "O marketplace não liberou o acesso à loja para o aplicativo.",
      code: "MARKETPLACE_FORBIDDEN",
      marketplaceStatus: 403,
    });
  });

  it("answers a removal iFood holds back as 409 PAUSE_TOO_RECENT, naming the row", async () => {
    const { fake, write } = await setup();
    fake.deleteAnswer = { status: 409, body: JSON.stringify({ error: { code: "RecentlyCreatedInterruption" } }) };
    const response = await write([{ operation: "remove", id: "own-1" }]);
    expect(response.status).toBe(409);
    expect(body(response)).toEqual({
      error: "O marketplace libera a remoção cerca de 1 minuto depois de criar a pausa. Tente de novo em instantes.",
      code: "PAUSE_TOO_RECENT",
      row: 0,
      done: [],
    });
  });

  it("answers a row that cannot be written as 422 with its path, and sends nothing", async () => {
    const { fake, write } = await setup();
    const response = await write([{ operation: "create", description: "Reforma", end: later(-1) }]);
    expect(response.status).toBe(422);
    expect(body(response).problems).toEqual([
      { path: ["rows", 0, "end"], code: "END_IN_PAST", message: "O fim da pausa precisa ser no futuro." },
    ]);
    expect(fake.interruptions).toEqual([]);
  });

  it("sends nothing with validateOnly", async () => {
    const { fake, write } = await setup();
    const response = await write([{ operation: "create", description: "Reforma", end: later(30) }], true);
    expect(body(response).data).toEqual({ validateOnly: true, rows: [] });
    expect(fake.interruptions).toEqual([]);
  });

  it("answers an unreachable iFood as 503, a marketplace not connected as 409, an unknown one as 422", async () => {
    const { fake, h, call, read } = await setup();
    fake.override = { status: 503, body: "" };
    expect(await read()).toMatchObject({ status: 503, body: { code: "MARKETPLACE_UNREACHABLE" } });
    await h.engine.saveIntegration({ clientId: TENANT, provider: "IFOOD", enabled: false, externalMerchantId: "merchant-IFOOD" });
    expect(await read()).toMatchObject({ status: 409, body: { code: "NOT_CONNECTED" } });
    expect(await call("GET", { query: { provider: "NOPE" } })).toMatchObject({ status: 422, body: { code: "UNKNOWN_PROVIDER" } });
  });
});
