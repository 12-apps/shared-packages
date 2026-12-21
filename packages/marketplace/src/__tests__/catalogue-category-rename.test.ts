import { EventEmitter, once } from "node:events";

import { describe, expect, it, vi } from "vitest";

import { resolveCategory } from "../core/catalogue-category";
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
  const ctx = { ports: { db: async () => db, clock: { now: () => new Date("2026-12-21T12:00:00.000Z") } } } as unknown as EngineContext;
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

  it("a rename while a publish holds the claim keeps the old name's id off the renamed row", async () => {
    const { ctx, table, signals } = engine({ gated: false });
    const yHolds = once(signals, "y-holds");
    const y = resolveCategory(
      ctx,
      CONNECTION,
      "Y",
      async () => {
        signals.emit("y-holds");
        await once(signals, "y-may-store");
        return { id: "cat-y" };
      },
      undefined,
      "hc-1",
    );
    await yHolds;
    const zHolds = once(signals, "z-holds");
    const z = resolveCategory(
      ctx,
      CONNECTION,
      "Z",
      async () => {
        signals.emit("z-holds");
        await once(signals, "z-may-store");
        return { id: "cat-z" };
      },
      undefined,
      "hc-1",
    );
    await zHolds;
    signals.emit("y-may-store");
    await y;
    signals.emit("z-may-store");

    expect(await z).toEqual({ id: "cat-z" });
    expect(table.rows).toHaveLength(1);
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
