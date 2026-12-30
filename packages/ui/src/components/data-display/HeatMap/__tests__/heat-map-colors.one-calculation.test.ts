import { createTheme } from "@mui/material/styles/index.js";
import { describe, expect, it } from "vitest";

import { ANY_SEED } from "../../../../tokens/__tests__/any-seed";
import { blend, decomposeColor, getContrastRatio } from "../../../../tokens/color";
import { readableInk, tintOver } from "../heat-map-colors";

/**
 * A CELL'S GROUND AND ITS INK ARE THE ONES THEY WERE (FUT-8227).
 *
 * The heat map used to lay a translucent colour on its ground and to look for the ink that holds by itself; now the
 * tokens do. The former calculation is kept here only, and every colour of the list gets the same answer from both.
 */
const formerOpacity = (color: string): number => {
  const { type, values } = decomposeColor(color);
  return type.endsWith("a") ? (values[3] ?? 1) : 1;
};
const formerFlat = (color: string, ground: string): string => blend(ground, color, formerOpacity(color));

const formerInk = (inks: readonly string[], background: string, minimum: number): string | undefined => {
  const scored = inks.map((ink) => ({ ink, ratio: getContrastRatio(formerFlat(ink, background), background) }));
  const held = scored.find((entry) => entry.ratio >= minimum);
  return (held ?? scored.reduce((best, entry) => (entry.ratio > best.ratio ? entry : best))).ink;
};

const THEMES = (["light", "dark"] as const).flatMap((mode) => [
  createTheme({ palette: { mode } }),
  createTheme({ palette: { mode, background: { paper: "rgba(120, 140, 160, 0.4)" } } }),
]);

/** Two inks a caller may offer over `ground`: one opaque, one see-through. */
const offered = (index: number): string[] => {
  const at = (shift: number): string => ANY_SEED[(index * 7 + shift) % ANY_SEED.length] ?? "#fff";
  return [at(3), `${at(11)}99`];
};

describe("the heat map asks the tokens and answers as before", () => {
  it.each(THEMES.map((theme, index) => [index, theme] as const))("any wash over the card ground, theme %i", (_, theme) => {
    const { paper, default: page } = theme.palette.background;
    const moved = ANY_SEED.flatMap((seed) => [seed, `${seed}80`]).filter(
      (color) => tintOver(theme, color, 0.3) !== blend(formerFlat(paper, page), color, 0.3 * formerOpacity(color)),
    );
    expect(moved).toEqual([]);
  });

  it.each([4.5, 7, 21])("the ink over any ground, held at %d:1", (minimum) => {
    const moved = THEMES.flatMap((theme) =>
      ANY_SEED.filter((ground, index) => {
        const inks = [...offered(index), theme.palette.getContrastText(ground)];
        return readableInk(theme, ground, offered(index), minimum) !== formerInk(inks, ground, minimum);
      }),
    );
    expect(moved).toEqual([]);
  });

  it.each([4.5, 7])("a ground written with spaces instead of commas, held at %d:1", (minimum) => {
    const moved = THEMES.flatMap((theme) =>
      ANY_SEED.map((seed) => `rgb(${decomposeColor(seed).values.slice(0, 3).join(" ")})`).filter((ground, index) => {
        const inks = [...offered(index), theme.palette.getContrastText(ground)];
        return readableInk(theme, ground, offered(index), minimum) !== formerInk(inks, ground, minimum);
      }),
    );
    expect(moved).toEqual([]);
  });
});
