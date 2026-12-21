import { EventEmitter, once } from "node:events";

import { describe, expect, it, vi } from "vitest";

import { forgetCategory, resolveCategory } from "../core/catalogue-category";
import type { EngineContext } from "../core/ports";
import { createMemoryDb } from "./memory-db";

/**
 * A category the host renamed (FUT-7680): every item in it is published again
 * at once, so two publishes meet the rename together. Only one may create the
 * category under its new name; the other is told to retry and then reuses it.
 */

/* eslint-disable test-flakiness/no-database-operations, test-flakiness/no-test-isolation --
   The "database" is the in-memory stand-in (./memory-db), built anew by
   `engine()` inside each case, and the event emitter that orders the two
   publishes is that case's own: nothing is shared between cases. */

const CONNECTION = { clientId: "t-1", provider: "IFOOD" } as const;

const NOW = new Date("2026-12-21T12:00:00.000Z");

/** A publish that claims `name` and holds the claim until "may-store". */
function held(ctx: EngineContext, signals: EventEmitter, name: string, id: string) {
  const claimed = once(signals, "claimed");
  const answer = resolveCategory(
    ctx,
    CONNECTION,
    name,
    async () => {
      signals.emit("claimed");
      await once(signals, "may-store");
      return { id };
    },
    undefined,
    "hc-1",
  );
  return { claimed, answer };
}

function engine({ gated = true }: { gated?: boolean } = {}) {
  const memory = createMemoryDb();
  const table = memory.tables.marketplaceCatalogueCategory;
  table.rows.push({ id: "row-1", clientId: "t-1", provider: "IFOOD", hostCategoryId: "hc-1", name: "Burgers", externalId: "cat-1", claimedAt: null });
  const signals = new EventEmitter();
  // The first read (publish B's) answers the old name, then waits until A has reset and claimed the row.
  const plain = vi.fn((args: unknown) => table.findFirst(args));
  const findFirst = !gated
    ? plain
    : plain.mockImplementationOnce(async (args: unknown) => {
      const row = await table.findFirst(args);
      await once(signals, "a-claimed");
      return row;
    });
  const db = {
    ...memory.db,
    marketplaceCatalogueCategory: { findFirst, create: (args: unknown) => table.create(args), updateMany: (args: unknown) => table.updateMany(args) },
  };
  const ctx = { ports: { db: async () => db, clock: { now: () => NOW } } } as unknown as EngineContext;
  return { ctx, table, signals };
}

describe("a renamed host category met by two publishes at once (FUT-7680)", () => {
  it("is created once: the publish that read the old name after the other reset it retries", async () => {
    const { ctx, table, signals } = engine();
    const create = vi.fn(async () => ({ id: "cat-new" }));

    const b = resolveCategory(ctx, CONNECTION, "Lanches", create, undefined, "hc-1");
    const a = resolveCategory(
      ctx,
      CONNECTION,
      "Lanches",
      async () => {
        signals.emit("a-claimed");
        await once(signals, "b-answered");
        return create();
      },
      undefined,
      "hc-1",
    );
    const bAnswer = await b;
    signals.emit("b-answered");
    const aAnswer = await a;

    expect(aAnswer).toEqual({ id: "cat-new" });
    expect(bAnswer).toMatchObject({ kind: "retry" });
    expect(create).toHaveBeenCalledTimes(1);
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0]).toMatchObject({ name: "Lanches", externalId: "cat-new", claimedAt: null });
  });

  it("a publish holding a name the category no longer has retries, and never stores its id on the renamed row", async () => {
    const { ctx, table, signals } = engine();
    // Y read the row under its old name X, then the host renamed it to Z and a Z publish resolved it.
    const y = resolveCategory(ctx, CONNECTION, "Y", async () => ({ id: "cat-y" }), undefined, "hc-1");
    const z = await resolveCategory(ctx, CONNECTION, "Z", async () => ({ id: "cat-z" }), undefined, "hc-1");
    signals.emit("a-claimed");

    expect(z).toEqual({ id: "cat-z" });
    expect(await y).toMatchObject({ kind: "retry" });
    expect(table.rows[0]).toMatchObject({ name: "Z", externalId: "cat-z" });
  });

  it("a rename while a publish holds the claim waits for it, then finds the new name's id (FUT-7700)", async () => {
    const { ctx, table, signals } = engine({ gated: false });
    const holding = held(ctx, signals, "Y", "cat-y");
    await holding.claimed;
    const createZ = vi.fn(async () => ({ id: "cat-z" }));
    const state = { waited: false };
    const early = await resolveCategory(ctx, CONNECTION, "Z", createZ, state, "hc-1");

    expect(early).toMatchObject({ kind: "retry" });
    expect(state.waited).toBe(true);
    expect(createZ).not.toHaveBeenCalled();

    signals.emit("may-store");
    expect(await holding.answer).toEqual({ id: "cat-y" });
    expect(table.rows[0]).toMatchObject({ name: "Y", externalId: "cat-y", claimedAt: null });

    expect(await resolveCategory(ctx, CONNECTION, "Z", createZ, undefined, "hc-1")).toEqual({ id: "cat-z" });
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0]).toMatchObject({ name: "Z", externalId: "cat-z", claimedAt: null });
  });

  it("a publish still holding the old name never wipes the claim on the new one (FUT-7700)", async () => {
    const { ctx, table, signals } = engine({ gated: false });
    const holding = held(ctx, signals, "Lanches", "cat-new");
    await holding.claimed;
    const findOld = vi.fn(async () => ({ id: "cat-1" }));
    const state = { waited: false };
    const late = await resolveCategory(ctx, CONNECTION, "Burgers", findOld, state, "hc-1");

    expect(late).toMatchObject({ kind: "retry" });
    expect(state.waited).toBe(true);
    expect(findOld).not.toHaveBeenCalled();
    expect(table.rows[0]).toMatchObject({ name: "Lanches", externalId: null, claimedAt: NOW });

    signals.emit("may-store");
    expect(await holding.answer).toEqual({ id: "cat-new" });
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0]).toMatchObject({ name: "Lanches", externalId: "cat-new", claimedAt: null });
  });

  it("a rename takes over the claim of a publish that died", async () => {
    const { ctx, table } = engine({ gated: false });
    Object.assign(table.rows[0] ?? {}, { name: "Y", externalId: null, claimedAt: new Date(NOW.getTime() - 4 * 60_000) });

    expect(await resolveCategory(ctx, CONNECTION, "Z", async () => ({ id: "cat-z" }), undefined, "hc-1")).toEqual({ id: "cat-z" });
    expect(table.rows[0]).toMatchObject({ name: "Z", externalId: "cat-z", claimedAt: null });
  });

  it("finds the new name's id stored by the publish that renamed it", async () => {
    const { ctx, table } = engine({ gated: false });
    const first = await resolveCategory(ctx, CONNECTION, "Lanches", async () => ({ id: "cat-new" }), undefined, "hc-1");
    const second = await resolveCategory(ctx, CONNECTION, "Lanches", async () => ({ id: "cat-other" }), undefined, "hc-1");

    expect(first).toEqual({ id: "cat-new" });
    expect(second).toEqual({ id: "cat-new" });
    expect(table.rows).toHaveLength(1);
  });
});

