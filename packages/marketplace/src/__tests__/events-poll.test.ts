import { describe, expect, it, vi } from "vitest";

import type { MarketplaceHttpRequest, MarketplaceHttpResponse } from "../core/adapter";
import type { MarketplaceAppCredentialsPort } from "../core/linking-port";
import { MARKETPLACE_EVENTS_POLL_EVERY_MS, MARKETPLACE_JOBS } from "../server/jobs";
import { TENANT, createHarness, deliverIfood, ifoodEvent, ifoodPlaced, scriptedHttp, type Harness } from "./harness";

/* eslint-disable test-flakiness/no-test-isolation --
   Every case builds its OWN harness (`createHarness`) inside the case, and its
   engine, database and queue are local to it: the rule reads a call on that
   local as a write to shared state. */

/**
 * FUT-7392: iFood's events polled every 30 s through the centralized app,
 * beside the webhook. Each polled event goes through the webhook's own door
 * (the shared owner lookup, then the inbox, whose `(provider, eventId)` drops a
 * repeat), and every polled id is acknowledged, the unclaimed and repeated ones
 * included. The answers are the shapes measured on the real API on 2026-12-17
 * (204 empty; 403 naming `unauthorizedMerchants`); the HTTP client is a fake.
 */

const APP = { clientId: "app-id", clientSecret: "app-secret", webhookSecret: null };
const appCredentials: MarketplaceAppCredentialsPort = (provider) => (provider === "IFOOD" ? APP : null);
const MERCHANT = "merchant-IFOOD";
const POLL_URL = "https://merchant-api.ifood.com.br/events/v1.0/events:polling?categories=ALL";
const ACK_URL = "https://merchant-api.ifood.com.br/events/v1.0/events/acknowledgment";

type Answer = MarketplaceHttpResponse | ((request: MarketplaceHttpRequest) => MarketplaceHttpResponse);
const json = (body: unknown, status = 200): MarketplaceHttpResponse => ({ status, body: JSON.stringify(body) });
const EMPTY: MarketplaceHttpResponse = { status: 204, body: "" };

/** iFood by path: the token, the app's merchant list, a merchant's detail, the poll (answers in order, the last repeats) and the ack. */
function ifood(polls: readonly Answer[], ack: Answer = { status: 202, body: "" }) {
  const answers = (function* (): Generator<Answer, never> {
    yield* polls;
    for (;;) yield polls.at(-1) ?? EMPTY;
  })();
  return scriptedHttp((request) => {
    if (request.url.includes("/oauth/token")) return json({ accessToken: "app-token", type: "bearer", expiresIn: 21600 });
    if (request.url === POLL_URL) {
      const answer = answers.next().value;
      return typeof answer === "function" ? answer(request) : answer;
    }
    if (request.url === ACK_URL) return typeof ack === "function" ? ack(request) : ack;
    if (/\/merchant\/v1\.0\/merchants\?/u.test(request.url)) return json([{ id: MERCHANT, name: "Loja" }]);
    if (request.url.includes("/merchant/v1.0/merchants/")) return json({ id: MERCHANT, address: { street: "Rua A", number: "1" } });
    return { status: 202, body: "" };
  });
}

async function linkThroughApp(h: Harness): Promise<void> {
  await h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
  const picked = await h.engine.selectLinkedMerchant({ clientId: TENANT, provider: "IFOOD", merchantId: MERCHANT, actorId: null });
  if (picked.kind !== "selected") throw new Error(picked.kind);
}

const polls = (http: ReturnType<typeof scriptedHttp>) => http.requests.filter((request) => request.url === POLL_URL);
const acks = (http: ReturnType<typeof scriptedHttp>) =>
  http.requests.filter((request) => request.url === ACK_URL).map((request) => JSON.parse(request.body ?? "[]") as unknown);
const inbox = (h: Harness) =>
  h.memory.tables.marketplaceInboxEvent.rows.map((row) => ({ eventId: row.eventId, clientId: row.clientId ?? null, acked: row.acknowledgedAt != null }));

