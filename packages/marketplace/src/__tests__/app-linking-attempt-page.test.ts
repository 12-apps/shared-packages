import { describe, expect, it } from "vitest";

import type { MarketplaceAdapter, MarketplaceHttpResponse } from "../core/adapter";
import type { AppLinkCallContext, LinkResult, MarketplaceAppCredentialsPort, MarketplaceAppLinking } from "../core/linking-port";
import { createIfoodAdapter } from "../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../ifood/en-US";
import { TENANT, createHarness, scriptedHttp, type Harness } from "./harness";

/**
 * FUT-7703: a marketplace that gives each linking attempt its OWN
 * authorization page (99Food's `authorizationpage/getUrl`, valid 7 days)
 * states `portalUrlFor`; the engine asks it at Conectar, stores it on the
 * attempt, serves it, and asks a new one once it is older than
 * `portalUrlLifeMs`. A refusal or a lost answer opens no attempt. iFood's
 * static portal is the same engine with neither stated (its suite is
 * `app-linking.test.ts`, unchanged). The HTTP client is a fake.
 */

const APP = { clientId: "app-id", clientSecret: "app-secret", webhookSecret: null };
const appCredentials: MarketplaceAppCredentialsPort = (provider) => (provider === "IFOOD" ? APP : null);
const json = (body: unknown): MarketplaceHttpResponse => ({ status: 200, body: JSON.stringify(body) });
const DAY = 24 * 60 * 60_000;

/** iFood's centralized app: the token and an empty store list, for the attempt's periodic reads. */
const http = () =>
  scriptedHttp((request) =>
    request.url.includes("/oauth/token") ? json({ accessToken: "app-token", type: "bearer", expiresIn: 21600 }) : json([]),
  );

/** iFood's adapter, its linking given a per-attempt page answered by `pages` in order (the last repeats). */
function adapterWith(pages: readonly (LinkResult<string> | Error)[], lifeMs?: number) {
  const asked: AppLinkCallContext[] = [];
  const ifood = createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US });
  const linking = ifood.appLinking as MarketplaceAppLinking;
  const adapter: MarketplaceAdapter = {
    ...ifood,
    appLinking: {
      ...linking,
      merchants: (ctx) => linking.merchants(ctx),
      address: (ctx, id) => linking.address(ctx, id),
      portalUrlFor: async (ctx) => {
        asked.push(ctx);
        const page = pages[Math.min(asked.length - 1, pages.length - 1)]!;
        if (page instanceof Error) throw page;
        return page;
      },
      ...(lifeMs === undefined ? {} : { portalUrlLifeMs: lifeMs }),
    },
  };
  return { adapter, asked };
}

const page = (n: number): LinkResult<string> => ({ kind: "ok", value: `https://page.test/authorize?attempt=${n}` });
const later = (h: Harness, ms: number) => h.setNow(new Date(h.clock.at.getTime() + ms));
const start = (h: Harness) => h.engine.startLink({ clientId: TENANT, provider: "IFOOD" });
const state = (h: Harness) => h.engine.linkState({ clientId: TENANT, provider: "IFOOD" });
const check = (h: Harness) => h.engine.checkLink({ clientId: TENANT, provider: "IFOOD" });

/** Move the clock `ms` on, keeping the attempt itself alive: it lives 30 minutes from its last read; only the page's own life is under test. */
function laterKeptAlive(h: Harness, ms: number) {
  later(h, ms);
  const [row] = h.memory.tables.marketplaceLinkAttempt.rows as { expiresAt: Date }[];
  row!.expiresAt = new Date(h.clock.at.getTime() + 30 * 60_000);
}

