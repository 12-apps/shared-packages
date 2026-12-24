import { describe, expect, it } from "vitest";

import { CatalogueRetryError, type CatalogueJobPayload } from "../core/catalogue-job";
import type { CatalogueItem } from "../core/catalogue-port";
import { fakeIfoodMenu, pathOf } from "./fake-ifood-menu";
import { TENANT, createHarness, type Harness } from "./harness";

/** A withdraw on iFood through the engine, its job and its sweep (FUT-8497): the row reads WITHDRAWN only once iFood shows the item off. */

const FIRST = { attempt: 1, maxAttempts: 3 };
const SECOND = { attempt: 2, maxAttempts: 3 };
const LAST = { attempt: 3, maxAttempts: 3 };
const TARGET = { clientId: TENANT, provider: "IFOOD", productId: "p-1" };

const BURGER: CatalogueItem = { name: "Burger", description: null, imageUrl: null, categoryName: "Name of cat-1", priceCents: 2500 };

const lastJob = (h: Harness): CatalogueJobPayload => h.enqueued.filter((job) => job.name === "marketplace.catalogue").at(-1)!.payload as unknown as CatalogueJobPayload;

const tick = (h: Harness, ms = 1000): void => {
  h.clock.at = new Date(h.clock.at.getTime() + ms);
};

const stateOf = async (h: Harness) => (await h.engine.catalogueState({ clientId: TENANT, productIds: ["p-1"], providers: ["IFOOD"] }))[0];

/** A store with one product on sale on iFood, and what it did to iFood since. */
async function onSale() {
  const ifood = fakeIfoodMenu();
  const onHost = new Map([["p-1", BURGER]]);
  const h = createHarness({
    http: { http: ifood.http, requests: ifood.requests },
    catalogue: { items: async (_clientId, ids) => new Map([...onHost].filter(([id]) => ids.includes(id))), image: async () => null },
  });
  await h.connect("IFOOD");
  await h.engine.publish(TARGET);
  await h.engine.runCatalogue(lastJob(h), LAST);
  tick(h);
  const id = (await stateOf(h))?.externalId ?? "";
  ifood.requests.length = 0;
  return { h, fake: ifood, products: onHost, id };
}

describe("a withdraw is read back", () => {
  it("ends WITHDRAWN on the first run, reading only the category the item was last sent into", async () => {
    const { h, fake } = await onSale();
    await h.engine.withdraw(TARGET);

    expect(await h.engine.runCatalogue(lastJob(h), FIRST)).toEqual({ kind: "done", action: "withdraw" });

    expect((await stateOf(h))?.status).toBe("WITHDRAWN");
    expect(fake.calls()).toEqual(["PATCH items/status", "GET categories/cat-1/items"]);
  });

  it("waits in the queue while the read is behind: WITHDRAWING, then WITHDRAWN on the next attempt", async () => {
    const { h, fake } = await onSale();
    await h.engine.withdraw(TARGET);
    fake.lagReads = 1;

    await expect(h.engine.runCatalogue(lastJob(h), FIRST)).rejects.toBeInstanceOf(CatalogueRetryError);
    expect((await stateOf(h))?.status).toBe("WITHDRAWING");
    expect(await h.engine.runCatalogue(lastJob(h), SECOND)).toMatchObject({ kind: "done" });
    expect((await stateOf(h))?.status).toBe("WITHDRAWN");
  });

  it("ends FAILED, not confirmed in time, when the item is on sale to the end; trying again withdraws it", async () => {
    const { h, fake, id } = await onSale();
    // iFood lost the id the engine knows, and answers 200 to its PATCH.
    fake.menu["cat-1"] = [{ id: "other", status: "AVAILABLE", externalCode: "p-1" }];
    await h.engine.withdraw(TARGET);

    expect(await h.engine.runCatalogue(lastJob(h), LAST)).toEqual({ kind: "failed", action: "withdraw", reason: "TIMEOUT" });
    expect(await stateOf(h)).toMatchObject({ status: "FAILED", failedAction: "WITHDRAW", failureCode: "TIMEOUT", failureReason: null });

    fake.menu["cat-1"] = [{ id, status: "AVAILABLE", externalCode: "p-1" }];
    tick(h);
    expect(await h.engine.withdraw(TARGET)).toMatchObject({ kind: "queued", publication: { status: "WITHDRAWING" } });
    await h.engine.runCatalogue(lastJob(h), FIRST);
    expect(await stateOf(h)).toMatchObject({ status: "WITHDRAWN", failureCode: null });
  });

  it("keeps UNAVAILABLE for a PATCH iFood never answered: only a missing confirmation is a TIMEOUT", async () => {
    const { h, fake } = await onSale();
    fake.before = (request) => (request.method === "PATCH" ? { status: 503, body: "busy" } : undefined);
    await h.engine.withdraw(TARGET);

    expect(await h.engine.runCatalogue(lastJob(h), LAST)).toMatchObject({ kind: "failed", reason: "UNAVAILABLE" });
  });

  it("withdraws a product the host no longer has (deleted), without asking for it", async () => {
    const { h, products } = await onSale();
    products.clear();
    await h.engine.withdraw(TARGET);

    await h.engine.runCatalogue(lastJob(h), FIRST);

    expect((await stateOf(h))?.status).toBe("WITHDRAWN");
  });

  it("the sweep finishes a withdraw whose confirmation never ran", async () => {
    const { h, fake, id } = await onSale();
    await h.engine.withdraw(TARGET);
    // The process died after the PATCH landed: the row still says WITHDRAWING.
    fake.item(id)!.status = "UNAVAILABLE";
    const died = h.enqueued.length;

    tick(h, 11 * 60_000);
    expect((await h.engine.sweepOutbound()).catalogueRequeued).toBe(1);
    expect(h.enqueued).toHaveLength(died + 1);
    await h.engine.runCatalogue(lastJob(h), FIRST);

    expect((await stateOf(h))?.status).toBe("WITHDRAWN");
  });
});

