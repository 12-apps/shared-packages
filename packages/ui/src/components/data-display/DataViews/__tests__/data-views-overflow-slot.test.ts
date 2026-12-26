import { describe, expect, it } from "vitest";

import { splitToFit } from "../../../utility/Overflow/overflow.base";

/**
 * THE GAP RIDES IN EACH SLOT (FUT-7820).
 *
 * `computeSplit` (`data-views-overflow.core`) hands `splitToFit` each field's
 * width PLUS the gap after it, and a `gap` of 0, where it used to hand the
 * width and the gap apart. `splitToFit` charges `widthOf(item) + gap` per item
 * in both its sums (the all-fit check and the keep loop), so the two forms must
 * answer the same split and the same `used` for every input. This walks a
 * deterministic spread of widths, gaps, rooms and priorities and compares them.
 */

/** A deterministic value in [0, 1) for (round, slot), so a failure names a reproducible case. */
const noise = (round: number, slot: number): number => {
  const x = Math.sin(round * 97.13 + slot * 13.71) * 10000;
  return x - Math.floor(x);
};

describe("splitToFit with the gap folded into each slot", () => {
  it("answers the same split and cost as the gap passed apart", () => {
    for (let round = 0; round < 500; round += 1) {
      const count = 1 + Math.floor(noise(round, 0) * 8);
      const items = Array.from({ length: count }, (_, i) => ({ id: `f${i}`, w: 20 + Math.round(noise(round, 10 + i) * 180) }));
      const gapApart = Math.round(noise(round, 1) * 24 * 100) / 100;
      const available = Math.round(noise(round, 2) * 900);
      const overflowCost = Math.round(noise(round, 3) * 90);
      const priority = [...items].sort((a, b) => noise(round, 30 + Number(a.id.slice(1))) - noise(round, 30 + Number(b.id.slice(1))));

      const apart = splitToFit(items, {
        widthOf: (item) => item.w,
        keyOf: (item) => item.id,
        gap: gapApart,
        available,
        overflowCost,
        priority,
      });
      const folded = splitToFit(items, {
        widthOf: (item) => item.w + gapApart,
        keyOf: (item) => item.id,
        gap: 0,
        available,
        overflowCost,
        priority,
      });

      const label = `round ${round}: ${JSON.stringify({ items, gapApart, available, overflowCost })}`;
      expect(folded.inline.map((i) => i.id), label).toEqual(apart.inline.map((i) => i.id));
      expect(folded.overflow.map((i) => i.id), label).toEqual(apart.overflow.map((i) => i.id));
      expect(folded.used, label).toBeCloseTo(apart.used, 9);
    }
  });
});