describe("a per-attempt authorization page", () => {
  it("[T12] Conectar asks the page, stores it on the attempt and serves it", async () => {
    const { adapter, asked } = adapterWith([page(1)]);
    const h = createHarness({ http: http(), appCredentials, adapters: [adapter] });

    const started = await start(h);

    expect(started).toMatchObject({
      kind: "started",
      pending: { verificationUrl: "https://page.test/authorize?attempt=1", mode: "app" },
    });
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ environment: "PRODUCTION", credentials: APP });
    expect(h.memory.tables.marketplaceLinkAttempt.rows).toMatchObject([
      { verificationUrl: "https://page.test/authorize?attempt=1", createdAt: h.clock.at },
    ]);
    expect(await state(h)).toMatchObject({ available: true, pending: { verificationUrl: "https://page.test/authorize?attempt=1" } });
  });

  it("Reconectar asks a new page for the new attempt", async () => {
    const { adapter } = adapterWith([page(1), page(2)]);
    const h = createHarness({ http: http(), appCredentials, adapters: [adapter] });

    await start(h);
    expect(await start(h)).toMatchObject({ pending: { verificationUrl: "https://page.test/authorize?attempt=2" } });
    expect(h.memory.tables.marketplaceLinkAttempt.rows).toHaveLength(1);
  });

  it("[T13] a page past its life is asked again and stored on that attempt; one still valid is not", async () => {
    const { adapter, asked } = adapterWith([page(1), page(2)], 7 * DAY);
    const h = createHarness({ http: http(), appCredentials, adapters: [adapter] });
    await start(h);

    laterKeptAlive(h, 7 * DAY - 1);
    expect(await state(h)).toMatchObject({ pending: { verificationUrl: "https://page.test/authorize?attempt=1" } });
    expect(asked).toHaveLength(1);

    laterKeptAlive(h, 1);
    expect(await state(h)).toMatchObject({ pending: { verificationUrl: "https://page.test/authorize?attempt=2" } });
    expect(asked).toHaveLength(2);
    expect(h.memory.tables.marketplaceLinkAttempt.rows).toMatchObject([
      { verificationUrl: "https://page.test/authorize?attempt=2", createdAt: h.clock.at },
    ]);
  });

  it("[T13] the check the person asks for renews a page past its life too", async () => {
    const { adapter, asked } = adapterWith([page(1), page(2)], DAY);
    const h = createHarness({ http: http(), appCredentials, adapters: [adapter] });
    await start(h);

    laterKeptAlive(h, DAY);
    expect(await check(h)).toMatchObject({ kind: "checked", pending: { verificationUrl: "https://page.test/authorize?attempt=2" } });
    expect(asked).toHaveLength(2);
    expect(h.memory.tables.marketplaceLinkAttempt.rows).toMatchObject([{ verificationUrl: "https://page.test/authorize?attempt=2" }]);
  });

  it("a renewal whose new page is not https keeps the old page, logged", async () => {
    const { adapter } = adapterWith([page(1), { kind: "ok", value: "http://page.test/authorize" }], DAY);
    const h = createHarness({ http: http(), appCredentials, adapters: [adapter] });
    await start(h);

    laterKeptAlive(h, DAY);
    expect(await state(h)).toMatchObject({ pending: { verificationUrl: "https://page.test/authorize?attempt=1" } });
    expect(h.memory.tables.marketplaceLinkAttempt.rows).toMatchObject([{ verificationUrl: "https://page.test/authorize?attempt=1" }]);
    expect(h.logged).toEqual([{ level: "warn", message: expect.stringContaining("not renewed: MARKETPLACE_REFUSED") }]);
  });

  it("a renewal whose adapter throws keeps the old page, reported once at error", async () => {
    const { adapter } = adapterWith([page(1), new TypeError("cannot read properties of undefined")], DAY);
    const h = createHarness({ http: http(), appCredentials, adapters: [adapter] });
    await start(h);

    laterKeptAlive(h, DAY);

    expect(await state(h)).toMatchObject({ pending: { verificationUrl: "https://page.test/authorize?attempt=1" } });
    expect(h.logged).toEqual([{ level: "error", message: expect.stringContaining(`authorization page of ${TENANT} threw`) }]);
  });

  it("a renewal whose answer is lost keeps the old page, one warning", async () => {
    const { adapter } = adapterWith([page(1), { kind: "retry", reason: "socket hang up" }], DAY);
    const h = createHarness({ http: http(), appCredentials, adapters: [adapter] });
    await start(h);

    laterKeptAlive(h, DAY);

    expect(await state(h)).toMatchObject({ pending: { verificationUrl: "https://page.test/authorize?attempt=1" } });
    expect(h.logged).toEqual([{ level: "warn", message: expect.stringContaining("not renewed: socket hang up") }]);
  });

  it("a renewal the marketplace refuses keeps the old page, one warning", async () => {
    const { adapter } = adapterWith([page(1), { kind: "refused", status: 403, message: "app not allowed" }], DAY);
    const h = createHarness({ http: http(), appCredentials, adapters: [adapter] });
    await start(h);

    laterKeptAlive(h, DAY);

    expect(await state(h)).toMatchObject({ pending: { verificationUrl: "https://page.test/authorize?attempt=1" } });
    expect(h.logged).toEqual([{ level: "warn", message: expect.stringContaining("not renewed: MARKETPLACE_REFUSED") }]);
  });

  it("[T14] a refused page opens no attempt", async () => {
    const { adapter } = adapterWith([{ kind: "refused", status: 403, message: "app not allowed" }]);
    const h = createHarness({ http: http(), appCredentials, adapters: [adapter] });

    expect(await start(h)).toMatchObject({ kind: "refused", code: "MARKETPLACE_REFUSED" });
    expect(h.memory.tables.marketplaceLinkAttempt.rows).toEqual([]);
    expect(h.logged).toEqual([]);
  });

  it("[T14] a lost answer opens no attempt and is a retry", async () => {
    const { adapter } = adapterWith([{ kind: "retry", reason: "socket hang up" }]);
    const h = createHarness({ http: http(), appCredentials, adapters: [adapter] });

    expect(await start(h)).toEqual({ kind: "retry", reason: "socket hang up" });
    expect(h.memory.tables.marketplaceLinkAttempt.rows).toEqual([]);
    expect(h.logged).toEqual([]);
  });

  it("an adapter that throws at Conectar opens no attempt, and its error reaches the host's logger", async () => {
    const { adapter } = adapterWith([new TypeError("cannot read properties of undefined")]);
    const h = createHarness({ http: http(), appCredentials, adapters: [adapter] });

    expect(await start(h)).toEqual({ kind: "retry", reason: "cannot read properties of undefined" });
    expect(h.memory.tables.marketplaceLinkAttempt.rows).toEqual([]);
    expect(h.logged).toEqual([{ level: "error", message: expect.stringContaining(`authorization page of ${TENANT} threw`) }]);
  });

  it("[T14] a page that is not https opens no attempt", async () => {
    const { adapter } = adapterWith([{ kind: "ok", value: "http://page.test/authorize" }]);
    const h = createHarness({ http: http(), appCredentials, adapters: [adapter] });

    expect(await start(h)).toMatchObject({ kind: "refused", code: "MARKETPLACE_REFUSED" });
    expect(h.memory.tables.marketplaceLinkAttempt.rows).toEqual([]);
    expect(h.logged).toEqual([]);
  });
});
