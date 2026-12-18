import { describe, expect, it } from "vitest";

import type { MarketplaceAdapter } from "../core/adapter";
import type { LinkResult } from "../core/linking-port";
import type { MarketplaceMerchantAdapter, MerchantInterruption, MerchantInterruptionInput, RemovalOutcome } from "../core/merchant-port";
import { TENANT, createHarness, type Harness } from "./harness";

/**
 * The store card's engine half (FUT-7393) through a FAKE marketplace that
 * holds closures by id: what `storePauses` reads, and what `upsertStorePauses`
 * checks, sends and stops on. The owner's rules, as assertions: every row is
 * checked before anything is sent; the store's automatic pause is read-only;
 * `validateOnly` sends nothing; a closure too new to remove stops the write.
 */

const ACME = "ACME_EATS";
const PLAIN = "PLAIN";
/** The harness's clock, as an instant `n` minutes from it. */
const minutes = (n: number): Date => new Date(Date.parse("2026-11-11T12:00:00.000Z") + n * 60_000);

type Removal = LinkResult<RemovalOutcome>;

function merchantMarketplace() {
  const closures = new Map<string, MerchantInterruption>();
  const calls: string[] = [];
  const removals: Removal[] = [];
  const state = { forbidden: false };
  const refuse = { kind: "refused", status: 403, message: "Forbidden" } as const;
  const merchant: NonNullable<MarketplaceMerchantAdapter["merchant"]> = {
    details: async (_ctx, merchantId) => (state.forbidden ? refuse : { kind: "ok", value: { id: merchantId, name: "Loja Teste", address: "Rua A, 10" } }),
    status: async () => ({ kind: "ok", value: { available: true, state: "OK", title: "Loja aberta", reason: null } }),
    interruptions: async () => ({ kind: "ok", value: [...closures.values()] }),
    interrupt: async (_ctx, _merchantId, input: MerchantInterruptionInput) => {
      calls.push(`interrupt:${input.start.toISOString()}-${input.end.toISOString()}`);
      const made = { id: `own-${closures.size + 1}`, description: input.description, start: input.start, end: input.end };
      closures.set(made.id, made);
      return { kind: "ok", value: made };
    },
    removeInterruption: async (_ctx, _merchantId, id) => {
      calls.push(`remove:${id}`);
      const answer = removals.shift() ?? { kind: "ok", value: "removed" };
      if (answer.kind === "ok" && answer.value === "removed") closures.delete(id);
      return answer;
    },
  };
  return {
    merchant,
    closures,
    calls,
    removals,
    forbid: () => {
      state.forbidden = true;
    },
  };
}

function adapter(provider: string, merchant?: MarketplaceMerchantAdapter["merchant"]): MarketplaceAdapter & MarketplaceMerchantAdapter {
  return {
    provider,
    capabilities: {
      apiConfirm: false,
      apiCancel: false,
      cancelAfterAccept: false,
      asyncCancellationOutcome: false,
      perOrderAppLink: false,
      confirmTakesPreparationTime: false,
    },
    normalize: () => null,
    readSignature: () => null,
    verifySignature: () => false,
    cancellationReasons: () => [{ code: "X", label: "X", itemUnavailable: false, needsItems: false }],
    confirm: async () => ({ kind: "accepted" }),
    requestCancellation: async () => ({ kind: "accepted" }),
    appLink: () => "https://partners.example.test/",
    ...(merchant ? { merchant } : {}),
  };
}

/** A fresh harness per case, ACME connected. */
async function setup() {
  const acme = merchantMarketplace();
  const h = createHarness({ adapters: [adapter(ACME, acme.merchant), adapter(PLAIN)] });
  await h.connect(ACME);
  const upsert = (rows: Parameters<Harness["engine"]["upsertStorePauses"]>[0]["rows"], validateOnly?: boolean) =>
    h.engine.upsertStorePauses({ clientId: TENANT, provider: ACME, rows, ...(validateOnly === undefined ? {} : { validateOnly }) });
  return { h, acme, upsert };
}

/** The store's automatic pause holding closure `id`, as its own record would. */
async function automaticHolds(h: Harness, id: string): Promise<void> {
  // eslint-disable-next-line test-flakiness/no-database-operations -- the automatic pause's record IS the subject: its closure is read-only.
  await h.memory.tables.marketplaceStorePause.create({ data: { clientId: TENANT, provider: ACME, externalId: id } });
}

const closure = (id: string, start: Date, end: Date): MerchantInterruption => ({ id, description: "Reforma", start, end });

