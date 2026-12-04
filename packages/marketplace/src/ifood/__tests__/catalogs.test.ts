import { describe, expect, it } from "vitest";

import { defaultCatalogIdIn } from "../catalogs";

/**
 * Which catalog the iFood catalogue read and publish work in (FUT-6257): the
 * first DEFAULT catalog iFood answers AVAILABLE, else the first DEFAULT one.
 * Both the read and the publish ask `defaultCatalogIdIn`, so this covers both.
 */

const answer = (catalogs: unknown[]): string => JSON.stringify(catalogs);

describe("defaultCatalogIdIn", () => {
  it.each([
    [
      "the AVAILABLE one when the first DEFAULT catalog is UNAVAILABLE",
      [
        { catalogId: "cg-paused", context: ["DEFAULT"], status: "UNAVAILABLE" },
        { catalogId: "cg-live", context: ["DEFAULT"], status: "AVAILABLE" },
      ],
      "cg-live",
    ],
    [
      "the first DEFAULT one when none is AVAILABLE",
      [
        { catalogId: "cg-first", context: ["DEFAULT"], status: "UNAVAILABLE" },
        { catalogId: "cg-second", context: ["DEFAULT"] },
      ],
      "cg-first",
    ],
  ])("picks %s", (_what, catalogs, expected) => {
    expect(defaultCatalogIdIn(answer(catalogs))).toBe(expected);
  });
});
