import { describe, expect, it } from "vitest";

import { outboundResultOf, type MarketplaceAdapter } from "../core/adapter";
import type { CatalogueJobPayload } from "../core/catalogue-job";
import type { CatalogueItem, CatalogueItemsOptions, PullCatalogue, PushCatalogue } from "../core/catalogue-port";
import type { MarketplaceCataloguePort } from "../core/ports";
import { TENANT, createHarness, scriptedHttp, type Harness } from "./harness";

/**
 * Which catalogue reads ask the host for the product's complements
 * (FUT-7395). Reading them costs the host one statement per relation, so only
 * the publish job, which sends them, asks; a publish's check and a pulled
 * menu read the product and its price alone, as they did before.
 */

const PUSHY = "PUSHY";
const PULLY = "PULLY";

const pushCatalogue: PushCatalogue = {
  mode: "push",
  publishItem: async (ctx, item) => {
    const result = outboundResultOf(await ctx.http({ method: "PUT", url: `https://pushy.test/items/${item.ref}`, headers: {} }));
    return result.kind === "accepted" ? { kind: "published", externalId: `px-${item.productId}` } : result;
  },
  withdrawItem: async (ctx, item) =>
    outboundResultOf(await ctx.http({ method: "PATCH", url: `https://pushy.test/items/${item.ref}/off`, headers: {} })),
};

const pullCatalogue: PullCatalogue = {
  mode: "pull",
  menuDocument: ({ entries }) => ({ items: entries.map((entry) => entry.productId) }),
  notifyMenuChanged: async (ctx) => outboundResultOf(await ctx.http({ method: "POST", url: "https://pully.test/changed", headers: {} })),
};

function fakeAdapter(provider: string, catalogue: MarketplaceAdapter["catalogue"]): MarketplaceAdapter {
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
    cancellationReasons: () => [],
    confirm: async () => ({ kind: "accepted" }),
    requestCancellation: async () => ({ kind: "accepted" }),
    catalogue,
    appLink: () => "https://portal.test/",
  };
}

const BURGER: CatalogueItem = {
  name: "Burger",
  description: "Bun and beef",
  imageUrl: null,
  categoryName: "Burgers",
  priceCents: 2500,
};

/** The host's catalogue, keeping what each read asked for. */
function recordingCatalogue(asked: (CatalogueItemsOptions | undefined)[]): MarketplaceCataloguePort {
  return {
    items: async (_clientId, ids, options) => {
      asked.push(options);
      return new Map(ids.map((id) => [id, BURGER] as const));
    },
    image: async () => null,
  };
}

function mount(asked: (CatalogueItemsOptions | undefined)[]) {
  return createHarness({
    http: scriptedHttp([{ status: 204, body: "" }]),
    adapters: [fakeAdapter(PUSHY, pushCatalogue), fakeAdapter(PULLY, pullCatalogue)],
    catalogue: recordingCatalogue(asked),
  });
}

async function runLatest(h: Harness) {
  const payload = h.enqueued.filter((job) => job.name === "marketplace.catalogue").at(-1)?.payload as unknown as CatalogueJobPayload;
  return h.engine.runCatalogue(payload, { attempt: 1, maxAttempts: 3 });
}

describe("the complements, read only for what is sent", () => {
  it("a publish's check reads the product alone; the job that sends it asks for its complements", async () => {
    const asked: (CatalogueItemsOptions | undefined)[] = [];
    const h = mount(asked);
    await h.connect(PUSHY);

    await h.engine.publish({ clientId: TENANT, provider: PUSHY, productId: "p-1" });
    expect(asked).toEqual([undefined]);

    expect(await runLatest(h)).toEqual({ kind: "done", action: "publish" });
    expect(asked).toEqual([undefined, { optionGroups: true }]);
  });

  it("a pull marketplace's publish job does not ask for complements: it only says the menu changed", async () => {
    const asked: (CatalogueItemsOptions | undefined)[] = [];
    const h = mount(asked);
    await h.connect(PULLY);

    await h.engine.publish({ clientId: TENANT, provider: PULLY, productId: "p-1" });
    expect(await runLatest(h)).toEqual({ kind: "done", action: "publish" });
    expect(asked).toEqual([undefined, { optionGroups: false }]);
    expect(asked.some((options) => options?.optionGroups === true)).toBe(false);
  });

  it("a pulled menu reads its products without their complements", async () => {
    const asked: (CatalogueItemsOptions | undefined)[] = [];
    const h = mount(asked);
    await h.connect(PULLY);
    await h.engine.publish({ clientId: TENANT, provider: PULLY, productId: "p-1" });
    asked.length = 0;

    const options = { menuName: "Menu", currency: "XTS" };
    expect(await h.engine.catalogueDocument({ clientId: TENANT, provider: PULLY, options })).toMatchObject({
      document: { items: ["p-1"] },
    });
    expect(asked).toEqual([undefined]);
  });
});
