import { describe, expect, it } from "vitest";

import type { MarketplaceHttpRequest, MarketplaceHttpResponse } from "../core/adapter";
import type { MarketplaceAppCredentialsPort } from "../core/linking-port";
import { ifoodAddressLine } from "../ifood/app-linking";
import { TENANT, createHarness, deliverIfood, ifoodPlaced, scriptedHttp, type Harness } from "./harness";

/**
 * Linking a store through the software's CENTRALIZED iFood app (FUT-5798),
 * end to end over the engine: Conectar opens an attempt and asks iFood
 * nothing; the app's own client-credentials token lists the stores that
 * authorized it, each judged taken or not, with its address; the first list
 * with a store to pick is stamped as "seen"; the periodic check asks one list
 * for every store waiting; the pick writes a LINKED connection whose calls use
 * the app's token. The HTTP client is a fake; nothing leaves the process.
 */

const APP = { clientId: "app-id", clientSecret: "app-secret", webhookSecret: null };
const appCredentials: MarketplaceAppCredentialsPort = (provider) => (provider === "IFOOD" ? APP : null);
const OTHER = "tenant-2";

type Answer = MarketplaceHttpResponse | ((request: MarketplaceHttpRequest) => MarketplaceHttpResponse);
const json = (body: unknown): MarketplaceHttpResponse => ({ status: 200, body: JSON.stringify(body) });

const SAVASSI = { id: "merchant-IFOOD", name: "Cantina Suprema — Savassi", corporateName: "Cantina LTDA" };
const CENTRO = { id: "merchant-2", name: "Cantina Suprema — Centro", corporateName: "Cantina LTDA" };

/** iFood by path: the token grant, the merchant list, a merchant's detail, an order call. */
function ifood(overrides: Partial<Record<"token" | "merchants" | "detail" | "order", Answer>> = {}) {
  const answers: Record<string, Answer> = {
    token: json({ accessToken: "app-token", type: "bearer", expiresIn: 21600 }),
    merchants: json([SAVASSI]),
    detail: (request) =>
      json({
        id: request.url.split("/").at(-1),
        address: { street: "Rua Pernambuco", number: "1000", district: "Savassi", city: "Belo Horizonte" },
      }),
    order: { status: 202, body: "" },
    ...overrides,
  };
  return scriptedHttp((request) => {
    const kind = request.url.includes("/oauth/token")
      ? "token"
      : /\/merchant\/v1\.0\/merchants\?/u.test(request.url)
        ? "merchants"
        : request.url.includes("/merchant/v1.0/merchants/")
          ? "detail"
          : "order";
    const answer = answers[kind]!;
    return typeof answer === "function" ? answer(request) : answer;
  });
}

const form = (request: MarketplaceHttpRequest | undefined) => Object.fromEntries(new URLSearchParams(request?.body ?? ""));
const opened = (sealed: unknown) => JSON.parse(Buffer.from(String(sealed).slice("sealed:".length), "base64").toString());
const later = (h: Harness, seconds: number) => h.setNow(new Date(h.clock.at.getTime() + seconds * 1000));

describe("opening a centralized link", () => {
  it("is unavailable with no app configured; the store's own credentials still connect", async () => {
    const http = ifood();
    const h = createHarness({ http });
    expect(await h.engine.linkState({ clientId: TENANT, provider: "IFOOD" })).toEqual({ available: false, pending: null });
    expect(await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" })).toMatchObject({ kind: "refused", code: "UNAVAILABLE" });
    expect(await h.engine.checkLink({ clientId: TENANT, provider: "IFOOD" })).toMatchObject({ kind: "refused", code: "UNAVAILABLE" });
    expect(http.requests).toEqual([]);
  });

  it("opens an attempt with the portal and no code, asking iFood nothing", async () => {
    const http = ifood();
    const h = createHarness({ http, appCredentials });

    const started = await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });

    expect(started).toEqual({
      kind: "started",
      pending: {
        userCode: "",
        verificationUrl: "https://portal.ifood.com.br/apps",
        verificationUrlComplete: "https://portal.ifood.com.br/apps",
        expiresAt: new Date(h.clock.at.getTime() + 30 * 60_000),
        mode: "app",
        seenAt: null,
        checkedAt: null,
      },
    });
    expect(http.requests).toEqual([]);
    expect(h.memory.tables.marketplaceLinkAttempt.rows).toHaveLength(1);
  });

  it("refuses the code exchange: a centralized link has no code", async () => {
    const h = createHarness({ http: ifood(), appCredentials });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
    expect(
      await h.engine.finishLink({ clientId: TENANT, provider: "IFOOD", authorizationCode: "X", actorId: null }),
    ).toMatchObject({ kind: "refused", code: "UNAVAILABLE" });
  });

  it("Cancelar ends the attempt and nothing else", async () => {
    const h = createHarness({ http: ifood(), appCredentials });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
    await h.engine.cancelLink({ clientId: TENANT, provider: "IFOOD" });
    expect(h.memory.tables.marketplaceLinkAttempt.rows).toEqual([]);
    expect(await h.engine.linkState({ clientId: TENANT, provider: "IFOOD" })).toEqual({ available: true, pending: null });
  });
});

