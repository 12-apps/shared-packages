import { describe, expect, it } from "vitest";

import type { WireResponse, WireRoute } from "@12-apps/wiring";

import type { MarketplaceHttpRequest, MarketplaceHttpResponse } from "../../core/adapter";
import type { OpeningWeek } from "../../core/opening-hours-port";
import { TENANT, createHarness, scriptedHttp, type Harness } from "../../__tests__/harness";
import { MARKETPLACE_MANAGE, createApiMarketplace, type MarketplaceActor } from "..";
import { MARKETPLACE_SERVER_COPY_PT_BR } from "../pt-BR";

/**
 * The opening-hours routes (FUT-7394) over a real engine and the real iFood
 * adapter, with a fake iFood answering the Merchant API's opening-hours
 * shapes: each engine answer becomes its status, code and pt-BR sentence, and
 * every route acts only inside the actor's own store.
 */

const PATH = "/admin/:tenantSlug/marketplace/opening-hours";
const OTHER_TENANT = "tenant-2";
const WEEK: OpeningWeek = [[{ open: "08:00", close: "12:00" }], [], [], [], [], [], []];

interface Fake {
  /** The week iFood holds, as its GET answers it. */
  shifts: { dayOfWeek: string; start: string; duration: number }[];
  /** An answer that overrides every opening-hours call. */
  override: MarketplaceHttpResponse | null;
  /** Every opening-hours request, in order. */
  calls: MarketplaceHttpRequest[];
}

