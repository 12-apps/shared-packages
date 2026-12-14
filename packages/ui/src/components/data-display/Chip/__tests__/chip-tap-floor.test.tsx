/**
 * `tapFloor`: an acting chip reaches the 40px tap-target floor below `sm` on
 * the web (drawn taller there), and through its press area on native.
 * jsdom applies no media query, so the web half reads the rule the chip emits.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { afterEach, describe, expect, it } from "vitest";

import { Chip } from "../Chip";
import { chipTapSlop } from "../Chip.look.native";
import { CHIP_SIZES, CHIP_TAP_FLOOR_PX } from "../Chip.metrics";

const theme = createTheme();

afterEach(cleanup);

/** The emitted CSS of the rules that carry `className`'s classes, media blocks included. */
function rulesFor(element: HTMLElement): string {
  const classes = [...element.classList].filter((name) => name.startsWith("css-"));
  const css = [...document.querySelectorAll("style")].map((tag) => tag.textContent ?? "").join("\n");
  return css
    .split("}")
    .filter((rule) => classes.some((name) => rule.includes(name)))
    .join("}\n");
}

const FLOOR = /@media \(max-width:599\.95px\)\{\.css-[\w-]+\{min-height:2\.5rem;?/;

describe("Chip tapFloor", () => {
  it("floors an acting chip at 40px below sm on the web", () => {
    render(
      <ThemeProvider theme={theme}>
        <Chip label="Comparar planos" size="sm" tapFloor onClick={() => undefined} dataTestId="plan" />
      </ThemeProvider>,
    );
    expect(rulesFor(screen.getByTestId("plan"))).toMatch(FLOOR);
  });

  it("leaves a chip that does not act, or is not asked, at its own height", () => {
    render(
      <ThemeProvider theme={theme}>
        <Chip label="Rótulo" size="sm" tapFloor dataTestId="still" />
        <Chip label="Ação" size="sm" onClick={() => undefined} dataTestId="plain" />
      </ThemeProvider>,
    );
    expect(rulesFor(screen.getByTestId("still"))).not.toMatch(FLOOR);
    expect(rulesFor(screen.getByTestId("plain"))).not.toMatch(FLOOR);
  });

  it("reaches the same floor through the press area on native", () => {
    expect(CHIP_SIZES.small.height + 2 * (chipTapSlop(CHIP_SIZES.small, true, true) ?? 0)).toBe(CHIP_TAP_FLOOR_PX);
    expect(CHIP_SIZES.medium.height + 2 * (chipTapSlop(CHIP_SIZES.medium, true, true) ?? 0)).toBe(CHIP_TAP_FLOOR_PX);
    expect(chipTapSlop(CHIP_SIZES.small, undefined, true)).toBeUndefined();
    expect(chipTapSlop(CHIP_SIZES.small, false, true)).toBeUndefined();
    expect(chipTapSlop(CHIP_SIZES.small, true, false)).toBeUndefined();
  });
});