describe("the events poll", () => {
  it("polls the app's linked merchants with the app's token, applies each event once and acknowledges every id", async () => {
    const http = ifood([json([ifoodPlaced("ext-1"), ifoodEvent("ext-1", "CFM")])]);
    const h = createHarness({ http, appCredentials });
    await linkThroughApp(h);

    expect(await h.engine.pollEvents()).toEqual({ polled: 2, acknowledged: 2, failed: 0 });

    const [poll] = polls(http);
    expect(poll).toMatchObject({ method: "GET", headers: { Authorization: "Bearer app-token", "x-polling-merchants": MERCHANT } });
    expect(h.created.map((order) => [order.clientId, order.order.externalOrderId])).toEqual([[TENANT, "ext-1"]]);
    expect(acks(http)).toEqual([[{ id: "evt-ext-1" }, { id: "evt-ext-1-CFM" }]]);
    expect(inbox(h)).toEqual([
      { eventId: "evt-ext-1", clientId: TENANT, acked: true },
      { eventId: "evt-ext-1-CFM", clientId: TENANT, acked: true },
    ]);
  });

  it("applies a repeated id once, whether the webhook brought it first or the poll serves it twice, and still acknowledges it", async () => {
    const http = ifood([json([ifoodPlaced("ext-1"), ifoodPlaced("ext-1")]), json([ifoodPlaced("ext-1")])]);
    const h = createHarness({ http, appCredentials });
    await linkThroughApp(h);
    await deliverIfood(h, ifoodPlaced("ext-1"));

    expect(await h.engine.pollEvents()).toEqual({ polled: 2, acknowledged: 1, failed: 0 });
    expect(await h.engine.pollEvents()).toEqual({ polled: 1, acknowledged: 1, failed: 0 });

    expect(h.created).toHaveLength(1);
    expect(h.memory.tables.marketplaceInboxEvent.rows).toHaveLength(1);
    expect(acks(http)).toEqual([[{ id: "evt-ext-1" }], [{ id: "evt-ext-1" }]]);
  });

  it("records an event naming a merchant no store holds with no store, and acknowledges it", async () => {
    const stray = { ...ifoodEvent("ext-9", "CFM"), merchantId: "merchant-unknown" };
    const http = ifood([json([stray])]);
    const h = createHarness({ http, appCredentials });
    await linkThroughApp(h);

    expect(await h.engine.pollEvents()).toEqual({ polled: 1, acknowledged: 1, failed: 0 });
    expect(inbox(h)).toEqual([{ eventId: "evt-ext-9-CFM", clientId: null, acked: true }]);
    expect(acks(http)).toEqual([[{ id: "evt-ext-9-CFM" }]]);
  });

  it("keeps going when one event cannot be recorded: the others are delivered and acknowledged, that one is not", async () => {
    const http = ifood([json([ifoodPlaced("ext-1"), ifoodPlaced("ext-2"), ifoodPlaced("ext-3")])]);
    const h = createHarness({ http, appCredentials });
    await linkThroughApp(h);
    const inboxTable = h.memory.db.marketplaceInboxEvent;
    const create = inboxTable.create.bind(inboxTable);
    vi.spyOn(inboxTable, "create").mockImplementation(async (args) => {
      if ((args as { data: { eventId?: string } }).data.eventId === "evt-ext-2") throw new Error("insert refused");
      return create(args);
    });

    expect(await h.engine.pollEvents()).toEqual({ polled: 3, acknowledged: 2, failed: 1 });
    expect(h.created.map((order) => order.order.externalOrderId)).toEqual(["ext-1", "ext-3"]);
    expect(acks(http)).toEqual([[{ id: "evt-ext-1" }, { id: "evt-ext-3" }]]);
    expect(h.logged.some((line) => line.level === "error" && line.message.includes("evt-ext-2"))).toBe(true);
  });

  it("acknowledges an event that does not normalize too, and records nothing for it", async () => {
    const http = ifood([json([{ id: "evt-odd", code: "???" }])]);
    const h = createHarness({ http, appCredentials });
    await linkThroughApp(h);

    expect(await h.engine.pollEvents()).toMatchObject({ polled: 1, acknowledged: 1 });
    expect(acks(http)).toEqual([[{ id: "evt-odd" }]]);
  });

  it("asks for every category, so the events of a Shipping order come too (iFood's default is narrower)", async () => {
    const http = ifood([EMPTY]);
    const h = createHarness({ http, appCredentials });
    await linkThroughApp(h);

    await h.engine.pollEvents();
    const [poll] = http.requests.filter((request) => request.url.includes("/events/v1.0/events:polling"));
    expect(poll?.url.split("?")[1]).toBe("categories=ALL");
  });

  it("sends no acknowledgment for an empty poll (iFood's 204; an empty ack is a 400)", async () => {
    const http = ifood([EMPTY]);
    const h = createHarness({ http, appCredentials });
    await linkThroughApp(h);

    expect(await h.engine.pollEvents()).toEqual({ polled: 0, acknowledged: 0, failed: 0 });
    expect(polls(http)).toHaveLength(1);
    expect(acks(http)).toEqual([]);
  });

  it("polls again without the merchants a 403 names, and stops when none is left", async () => {
    const refused = json({ error: { message: "403 FORBIDDEN", unauthorizedMerchants: [MERCHANT], code: "Forbidden" } }, 403);
    const http = ifood([refused]);
    const h = createHarness({ http, appCredentials });
    await linkThroughApp(h);

    expect(await h.engine.pollEvents()).toEqual({ polled: 0, acknowledged: 0, failed: 0 });
    expect(polls(http)).toHaveLength(1);
    expect(h.logged.some((line) => line.level === "warn" && line.message.includes(MERCHANT))).toBe(true);
  });

  it("leaves the rows owed when the acknowledgment fails: the next poll serves the events again and acknowledges them", async () => {
    let ackStatus = 503;
    const http = ifood([json([ifoodPlaced("ext-1")])], () => ({ status: ackStatus, body: "" }));
    const h = createHarness({ http, appCredentials });
    await linkThroughApp(h);

    expect(await h.engine.pollEvents()).toEqual({ polled: 1, acknowledged: 0, failed: 1 });
    expect(inbox(h)).toEqual([{ eventId: "evt-ext-1", clientId: TENANT, acked: false }]);

    ackStatus = 202;
    expect(await h.engine.pollEvents()).toEqual({ polled: 1, acknowledged: 1, failed: 0 });
    expect(h.created).toHaveLength(1);
    expect(inbox(h)).toEqual([{ eventId: "evt-ext-1", clientId: TENANT, acked: true }]);
  });

  it("calls nobody with no store linked through the app: a store on its own credentials is not polled", async () => {
    const http = ifood([json([ifoodPlaced("ext-1")])]);
    const h = createHarness({ http, appCredentials });
    await h.connect();

    expect(await h.engine.pollEvents()).toEqual({ polled: 0, acknowledged: 0, failed: 0 });
    expect(http.requests).toEqual([]);
  });

  it("calls nobody when the host configures no app", async () => {
    const http = ifood([json([ifoodPlaced("ext-1")])]);
    const h = createHarness({ http, appCredentials: () => null });
    // A store linked through the app while the host still had one.
    const appLink = JSON.stringify({ clientId: "", clientSecret: "", webhookSecret: null, app: true });
    h.memory.tables.marketplaceIntegration.rows.push({
      id: "linked",
      clientId: TENANT,
      provider: "IFOOD",
      environment: "PRODUCTION",
      authMode: "LINKED",
      credentials: `sealed:${Buffer.from(appLink).toString("base64")}`,
      externalMerchantId: MERCHANT,
      archivedAt: null,
      enabled: true,
    });

    expect(await h.engine.pollEvents()).toEqual({ polled: 0, acknowledged: 0, failed: 0 });
    expect(http.requests).toEqual([]);
  });
});

describe("the events-poll job", () => {
  it("runs every 30 s on the sweep queue, never retried, and calls the engine's poll", async () => {
    const blueprint = MARKETPLACE_JOBS.blueprints["events-poll"];
    expect(blueprint).toMatchObject({ name: "events-poll", queue: "sweeps", concurrency: 1, attempts: 1, interval: { everyMs: 30_000 } });
    expect(MARKETPLACE_EVENTS_POLL_EVERY_MS).toBe(30_000);
    expect("schedule" in blueprint).toBe(false);

    const engine = { pollEvents: vi.fn(async () => ({ polled: 0, acknowledged: 0, failed: 0 })) };
    const logger = { info: () => undefined, warn: () => undefined, error: () => undefined };
    await blueprint.handle(undefined, { engine } as never, { runId: "r", attempt: 1, maxAttempts: 1, logger });
    expect(engine.pollEvents).toHaveBeenCalledTimes(1);
  });
});