describe("checking for the authorization", () => {
  it("lists every store the app sees with its address through the app's own token, and stamps when one was first seen", async () => {
    const http = ifood({ merchants: json([SAVASSI, CENTRO]) });
    const h = createHarness({ http, appCredentials });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
    const at = h.clock.at;

    const checked = await h.engine.checkLink({ clientId: TENANT, provider: "IFOOD" });

    expect(form(http.requests[0])).toEqual({ grantType: "client_credentials", clientId: "app-id", clientSecret: "app-secret" });
    expect(http.requests[1]?.headers.Authorization).toBe("Bearer app-token");
    expect(checked).toMatchObject({
      kind: "checked",
      pending: { mode: "app", seenAt: at, checkedAt: at },
      merchants: [
        { ...SAVASSI, taken: false, address: "Rua Pernambuco, 1000 · Savassi" },
        { ...CENTRO, taken: false, address: "Rua Pernambuco, 1000 · Savassi" },
      ],
    });
  });

  it("finds nothing yet: no seenAt, and the attempt is renewed", async () => {
    const h = createHarness({ http: ifood({ merchants: json([]) }), appCredentials });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
    later(h, 600);

    const checked = await h.engine.checkLink({ clientId: TENANT, provider: "IFOOD" });

    expect(checked).toMatchObject({ kind: "checked", merchants: [], pending: { seenAt: null, expiresAt: new Date(h.clock.at.getTime() + 30 * 60_000) } });
  });

  it("lists a store another account holds as taken, and it never counts as the authorization arriving", async () => {
    const h = createHarness({ http: ifood(), appCredentials });
    h.memory.tables.marketplaceIntegration.rows.push({
      id: "held",
      clientId: OTHER,
      provider: "IFOOD",
      credentials: "",
      externalMerchantId: SAVASSI.id,
      archivedAt: null,
      authMode: "LINKED",
    });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });

    const checked = await h.engine.checkLink({ clientId: TENANT, provider: "IFOOD" });

    expect(checked).toMatchObject({ kind: "checked", pending: { seenAt: null }, merchants: [{ id: SAVASSI.id, taken: true }] });
  });

  it("keeps the card's name and id when a detail does not answer", async () => {
    const h = createHarness({ http: ifood({ detail: { status: 503, body: "" } }), appCredentials });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
    expect(await h.engine.checkLink({ clientId: TENANT, provider: "IFOOD" })).toMatchObject({ merchants: [{ id: SAVASSI.id, address: null }] });
  });

  it("answers a list that did not come as retry, changing nothing", async () => {
    const h = createHarness({ http: ifood({ merchants: { status: 503, body: "" } }), appCredentials });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
    expect(await h.engine.checkLink({ clientId: TENANT, provider: "IFOOD" })).toMatchObject({ kind: "retry" });
    expect(h.memory.tables.marketplaceLinkAttempt.rows[0]).toMatchObject({ seenAt: null, checkedAt: null });
  });

  it("reads the state again with a check of its own once the last one is 30 s old, and never sooner", async () => {
    const http = ifood();
    const h = createHarness({ http, appCredentials });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
    // Nothing checked yet: the first read asks.
    expect((await h.engine.linkState({ clientId: TENANT, provider: "IFOOD" })).pending).toMatchObject({ seenAt: h.clock.at });
    const asked = http.requests.length;

    later(h, 5);
    await h.engine.linkState({ clientId: TENANT, provider: "IFOOD" });

    expect(http.requests).toHaveLength(asked);
  });

  it("keeps checking an attempt whose seen store another account took, until a new one arrives (FUT-9608)", async () => {
    const listed = { merchants: [SAVASSI] };
    const h = createHarness({ http: ifood({ merchants: () => json(listed.merchants) }), appCredentials });
    const input = { clientId: TENANT, provider: "IFOOD" as const };
    await h.engine.startLink(input);
    expect((await h.engine.linkState(input)).pending?.seenAt).toEqual(h.clock.at);
    await h.engine.startLink({ ...input, clientId: OTHER });
    await h.engine.selectLinkedMerchant({ ...input, clientId: OTHER, merchantId: SAVASSI.id });
    later(h, 5);
    expect(await h.engine.checkLink(input)).toMatchObject({ kind: "checked", pending: { seenAt: null }, merchants: [{ taken: true }] });

    listed.merchants = [SAVASSI, CENTRO];
    later(h, 31);
    expect(await h.engine.sweepLinks()).toMatchObject({ seen: [input] });
  });

  it("renews a live attempt on every read, so a card left open keeps being checked (R2)", async () => {
    const h = createHarness({ http: ifood({ merchants: json([]) }), appCredentials });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
    later(h, 20 * 60);
    await h.engine.linkState({ clientId: TENANT, provider: "IFOOD" });
    later(h, 5);
    const state = await h.engine.linkState({ clientId: TENANT, provider: "IFOOD" });
    expect(state.pending?.expiresAt).toEqual(new Date(h.clock.at.getTime() + 30 * 60_000));
  });

  it("leaves the attempt as it was when the read's own check fails", async () => {
    const h = createHarness({ http: ifood({ merchants: { status: 503, body: "" } }), appCredentials });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
    // Only renewed: no list came, so neither seen nor checked.
    expect(await h.engine.linkState({ clientId: TENANT, provider: "IFOOD" })).toMatchObject({ available: true, pending: { seenAt: null, checkedAt: null } });
  });
});

