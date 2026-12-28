import { getOverlayAlpha } from "@mui/material/styles/index.js";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { createTheme, type Theme } from "../../../../mui/styles";
import { UiProvider } from "../../../../provider/UiProvider";
import { exactSeen } from "../../../../tokens/__tests__/measure";
import { alpha, getContrastRatio } from "../../../../tokens/color";
import { inkOn } from "../../../../tokens/hold-contrast";
import { solidRole } from "../../../../tokens/palette-role";
import { createUiTheme, DEFAULT_BRAND } from "../../../../tokens/theme";
import { bandColor, bandFor, endpointPaint } from "../Calendar.band";
import type { DayRenderArgs } from "../Calendar.types";
import { Calendar } from "../Calendar";

const day = (date: number, flags: Partial<DayRenderArgs> = {}): DayRenderArgs => ({
  date: new Date(2026, 9, date, 12),
  inCurrentMonth: true,
  selected: false,
  inRange: false,
  rangeStart: false,
  rangeEnd: false,
  disabled: false,
  today: false,
  ...flags,
});
const on = (date: number) => new Date(2026, 9, date, 12);
const never = () => false;
const brandTheme = () => createTheme({ palette: { primary: { main: DEFAULT_BRAND.light.primary } } });

describe("the range band (FUT-4162)", () => {
  const range = { start: on(13), end: on(22) };

  it("runs across the inside days and the inner half of each endpoint", () => {
    const band = (args: DayRenderArgs) =>
      bandFor({ args, selectionMode: "range", range, hoveredDate: null, isDisabled: never });
    expect(band(day(13, { rangeStart: true, selected: true }))).toBe("after");
    expect(band(day(17, { inRange: true }))).toBe("full");
    expect(band(day(22, { rangeEnd: true, selected: true }))).toBe("before");
    expect(band(day(23))).toBe("none");
  });

  it("previews towards the hovered day while only the start is chosen", () => {
    const partial = { start: on(13), end: null };
    const band = (args: DayRenderArgs, hoveredDate: Date) =>
      bandFor({ args, selectionMode: "range", range: partial, hoveredDate, isDisabled: never });
    expect(band(day(13, { rangeStart: true }), on(20))).toBe("after");
    expect(band(day(20, { hovered: true }), on(20))).toBe("before");
    expect(band(day(13, { rangeStart: true }), on(9))).toBe("before");
  });

  it("paints nothing for one day, a disabled hover, or single selection", () => {
    const one = { start: on(13), end: on(13) };
    expect(bandFor({ args: day(13, { rangeStart: true }), selectionMode: "range", range: one, hoveredDate: null, isDisabled: never })).toBe("none");
    expect(bandFor({ args: day(13, { rangeStart: true }), selectionMode: "range", range: { start: on(13), end: null }, hoveredDate: on(20), isDisabled: () => true })).toBe("none");
    expect(bandFor({ args: day(17, { inRange: true }), selectionMode: "single", range, hoveredDate: null, isDisabled: never })).toBe("none");
  });

  it("paints no half-band for a REVERSED pair, which is not a range (FUT-4156)", () => {
    // A form can hand over Término before Início while it is being fixed; the
    // inside is not filled, so the ends must not reach towards each other.
    const reversed = { start: on(22), end: on(13) };
    const band = (args: DayRenderArgs) =>
      bandFor({ args, selectionMode: "range", range: reversed, hoveredDate: null, isDisabled: never });
    expect(band(day(22, { rangeStart: true, selected: true }))).toBe("none");
    expect(band(day(13, { rangeEnd: true, selected: true }))).toBe("none");
  });

  it("lays the days out with no column gap", () => {
    render(<Calendar ariaLabel="Datas" selectionMode="range" range={range} defaultMonth={on(1)} locale="pt-BR" />);
    for (const grid of screen.getAllByTestId("calendar-grid")) {
      expect(parseFloat(getComputedStyle(grid).columnGap)).toBe(0);
    }
  });
});