function ifood(fake: Fake) {
  return scriptedHttp((request: MarketplaceHttpRequest): MarketplaceHttpResponse => {
    if (request.url.includes("/oauth/token")) return { status: 200, body: JSON.stringify({ accessToken: "tok", expiresIn: 3600 }) };
    fake.calls.push(request);
    if (fake.override) return fake.override;
    return { status: 200, body: JSON.stringify({ storeId: "merchant-IFOOD", shifts: fake.shifts }) };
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

type Method = "GET" | "POST";

/** A fresh fake iFood and harness per case, iFood connected for TENANT only, and the three routes to call. */
async function setup() {
  const fake: Fake = { shifts: [{ dayOfWeek: "MONDAY", start: "08:00:00", duration: 240 }], override: null, calls: [] };
  const h = createHarness({ http: ifood(fake), openingHours: { week: async () => WEEK } });
  await h.connect("IFOOD");
  const call = (method: Method, path: string, parts: { query?: Record<string, string>; body?: unknown; clientId?: string } = {}) => {
    const route = api(h).routes.find((candidate) => candidate.method === method && candidate.path === path) as WireRoute<MarketplaceActor>;
    const actor = { clientId: parts.clientId ?? TENANT, userId: "user-1" };
    return Promise.resolve(route.handle({ actor, params: { tenantSlug: "the-store" }, query: parts.query ?? {}, body: parts.body })) as Promise<WireResponse>;
  };
  const live = (clientId?: string) => call("GET", `${PATH}/live`, { query: { provider: "IFOOD" }, ...(clientId ? { clientId } : {}) });
  /** Make iFood answer every opening-hours call with this. */
  const answerWith = (response: MarketplaceHttpResponse) => {
    fake.override = response;
  };
  const calls = () => fake.calls;
  return { answerWith, calls, h, call, live };
}
const body = (response: WireResponse) => response.body as Record<string, unknown>;

describe("the opening-hours routes", () => {
  it("are GET, GET live and POST, each gated by marketplace:manage", async () => {
    const routes = api((await setup()).h).routes.filter((candidate) => candidate.path.startsWith(PATH));
    expect(routes.map((candidate) => [candidate.method, candidate.path, candidate.permission])).toEqual([
      ["GET", PATH, MARKETPLACE_MANAGE],
      ["GET", `${PATH}/live`, MARKETPLACE_MANAGE],
      ["POST", PATH, MARKETPLACE_MANAGE],
    ]);
  });

  it("reads iFood's week live, Monday first, with the read time as ISO", async () => {
    const { live } = await setup();
    const response = await live();
    expect(response.status).toBe(200);
    expect(body(response).data).toEqual({
      provider: "IFOOD",
      shifts: [{ day: "MONDAY", start: "08:00", minutes: 240 }],
      readAt: "2026-11-11T12:00:00.000Z",
    });
  });

  it("answers iFood's 403 as 502 MARKETPLACE_FORBIDDEN and another refusal as 502 MARKETPLACE_REFUSED, with iFood's words", async () => {
    const { answerWith, live } = await setup();
    answerWith({ status: 403, body: JSON.stringify({ message: "Forbidden" }) });
    expect(await live()).toMatchObject({
      status: 502,
      body: { error: "O marketplace não liberou o acesso à loja para o aplicativo.", code: "MARKETPLACE_FORBIDDEN", marketplaceStatus: 403 },
    });
    answerWith({ status: 400, body: JSON.stringify({ message: "BadRequest" }) });
    const refused = await live();
    expect(refused).toMatchObject({
      status: 502,
      body: { error: "O marketplace recusou a leitura do horário.", code: "MARKETPLACE_REFUSED", marketplaceStatus: 400 },
    });
    expect(typeof body(refused).marketplaceMessage).toBe("string");
  });

  it("answers an unreachable iFood as 503, a marketplace not connected as 409, an unknown one as 422", async () => {
    const { answerWith, h, call, live } = await setup();
    answerWith({ status: 503, body: "" });
    expect(await live()).toMatchObject({
      status: 503,
      body: { error: "O marketplace não respondeu. Tente de novo em instantes.", code: "MARKETPLACE_UNREACHABLE" },
    });
    await h.engine.saveIntegration({ clientId: TENANT, provider: "IFOOD", enabled: false, externalMerchantId: "merchant-IFOOD" });
    expect(await live()).toMatchObject({ status: 409, body: { code: "NOT_CONNECTED", error: "A loja não está conectada a este marketplace." } });
    expect(await call("GET", `${PATH}/live`, { query: { provider: "NOPE" } })).toMatchObject({ status: 422, body: { code: "UNKNOWN_PROVIDER" } });
    expect(await call("POST", PATH, { body: { provider: "NOPE" } })).toMatchObject({ status: 422, body: { code: "UNKNOWN_PROVIDER" } });
  });

  it("refuses an unknown key in the query or the body, so no merchant id is ever taken from the request", async () => {
    const { calls, call } = await setup();
    const query = await call("GET", `${PATH}/live`, { query: { provider: "IFOOD", merchantId: "someone-else" } });
    expect(query.status).toBe(422);
    expect(body(query).problems).toEqual([expect.objectContaining({ code: "INVALID_INPUT" })]);
    const sent = await call("POST", PATH, { body: { provider: "IFOOD", merchantId: "someone-else" } });
    expect(sent.status).toBe(422);
    expect(await call("GET", `${PATH}/live`, {})).toMatchObject({ status: 422 });
    expect(calls()).toEqual([]);
  });

  it("sends only the actor's own store, and lists only its own record", async () => {
    const { h, call } = await setup();
    const sent = await call("POST", PATH, { body: {} });
    expect(body(sent).data).toEqual({ marketplaces: [{ provider: "IFOOD", outcome: "queued" }] });
    const queued = h.enqueued.filter((entry) => entry.name === "marketplace.opening-hours");
    expect(queued.map((entry) => (entry.payload as { clientId: string }).clientId)).toEqual([TENANT]);
    const own = await call("GET", PATH);
    expect(body(own).data).toEqual({
      marketplaces: [
        {
          provider: "IFOOD",
          state: "SENDING",
          failureCode: null,
          failureDetail: null,
          requestedAt: "2026-11-11T12:00:00.000Z",
          sentAt: null,
          failedAt: null,
        },
      ],
    });
    expect(body(await call("GET", PATH, { clientId: OTHER_TENANT })).data).toEqual({ marketplaces: [] });
  });

  it("never reads or sends another store's week: a second store gets its own answers", async () => {
    const { calls, h, call, live } = await setup();
    expect(await live(OTHER_TENANT)).toMatchObject({ status: 409, body: { code: "NOT_CONNECTED" } });
    const sent = await call("POST", PATH, { body: { provider: "IFOOD" }, clientId: OTHER_TENANT });
    expect(body(sent).data).toEqual({ marketplaces: [] });
    expect(h.enqueued.filter((entry) => entry.name === "marketplace.opening-hours")).toEqual([]);
    expect(calls()).toEqual([]);
  });
});