describe("storePauses: the card's read", () => {
  it("reads the details, the status and the closures by start, marking the automatic one", async () => {
    const { h, acme } = await setup();
    acme.closures.set("late", closure("late", minutes(60), minutes(90)));
    acme.closures.set("auto-1", closure("auto-1", minutes(0), minutes(20)));
    await automaticHolds(h, "auto-1");
    const result = await h.engine.storePauses({ clientId: TENANT, provider: ACME });
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") return;
    expect(result.value.merchant).toEqual({ id: `merchant-${ACME}`, name: "Loja Teste", address: "Rua A, 10" });
    expect(result.value.status.title).toBe("Loja aberta");
    expect(result.value.pauses.map((pause) => [pause.id, pause.automatic])).toEqual([
      ["auto-1", true],
      ["late", false],
    ]);
  });

  it("passes the marketplace's refusal back (403: no Merchant module)", async () => {
    const { h, acme } = await setup();
    // eslint-disable-next-line test-flakiness/no-test-isolation -- `acme` is this case's own marketplace, built above.
    acme.forbid();
    expect(await h.engine.storePauses({ clientId: TENANT, provider: ACME })).toEqual({ kind: "refused", status: 403, message: "Forbidden" });
  });

  it("is NOT_SUPPORTED for a marketplace without the capability, NOT_CONNECTED for one not connected", async () => {
    const { h } = await setup();
    // eslint-disable-next-line test-flakiness/no-test-isolation -- `h` is this case's own harness, built above.
    await h.connect(PLAIN);
    expect(await h.engine.storePauses({ clientId: TENANT, provider: PLAIN })).toEqual({ kind: "unavailable", code: "NOT_SUPPORTED" });
    expect(await h.engine.storePauses({ clientId: "other-tenant", provider: ACME })).toEqual({ kind: "unavailable", code: "NOT_CONNECTED" });
  });

  it("is NOT_CONNECTED once the connection is switched off", async () => {
    const { h } = await setup();
    await h.engine.saveIntegration({ clientId: TENANT, provider: ACME, enabled: false, externalMerchantId: `merchant-${ACME}` });
    expect(await h.engine.storePauses({ clientId: TENANT, provider: ACME })).toEqual({ kind: "unavailable", code: "NOT_CONNECTED" });
  });
});

describe("upsertStorePauses: the card's and the MCP's write", () => {
  it("creates from now when the start is past or absent, and returns the marketplace's closure", async () => {
    const { acme, upsert } = await setup();
    const result = await upsert([{ operation: "create", description: "Reforma", start: minutes(-5), end: minutes(30) }]);
    expect(result).toEqual({
      kind: "saved",
      validateOnly: false,
      rows: [{ operation: "created", pause: { id: "own-1", description: "Reforma", start: minutes(0), end: minutes(30), automatic: false } }],
    });
    expect(acme.calls).toEqual([`interrupt:${minutes(0).toISOString()}-${minutes(30).toISOString()}`]);
  });

  it("checks every row before sending any, and names each problem", async () => {
    const { h, acme, upsert } = await setup();
    await automaticHolds(h, "auto-1");
    const result = await upsert([
      { operation: "create", description: "ok", end: minutes(30) },
      { operation: "create", description: "past", end: minutes(-1) },
      { operation: "create", description: "backwards", start: minutes(40), end: minutes(35) },
      { operation: "remove", id: "auto-1" },
      { operation: "remove", id: "x" },
      { operation: "remove", id: "x" },
    ]);
    expect(result).toEqual({
      kind: "invalid",
      problems: [
        { row: 1, field: "end", code: "END_IN_PAST" },
        { row: 2, field: "end", code: "END_NOT_AFTER_START" },
        { row: 3, field: "id", code: "AUTOMATIC_PAUSE" },
        { row: 5, field: "id", code: "REPEATED_ID" },
      ],
    });
    expect(acme.calls).toEqual([]);
  });

  it("sends nothing with validateOnly", async () => {
    const { acme, upsert } = await setup();
    acme.closures.set("own-9", closure("own-9", minutes(0), minutes(20)));
    const result = await upsert(
      [
        { operation: "create", description: "Reforma", end: minutes(30) },
        { operation: "remove", id: "own-9" },
      ],
      true,
    );
    expect(result).toEqual({ kind: "saved", validateOnly: true, rows: [] });
    expect(acme.calls).toEqual([]);
  });

  it("removes by id", async () => {
    const { acme, upsert } = await setup();
    acme.closures.set("own-9", closure("own-9", minutes(0), minutes(20)));
    expect(await upsert([{ operation: "remove", id: "own-9" }])).toEqual({
      kind: "saved",
      validateOnly: false,
      rows: [{ operation: "removed", id: "own-9" }],
    });
    expect(acme.closures.has("own-9")).toBe(false);
  });

  it("stops at a closure too new to remove, naming the row and what was already done", async () => {
    const { acme, upsert } = await setup();
    acme.closures.set("new", closure("new", minutes(0), minutes(20)));
    acme.removals.push({ kind: "ok", value: "tooRecent" });
    const result = await upsert([
      { operation: "create", description: "Reforma", end: minutes(30) },
      { operation: "remove", id: "new" },
      { operation: "create", description: "never sent", end: minutes(60) },
    ]);
    expect(result.kind).toBe("failed");
    if (result.kind !== "failed") return;
    expect(result.row).toBe(1);
    expect(result.failure).toEqual({ kind: "tooRecent" });
    expect(result.done.map((outcome) => outcome.operation)).toEqual(["created"]);
    expect(acme.calls).toHaveLength(2);
    expect(acme.closures.has("new")).toBe(true);
  });

  it("stops at the marketplace's refusal", async () => {
    const { acme, upsert } = await setup();
    acme.removals.push({ kind: "refused", status: 400, message: "Interrupção inválida" });
    expect(await upsert([{ operation: "remove", id: "own-1" }])).toEqual({
      kind: "failed",
      row: 0,
      failure: { kind: "refused", status: 400, message: "Interrupção inválida" },
      done: [],
    });
  });
});