describe("the endpoint fill (FUT-4162)", () => {
  // `#6366F1` is the default brand: white reads at 4.47:1 on it. `#0288D1`
  // takes white too (MUI's 3:1 rule) at 3.86:1. `#FF9800` takes dark ink.
  it.each(["#6366F1", "#0288D1", "#FF9800", "#2E7D32"])("reads at AA under its own ink on %s", (primary) => {
    const theme = createTheme({ palette: { primary: { main: primary } } });
    const { main, contrastText, hover } = endpointPaint(theme);
    expect(getContrastRatio(contrastText, main)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(contrastText, hover)).toBeGreaterThanOrEqual(4.5);
  });

  it("leaves a brand that already passes as it is", () => {
    const theme = createTheme({ palette: { primary: { main: "#2E7D32" } } });
    expect(endpointPaint(theme).main).toBe(theme.palette.primary.main);
  });

  it("moves the default indigo by no more than a few percent", () => {
    const theme = brandTheme();
    expect(endpointPaint(theme).main).not.toBe(theme.palette.primary.main);
    expect(getContrastRatio(endpointPaint(theme).main, theme.palette.primary.main)).toBeLessThan(1.1);
  });
});

describe("a blocked day inside an ENABLED range (FUT-4482)", () => {
  // A host may block days a range spans (Sundays, holidays). Only a calendar
  // shown locked draws its in-range days in the secondary ink; a live one keeps
  // a blocked day in the disabled ink, as on origin/main.
  const resolved = (color: string): string => {
    const probe = document.createElement("span");
    probe.style.color = color;
    return probe.style.color;
  };
  const isSunday = (date: Date) => date.getDay() === 0;

  it("keeps the disabled ink on a blocked in-range day of a live calendar", () => {
    // 2026-11-15 is a Sunday inside 10..20.
    render(
      <Calendar
        ariaLabel="Datas"
        selectionMode="range"
        range={{ start: new Date(2026, 10, 10, 12), end: new Date(2026, 10, 20, 12) }}
        isDateDisabled={isSunday}
        numberOfMonths={1}
        defaultMonth={new Date(2026, 10, 1, 12)}
        showOutsideDays={false}
      />,
    );
    const sunday = screen.getByTestId("calendar-date-15");
    expect(sunday.getAttribute("aria-disabled")).toBe("true");
    expect(getComputedStyle(sunday).color).toBe(resolved(createTheme().palette.text.disabled));
  });
});

describe("a hovered end of a range on its band (FUT-8028)", () => {
  const LIFTED = "#2f2f2f";
  const themed = (mode: "light" | "dark", main: string, text: number): Theme => {
    const paper = mode === "dark" ? LIFTED : "#ffffff";
    return { ...createTheme({ palette: { mode, primary: { main }, background: { default: paper, paper } } }), contrast: { text } } as Theme;
  };
  const brands = ["#6366F1", "#8d96ef", "#0288D1", "#FF9800", "#2E7D32"];

  it.each(["light", "dark"] as const)("shows as it does at rest, or at the theme's number, in %s", (mode) => {
    for (const text of [4.5, 7]) {
      for (const brand of brands) {
        const theme = themed(mode, brand, text);
        const { main, hover, contrastText } = endpointPaint(theme);
        const paper = theme.palette.background.paper;
        for (const ground of [paper, inkOn(bandColor(theme), paper)]) {
          expect(exactSeen(hover, ground), `${brand} at ${text} on ${ground}`).toBeGreaterThanOrEqual(Math.min(3, exactSeen(main, ground)) - 0.02);
        }
        expect(exactSeen(contrastText, hover), `${brand} at ${text}, its number`).toBeGreaterThanOrEqual(Math.min(text, exactSeen(contrastText, main)) - 0.02);
        expect(hover, `${brand} at ${text}`).not.toBe(main);
      }
    }
  });

  it("keeps the hover of the brand in light, where it stands", () => {
    const theme = brandTheme();
    expect(endpointPaint(theme).hover).toBe(solidRole(theme, theme.palette.primary).hover);
  });

  it("is painted so on the paper MUI lifts in dark", () => {
    const ui = createUiTheme({ mode: "dark" });
    render(<UiProvider theme={ui}><Calendar ariaLabel="Datas" selectionMode="range" range={{ start: on(13), end: on(22) }} defaultMonth={on(1)} locale="pt-BR" /></UiProvider>);
    const [cell] = screen.getAllByText("13");
    const css = [...document.querySelectorAll("style")].map(({ textContent }) => textContent).join("");
    const hovered = [...(cell?.classList ?? [])].map((name) => css.split(`.${name}:hover::before{`)[1]).find(Boolean) ?? "";
    const fill = /background-color:([^;}]+)/.exec(hovered)?.[1] ?? "";
    const paper = inkOn(alpha("#ffffff", Number(getOverlayAlpha(1))), ui.palette.background.paper);
    expect(exactSeen(fill, inkOn(alpha(ui.palette.primary.main, 0.25), paper))).toBeGreaterThanOrEqual(ui.contrast.nonText);
  });
});