describe("forgetting a category the marketplace no longer has (FUT-7698)", () => {
  it("drops the stale id, so the next publish resolves the category again", async () => {
    const { ctx, table } = engine({ gated: false });
    await forgetCategory(ctx, CONNECTION, "Burgers", "hc-1", "cat-1");

    expect(table.rows[0]).toMatchObject({ externalId: null, claimedAt: null });
    expect(await resolveCategory(ctx, CONNECTION, "Burgers", async () => ({ id: "cat-2" }), undefined, "hc-1")).toEqual({ id: "cat-2" });
  });

  it("leaves a live claim alone: the category is created once", async () => {
    const { ctx, table, signals } = engine({ gated: false });
    await forgetCategory(ctx, CONNECTION, "Burgers", "hc-1", "cat-1");
    const holding = held(ctx, signals, "Burgers", "cat-2");
    await holding.claimed;
    // Another item of the same gone category was refused too, and forgets it late.
    await forgetCategory(ctx, CONNECTION, "Burgers", "hc-1", "cat-1");
    const createAgain = vi.fn(async () => ({ id: "cat-3" }));

    expect(table.rows[0]).toMatchObject({ externalId: null, claimedAt: NOW });
    expect(await resolveCategory(ctx, CONNECTION, "Burgers", createAgain, undefined, "hc-1")).toMatchObject({ kind: "retry" });
    expect(createAgain).not.toHaveBeenCalled();
    signals.emit("may-store");
    expect(await holding.answer).toEqual({ id: "cat-2" });
  });

  it("without the stale id, forgets the stored id but never a live claim", async () => {
    const { ctx, table } = engine({ gated: false });
    await forgetCategory(ctx, CONNECTION, "Burgers", "hc-1");
    expect(table.rows[0]).toMatchObject({ externalId: null, claimedAt: null });

    Object.assign(table.rows[0] ?? {}, { claimedAt: NOW });
    await forgetCategory(ctx, CONNECTION, "Burgers", "hc-1");
    expect(table.rows[0]).toMatchObject({ externalId: null, claimedAt: NOW });
  });

  it("leaves an id stored since alone, for a category keyed by name too", async () => {
    const { ctx, table } = engine({ gated: false });
    table.rows.push({ id: "row-2", clientId: "t-1", provider: "IFOOD", hostCategoryId: null, name: "Outros", externalId: "cat-8", claimedAt: null });
    await forgetCategory(ctx, CONNECTION, "Burgers", "hc-1", "cat-0");
    await forgetCategory(ctx, CONNECTION, " Outros ", null, "cat-7");
    expect(table.rows.map((row) => row.externalId)).toEqual(["cat-1", "cat-8"]);

    await forgetCategory(ctx, CONNECTION, " Outros ", null, "cat-8");
    expect(table.rows.map((row) => row.externalId)).toEqual(["cat-1", null]);
  });
});