describe("the periodic check", () => {
  it("asks one list for every store waiting, answers those it saw, and skips them on the next pass", async () => {
    const http = ifood();
    const h = createHarness({ http, appCredentials });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
    await h.engine.startLink({ clientId: OTHER, provider: "IFOOD" });

    expect(await h.engine.sweepLinks()).toEqual({
      seen: [{ clientId: TENANT, provider: "IFOOD" }, { clientId: OTHER, provider: "IFOOD" }],
      waiting: 0,
    });
    const lists = http.requests.filter((request) => request.url.includes("merchants?"));
    expect(lists).toHaveLength(1);
    expect(h.linkSeen).toEqual([`${TENANT}:IFOOD`, `${OTHER}:IFOOD`]);
    // Nobody waits: no half-minute pass is queued.
    expect(h.queued.filter((job) => job.name === "marketplace.link-check")).toEqual([]);

    later(h, 60);
    expect(await h.engine.sweepLinks()).toEqual({ seen: [], waiting: 0 });
    expect(http.requests.filter((request) => request.url.includes("merchants?"))).toHaveLength(1);
  });

  it("skips an attempt checked under 30 s ago, and an expired one", async () => {
    const http = ifood({ merchants: json([]) });
    const h = createHarness({ http, appCredentials });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
    await h.engine.sweepLinks();
    const asked = http.requests.length;

    later(h, 10);
    await h.engine.sweepLinks();
    expect(http.requests).toHaveLength(asked);

    later(h, 31 * 60);
    expect(await h.engine.sweepLinks()).toEqual({ seen: [], waiting: 0 });
    expect(http.requests).toHaveLength(asked);
  });

  it("queues one half-minute pass per tick while a store waits, and the half pass queues none", async () => {
    const h = createHarness({ http: ifood({ merchants: json([]) }), appCredentials });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });

    expect(await h.engine.sweepLinks()).toEqual({ seen: [], waiting: 1 });
    later(h, 30);
    await h.engine.sweepLinks({ half: true });

    const queued = h.enqueued.filter((job) => job.name === "marketplace.link-check");
    expect(queued).toEqual([expect.objectContaining({ payload: { half: true }, delayMs: 30_000 })]);
    expect(h.linkSeen).toEqual([]);
  });
});

