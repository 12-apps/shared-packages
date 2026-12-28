import { describe, expect, it, vi } from "vitest";

import type { MarketplaceAdapter, OutboundResult } from "../core/adapter";
import { AfterLinkRetryError, MARKETPLACE_AFTER_LINK_JOB } from "../core/after-link";
import { createIfoodAdapter } from "../ifood";
import { IFOOD_ADAPTER_COPY_EN_US } from "../ifood/en-US";
import { TENANT, createHarness, type Harness } from "./harness";

/**
 * FUT-7710: what a marketplace has to be told once a store is connected. Here
 * it is iFood's own adapter with an `afterLink` of the case's: the engine
 * knows no provider. 99Food's call is `99food/__tests__/apply-opt-in.test.ts`.
 */

const PROVIDER = "IFOOD";
const PAYLOAD = { clientId: TENANT, provider: PROVIDER };
const CREDENTIALS = { clientId: "id", clientSecret: "made-up", webhookSecret: null };
const ACTOR = "user-1";

function telling(answer: OutboundResult = { kind: "accepted" }) {
  const calls: (string | undefined)[] = [];
  const adapter: MarketplaceAdapter = {
    ...createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US }),
    afterLink: async (ctx) => {
      calls.push(ctx.merchantId);
      return answer;
    },
  };
  return { h: createHarness({ adapters: [adapter] }), calls };
}

/** The same, linked with a code: the marketplace names these stores, and one alone is picked by itself. */
function linkable(stores: string[]) {
  const grant = { accessToken: "access-1", expiresInSeconds: 21_600, refreshToken: "refresh-1" };
  const adapter: MarketplaceAdapter = {
    ...createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US }),
    appLinking: undefined,
    linking: {
      requestCode: async () => ({
        kind: "ok",
        value: { userCode: "AB-CD", verificationUrl: "https://m.test/code", verificationUrlComplete: "https://m.test/code?c=AB-CD", expiresInSeconds: 600, verifier: "verifier-1" },
      }),
      exchange: async () => ({ kind: "ok", value: grant }),
      refresh: async () => ({ kind: "ok", value: grant }),
      merchants: async () => ({ kind: "ok", value: stores.map((id) => ({ id, name: id, corporateName: null })) }),
    },
    afterLink: async () => ({ kind: "accepted" }),
  };
  return { h: createHarness({ adapters: [adapter], appCredentials: () => ({ clientId: "app", clientSecret: "made-up", webhookSecret: null }) }) };
}

const linkWithCode = async (h: Harness) => {
  await h.engine.startLink(PAYLOAD);
  return h.engine.finishLink({ ...PAYLOAD, authorizationCode: "AUTH-1", actorId: ACTOR, enabled: true });
};
const asked = (h: Harness) => h.queued.filter((job) => job.name === MARKETPLACE_AFTER_LINK_JOB).length;
const connect = (h: Harness) =>
  h.engine.saveIntegration({ ...PAYLOAD, enabled: true, externalMerchantId: "m-1", credentials: CREDENTIALS });
const bulk = (h: Harness, row: Parameters<Harness["engine"]["upsertIntegrations"]>[0]["rows"][number], validateOnly = false) =>
  h.engine.upsertIntegrations({ clientId: TENANT, actorId: ACTOR, rows: [row], validateOnly });