describe("the store's newest wish wins over the confirmation", () => {
  it.each([
    ["before the last attempt", FIRST],
    ["on the last attempt", LAST],
  ])("a product put back on sale, and sent, before the pause landed is published again (%s)", async (_when, attempt) => {
    const { h, fake, id } = await onSale();
    await h.engine.withdraw(TARGET);
    const withdrawJob = lastJob(h);
    const before = { jobs: 0, events: 0 };
    fake.before = async (request) => {
      if (request.method !== "PATCH") return undefined;
      fake.before = undefined;
      // The PATCH is on its way: the store switches it back on, and that publish goes out whole first.
      tick(h);
      await h.engine.publish(TARGET);
      await h.engine.runCatalogue(lastJob(h), FIRST);
      fake.lagReads = 1;
      Object.assign(before, { jobs: h.enqueued.length, events: h.published.length });
      return undefined;
    };

    expect(await h.engine.runCatalogue(withdrawJob, attempt)).toMatchObject({ kind: "skipped" });
    expect(h.enqueued).toHaveLength(before.jobs + 1);
    expect(h.published).toHaveLength(before.events + 1);

    expect((await stateOf(h))?.status).toBe("PUBLISHING");
    await h.engine.runCatalogue(lastJob(h), FIRST);
    expect((await stateOf(h))?.status).toBe("PUBLISHED");
    expect(fake.item(id)?.status).toBe("AVAILABLE");
  });

  it("a pause iFood refused leaves the publish alone: nothing landed, nothing is owed again", async () => {
    const { h, fake } = await onSale();
    await h.engine.withdraw(TARGET);
    const withdrawJob = lastJob(h);
    fake.before = async (request) => {
      if (request.method !== "PATCH") return undefined;
      fake.before = undefined;
      tick(h);
      await h.engine.publish(TARGET);
      await h.engine.runCatalogue(lastJob(h), FIRST);
      return { status: 400, body: "bad id" };
    };

    await h.engine.runCatalogue(withdrawJob, LAST);

    expect((await stateOf(h))?.status).toBe("PUBLISHED");
  });

  it("a product put back on sale between two attempts is not paused again", async () => {
    const { h, fake, id } = await onSale();
    await h.engine.withdraw(TARGET);
    const withdrawJob = lastJob(h);
    fake.lagReads = 1;
    await expect(h.engine.runCatalogue(withdrawJob, FIRST)).rejects.toBeInstanceOf(CatalogueRetryError);
    tick(h);
    await h.engine.publish(TARGET);
    await h.engine.runCatalogue(lastJob(h), FIRST);

    expect(await h.engine.runCatalogue(withdrawJob, SECOND)).toMatchObject({ kind: "skipped" });

    expect(fake.item(id)?.status).toBe("AVAILABLE");
    expect((await stateOf(h))?.status).toBe("PUBLISHED");
  });

  it("a publish in flight that lands after a confirmed withdraw is withdrawn again", async () => {
    const { h, fake, id } = await onSale();
    await h.engine.withdraw(TARGET);
    await h.engine.runCatalogue(lastJob(h), FIRST);
    tick(h);
    await h.engine.publish(TARGET);
    fake.before = async (request) => {
      if (request.method !== "PUT" || pathOf(request) !== "items") return undefined;
      fake.before = undefined;
      tick(h);
      await h.engine.withdraw(TARGET);
      await h.engine.runCatalogue(lastJob(h), FIRST);
      return undefined;
    };
    await h.engine.runCatalogue(lastJob(h), FIRST);
    expect(fake.item(id)?.status).toBe("AVAILABLE");

    await h.engine.runCatalogue(lastJob(h), FIRST);

    expect((await stateOf(h))?.status).toBe("WITHDRAWN");
    expect(fake.item(id)?.status).toBe("UNAVAILABLE");
  });
});
