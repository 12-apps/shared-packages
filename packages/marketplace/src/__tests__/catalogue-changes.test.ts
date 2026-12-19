import { describe, expect, it } from "vitest";

import { catalogueChanges, needsWholeItem, sentItemOf } from "../core/catalogue-changes";
import type { CatalogueItem, CatalogueOption, CatalogueSentOptions } from "../core/catalogue-port";

/**
 * What changed in an item since its last publish (FUT-7396): the homologation
 * case, "Produto Teste" in "Teste Homologação" with one group of two
 * complements, against what the last publish kept.
 */

const ITEM: CatalogueItem = {
  name: "Produto Teste",
  description: null,
  imageUrl: "https://img.test/produto-v1.png",
  categoryName: "Teste Homologação",
  priceCents: 2500,
  optionGroups: [
    {
      ref: "extras",
      name: "Adicionais",
      min: 0,
      max: 2,
      options: [
        { ref: "c1", name: "Complemento A", priceCents: 250, available: true, imageUrl: null },
        { ref: "c2", name: "Complemento B", priceCents: 400, available: true, imageUrl: "https://img.test/b-v1.png" },
      ],
    },
  ],
};

const SENT_OPTIONS: CatalogueSentOptions = {
  c1: { imageRef: null, imageSourceUrl: null, priceCents: 250, available: true },
  c2: { imageRef: "m/b", imageSourceUrl: "https://img.test/b-v1.png", priceCents: 400, available: true },
};

const SENT = { priceCents: 2500, item: sentItemOf(ITEM), options: SENT_OPTIONS };

const withSecond = (change: Partial<CatalogueOption>): CatalogueItem => ({
  ...ITEM,
  optionGroups: ITEM.optionGroups?.map((group) => ({
    ...group,
    options: group.options.map((option) => (option.ref === "c2" ? { ...option, ...change } : option)),
  })),
});

describe("catalogueChanges", () => {
  it("finds nothing when the item is as it was sent", () => {
    expect(catalogueChanges(SENT, ITEM)).toEqual([]);
  });

  it("finds a price change, which a partial update carries", () => {
    const changes = catalogueChanges(SENT, { ...ITEM, priceCents: 2700 });
    expect(changes).toEqual([{ kind: "price", from: 2500, to: 2700 }]);
    expect(needsWholeItem(changes)).toBe(false);
  });

  it("finds a name and a photo change, which need the whole item", () => {
    const changes = catalogueChanges(SENT, { ...ITEM, name: "Produto Teste 2", imageUrl: "https://img.test/produto-v2.png" });
    expect(changes).toEqual([
      { kind: "name", from: "Produto Teste", to: "Produto Teste 2" },
      { kind: "photo", from: "https://img.test/produto-v1.png", to: "https://img.test/produto-v2.png" },
    ]);
    expect(needsWholeItem(changes)).toBe(true);
  });

  it("finds the second complement's name, photo, price and pause", () => {
    const changes = catalogueChanges(
      SENT,
      withSecond({ name: "Complemento B2", imageUrl: "https://img.test/b-v2.png", priceCents: 450, available: false }),
    );
    expect(changes).toEqual([
      { kind: "optionName", optionRef: "c2", from: "Complemento B", to: "Complemento B2" },
      { kind: "optionPhoto", optionRef: "c2", optionName: "Complemento B2", from: "https://img.test/b-v1.png", to: "https://img.test/b-v2.png" },
      { kind: "optionPrice", optionRef: "c2", optionName: "Complemento B2", from: 400, to: 450 },
      { kind: "optionAvailable", optionRef: "c2", optionName: "Complemento B2", from: true, to: false },
    ]);
    expect(needsWholeItem(changes)).toBe(true);
  });

  it("a complement's price and pause alone go out as partial updates", () => {
    const changes = catalogueChanges(SENT, withSecond({ priceCents: 450, available: false }));
    expect(changes.map((change) => change.kind)).toEqual(["optionPrice", "optionAvailable"]);
    expect(needsWholeItem(changes)).toBe(false);
  });

  it("finds an option added or removed and a group that changed its limits", () => {
    const first = ITEM.optionGroups?.[0];
    const kept = first?.options[0];
    if (!first || !kept) throw new Error("no group");
    const added = { ref: "c3", name: "Complemento C", priceCents: 0, available: true, imageUrl: null };
    const changes = catalogueChanges(SENT, { ...ITEM, optionGroups: [{ ...first, max: 1, options: [kept, added] }] });
    expect(changes).toEqual([
      { kind: "groups" },
      { kind: "optionAdded", optionRef: "c3", optionName: "Complemento C" },
      { kind: "optionRemoved", optionRef: "c2", optionName: "Complemento B" },
    ]);
  });

  it("compares only the price and option states for a publication from before the item was kept", () => {
    const changes = catalogueChanges({ priceCents: 2500, item: null, options: SENT_OPTIONS }, { ...withSecond({ priceCents: 450 }), name: "Outro" });
    expect(changes).toEqual([{ kind: "optionPrice", optionRef: "c2", optionName: "Complemento B", from: 400, to: 450 }]);
  });

  it("leaves options alone when the item is read without its groups", () => {
    const bare: CatalogueItem = { name: ITEM.name, description: null, imageUrl: ITEM.imageUrl, categoryName: ITEM.categoryName, priceCents: 2600 };
    expect(catalogueChanges(SENT, bare)).toEqual([{ kind: "price", from: 2500, to: 2600 }]);
  });
});