describe("picking the store", () => {
  it("writes a LINKED, verified connection whose calls use the app's own token", async () => {
    const http = ifood();
    const h = createHarness({ http, appCredentials });
    await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });

    const picked = await h.engine.selectLinkedMerchant({ clientId: TENANT, provider: "IFOOD", merchantId: SAVASSI.id, actorId: "user-1" });

    expect(picked).toMatchObject({
      kind: "selected",
      integration: { authMode: "LINKED", status: "VERIFIED", connected: true, enabled: true, externalMerchantId: SAVASSI.id },
    });
    const [row] = h.memory.tables.marketplaceIntegration.rows;
    expect(opened(row?.credentials)).toEqual({ clientId: "", clientSecret: "", webhookSecret: null, app: true });
    expect(JSON.stringify(picked)).not.toMatch(/app-secret|app-token/);
    expect(h.memory.tables.marketplaceLinkAttempt.rows).toEqual([]);
    expect(h.published).toContain(TENANT);

    // An order from the app's webhook, confirmed with the app's token: no grant, no refresh.
    const outcome = await deliverIfood(h, ifoodPlaced("ext-1"));
    if (outcome.kind !== "ingested") throw new Error(outcome.kind);
    await h.engine.decide({ clientId: TENANT, orderId: outcome.orderId, decision: "ACCEPT" });
    expect(await h.engine.runOutbound({ clientId: TENANT, orderId: outcome.orderId, action: "confirm" }, { attempt: 1, maxAttempts: 3 })).toEqual({
      kind: "done",
      action: "confirm",
    });
    expect(http.requests.at(-1)?.headers.Authorization).toBe("Bearer app-token");
    expect(http.requests.filter((request) => request.url.includes("/oauth/token"))).toHaveLength(1);
  });

  it("refuses a store the app does not see, and one another account holds", async () => {
    const h = createHarness({ http: ifood(), appCredentials });
    expect(await h.engine.selectLinkedMerchant({ clientId: TENANT, provider: "IFOOD", merchantId: "nope" })).toMatchObject({
      kind: "refused",
      code: "UNKNOWN_MERCHANT",
    });
    h.memory.tables.marketplaceIntegration.rows.push({
      id: "held",
      clientId: OTHER,
      provider: "IFOOD",
      credentials: "",
      externalMerchantId: SAVASSI.id,
      archivedAt: null,
      authMode: "LINKED",
    });
    expect(await h.engine.selectLinkedMerchant({ clientId: TENANT, provider: "IFOOD", merchantId: SAVASSI.id })).toMatchObject({
      kind: "refused",
      code: "MERCHANT_TAKEN",
    });
    expect(h.memory.tables.marketplaceIntegration.rows.filter((row) => row.clientId === TENANT)).toEqual([]);
  });

  it("reconnects a disconnected store: unarchived, with its audit line", async () => {
    const h = createHarness({ http: ifood(), appCredentials });
    await h.engine.selectLinkedMerchant({ clientId: TENANT, provider: "IFOOD", merchantId: SAVASSI.id, actorId: "user-1" });
    await h.engine.upsertIntegrations({ clientId: TENANT, actorId: "user-1", rows: [{ operation: "archive", provider: "IFOOD" }] });

    await h.engine.selectLinkedMerchant({ clientId: TENANT, provider: "IFOOD", merchantId: SAVASSI.id, actorId: "user-1" });

    expect((await h.engine.integrations(TENANT))[0]).toMatchObject({ authMode: "LINKED", archivedAt: null });
    expect(h.audited.map((entry) => entry.action)).toEqual(["marketplace.integration.archive", "marketplace.integration.unarchive"]);
  });
});

describe("a store linked through the code flow before FUT-5798", () => {
  it("still refreshes its own token on the shipped adapter, once the access token is gone", async () => {
    const refreshed = (request: MarketplaceHttpRequest) =>
      form(request).grantType === "refresh_token"
        ? json({ accessToken: "store-access-2", type: "bearer", expiresIn: 21600 })
        : json({ accessToken: "app-token", type: "bearer", expiresIn: 21600 });
    const http = ifood({ token: refreshed });
    const h = createHarness({ http, appCredentials });
    const sealed = `sealed:${Buffer.from(JSON.stringify({ clientId: "", clientSecret: "", webhookSecret: null, refreshToken: "refresh-1" })).toString("base64")}`;
    await h.memory.tables.marketplaceIntegration.create({
      data: { clientId: TENANT, provider: "IFOOD", credentials: sealed, authMode: "LINKED", environment: "PRODUCTION", status: "VERIFIED", enabled: true, externalMerchantId: "merchant-IFOOD", ackSlaSeconds: 300 },
    });
    const outcome = await deliverIfood(h, ifoodPlaced("ext-9"));
    if (outcome.kind !== "ingested") throw new Error(outcome.kind);
    await h.engine.decide({ clientId: TENANT, orderId: outcome.orderId, decision: "ACCEPT" });

    expect(await h.engine.runOutbound({ clientId: TENANT, orderId: outcome.orderId, action: "confirm" }, { attempt: 1, maxAttempts: 3 })).toEqual({
      kind: "done",
      action: "confirm",
    });
    expect(form(http.requests.find((request) => request.url.includes("/oauth/token")))).toMatchObject({ grantType: "refresh_token", refreshToken: "refresh-1" });
    expect(http.requests.at(-1)?.headers.Authorization).toBe("Bearer store-access-2");
  });
});

describe("the address line", () => {
  it("reads the street, the number and the district, with the documented fallbacks", () => {
    expect(ifoodAddressLine({ address: { street: "Rua A", number: "10", district: "Centro" } })).toBe("Rua A, 10 · Centro");
    expect(ifoodAddressLine({ address: { streetName: "Rua B", streetNumber: 7, neighborhood: "Lourdes" } })).toBe("Rua B, 7 · Lourdes");
    expect(ifoodAddressLine({ address: { street: "Rua C" } })).toBe("Rua C");
    // The sandbox's detail of 2026-12-03: the street already names the number and the district.
    expect(ifoodAddressLine({ address: { street: "Ramal Bujari, 122, Bujari", number: "122", district: "Bujari" } })).toBe("Ramal Bujari, 122, Bujari");
    expect(ifoodAddressLine({ address: {} })).toBeNull();
    expect(ifoodAddressLine({})).toBeNull();
  });
});
