/**
 * A clickable chip's keyboard focus is a two-tone ring, the ink outline on a
 * page-surface halo (FUT-9291). MUI marked it with a ground change alone, 1.32:1
 * light and 1.44:1 dark against the resting outlined neutral chip.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { afterEach, describe, expect, it } from "vitest";

import { Chip } from "../Chip";
import type { ChipProps } from "../Chip.types";

afterEach(cleanup);

type Rgb = [number, number, number];

/** An `rgb()`/`rgba()`/hex colour as channels and alpha. */
function parse(colour: string): [number, number, number, number] {
  if (colour.startsWith("#")) {
    const hex = colour.length === 4 ? [...colour.slice(1)].map((c) => c + c).join("") : colour.slice(1);
    const n = parseInt(hex, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const [r, g, b, a] = (colour.match(/[\d.]+/gu) ?? []).map(Number);
  return [r ?? 0, g ?? 0, b ?? 0, a ?? 1];
}

/** The colour token of a `0 0 0 <spread> <colour>` shadow. */
function haloColour(shadow: string): string {
  const colour = /(rgba?\([^)]*\)|#[\da-f]{3,8})\s*$/iu.exec(shadow.trim())?.[1];
  if (colour === undefined) throw new Error(`no colour in box-shadow "${shadow}"`);
  return colour;
}

function over([r, g, b, a]: [number, number, number, number], [br, bg, bb]: Rgb): Rgb {
  return [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a)];
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

function focused(mode: "light" | "dark", props: Partial<ChipProps> = {}): { style: CSSStyleDeclaration; paper: string } {
  const theme = createTheme({ palette: { mode } });
  render(
    <ThemeProvider theme={theme}>
      <Chip label="Conhecer o plano" size="sm" variant="outlined" color="neutral" onClick={() => undefined} dataTestId="chip" {...props} />
    </ThemeProvider>,
  );
  const chip = screen.getByTestId("chip");
  chip.classList.add("Mui-focusVisible");
  return { style: getComputedStyle(chip), paper: theme.palette.background.paper };
}

describe("Chip keyboard focus ring", () => {
  it.each(["light", "dark"] as const)("rings a clickable outlined neutral chip in %s mode at 3:1 or more", (mode) => {
    const { style, paper } = focused(mode);
    expect(style.outlineStyle).toBe("solid");
    expect(style.outlineWidth).toBe("0.125rem");
    expect(style.outlineOffset).toBe("0.125rem");
    expect(style.boxShadow).toContain("0.375rem");
    // The halo is the page surface, read from the shadow the chip paints, and the ink is measured against it.
    const shadowColour = haloColour(style.boxShadow);
    expect(parse(shadowColour)).toEqual(parse(paper));
    const halo = over(parse(shadowColour), [0, 0, 0]);
    expect(ratio(over(parse(style.outlineColor), halo), halo)).toBeGreaterThanOrEqual(3);
  });

  it("onDelete-only chip draws the 2px ring when focus-visible", () => {
    const { style } = focused("light", { onClick: undefined, deletable: true, onDelete: () => undefined });
    expect(style.outlineStyle).toBe("solid");
    expect(style.outlineWidth).toBe("0.125rem");
    cleanup();
    expect(focused("light", { onClick: undefined, deletable: true, onDelete: () => undefined, disabled: true }).style.outlineStyle).not.toBe("solid");
  });

  it("never animates the ring: outline, its offset and the halo are out of the transition", () => {
    const { style } = focused("light");
    const animated = style.transitionProperty || style.transition;
    expect(animated).not.toMatch(/\ball\b/u);
    expect(animated).not.toMatch(/outline|box-shadow/u);
    expect(animated).toMatch(/background-color/u);
  });

  it.each([
    ["filled", "primary"],
    ["outlined", "primary"],
    ["soft", "neutral"],
  ] as const)("rings a clickable %s %s chip too", (variant, color) => {
    expect(focused("light", { variant, color }).style.outlineStyle).toBe("solid");
  });

  it("leaves a chip that does not act without the ring", () => {
    expect(focused("light", { onClick: undefined }).style.outlineStyle).not.toBe("solid");
    cleanup();
    expect(focused("light", { disabled: true }).style.outlineStyle).not.toBe("solid");
  });

  it("keeps an accented soft chip's ring in its own ink", () => {
    const { style } = focused("dark", { variant: "soft", color: "success" });
    expect(style.outlineStyle).toBe("solid");
    expect(style.outlineColor).toBe(style.color);
  });
});