describe("when the marketplace is told", () => {
  it("on a connection saved again whole, only what connects it asks: not the switch already on", async () => {
    const { h } = telling();
    await connect(h);
    await h.engine.saveIntegration({ ...PAYLOAD, enabled: true, externalMerchantId: "m-1", autoAccept: true });
    expect(asked(h)).toBe(1);

    await h.engine.saveIntegration({ ...PAYLOAD, externalMerchantId: "m-2" });
    expect(asked(h)).toBe(2);
  });

  it("the bulk save asks after its commit, a validateOnly one never, and an unarchived connection is on again", async () => {
    const { h } = telling();
    const row = { provider: PROVIDER, enabled: true, externalMerchantId: "m-1", credentials: CREDENTIALS };
    await bulk(h, row, true);
    expect(asked(h)).toBe(0);
    await bulk(h, row);
    expect(asked(h)).toBe(1);
    await bulk(h, { provider: PROVIDER, autoAccept: true });
    await bulk(h, { operation: "archive", provider: PROVIDER });
    expect(asked(h)).toBe(1);
    h.setNow(new Date(h.clock.at.getTime() + 1_000));
    await bulk(h, { operation: "unarchive", provider: PROVIDER });
    expect(asked(h)).toBe(2);
  });

  it("credentials saved again in bulk ask again, on a store already on", async () => {
    const { h } = telling();
    await connect(h);
    h.setNow(new Date(h.clock.at.getTime() + 1_000));
    await bulk(h, { provider: PROVIDER, credentials: CREDENTIALS });
    expect(asked(h)).toBe(2);
  });

  it.each([
    ["at the code, when the marketplace names one store", ["m-1"], 1],
    ["at the pick, when it names two", ["m-1", "m-2"], 0],
  ])("a store linked with a code asks once: %s", async (_when, stores, atTheCode) => {
    const { h } = linkable(stores);
    expect(await linkWithCode(h)).toMatchObject({ kind: "linked" });
    expect(asked(h)).toBe(atTheCode);
    if (atTheCode === 1) return;

    expect(await h.engine.selectLinkedMerchant({ ...PAYLOAD, merchantId: "m-2" })).toMatchObject({ kind: "selected" });
    expect(asked(h)).toBe(1);
  });

  it("a marketplace with no word of its own has no job, on a host that removes no category (FUT-7685)", async () => {
    const h = createHarness({ adapters: [createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_EN_US })] });
    await connect(h);
    expect(asked(h)).toBe(0);
  });

  it("a connection with no credentials asks nothing", async () => {
    const { h } = telling();
    await h.engine.saveIntegration({ ...PAYLOAD, enabled: true, externalMerchantId: "m-1" });
    expect(asked(h)).toBe(0);
  });
});

describe("runAfterLink", () => {
  it("calls as the store, and skips one switched off since", async () => {
    const { h, calls } = telling();
    await connect(h);
    expect(await h.engine.runAfterLink(PAYLOAD, { attempt: 1, maxAttempts: 6 })).toEqual({ kind: "done" });
    h.patchIntegration({ enabled: false });
    expect(await h.engine.runAfterLink(PAYLOAD, { attempt: 1, maxAttempts: 6 })).toMatchObject({ kind: "skipped" });
    expect(calls).toEqual(["m-1"]);
  });

  it("ends, logged, on credentials that do not open", async () => {
    const { h, calls } = telling();
    await connect(h);
    h.patchIntegration({ credentials: "sealed-with-another-key" });
    expect(await h.engine.runAfterLink(PAYLOAD, { attempt: 1, maxAttempts: 6 })).toEqual({ kind: "failed" });
    expect(calls).toEqual([]);
    expect(h.logged.at(-1)).toMatchObject({ level: "error" });
  });

  it("ends too on a linked store's blob that does not open", async () => {
    const { h } = linkable(["m-1"]);
    await linkWithCode(h);
    h.patchIntegration({ credentials: "sealed-with-another-key" });
    expect(await h.engine.runAfterLink(PAYLOAD, { attempt: 1, maxAttempts: 6 })).toEqual({ kind: "failed" });
  });

  it("a read that fails for another reason is thrown for the queue, logged as it came, and the next try calls", async () => {
    const { h, calls } = telling();
    await connect(h);
    const lost = new Error("connection reset by peer");
    vi.spyOn(h.memory.db.marketplaceIntegration, "findUnique").mockRejectedValueOnce(lost);
    await expect(h.engine.runAfterLink(PAYLOAD, { attempt: 1, maxAttempts: 6 })).rejects.toBe(lost);
    expect(h.loggedErrors).toEqual([lost]);
    expect(calls).toEqual([]);

    expect(await h.engine.runAfterLink(PAYLOAD, { attempt: 2, maxAttempts: 6 })).toEqual({ kind: "done" });
    expect(calls).toEqual(["m-1"]);
  });

  it.each([
    [5_000, undefined],
    [90_000, 90_000],
    [86_400_000, undefined],
  ])("told to wait %i ms after the first try, it carries %s", async (retryAfterMs, carried) => {
    const { h } = telling({ kind: "retry", reason: "later", retryAfterMs });
    await connect(h);
    const failure = await h.engine.runAfterLink(PAYLOAD, { attempt: 1, maxAttempts: 6 }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(AfterLinkRetryError);
    expect((failure as AfterLinkRetryError).retryAfterMs).toBe(carried);
  });
});
