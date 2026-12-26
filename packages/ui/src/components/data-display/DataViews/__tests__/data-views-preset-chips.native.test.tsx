import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { InlineLevel } from "../../../../platform/inline-level";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { blend, decomposeColor, getContrastRatio } from "../../../../tokens/color";
import { createUiTheme } from "../../../../tokens/theme";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { RangePresets } from "../data-views-core.native";
import type { RangePreset } from "../data-views-types";

/** FUT-7935: the native preset parts, one line where they fit and a select where they do not. */

type Layout = (event: { nativeEvent: { layout: { x: number; y: number; width: number; height: number } } }) => void;

/** The `onLayout` of each view drawn with a test id: react-native-web measures with a `ResizeObserver`, which jsdom has not. */
const layouts = vi.hoisted(() => new Map<string, Layout>());

vi.mock("react-native", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-native")>();
  const Recorded = React.forwardRef<unknown, React.ComponentProps<typeof actual.View>>(function Recorded(props, ref) {
    if (props.onLayout && typeof props.testID === "string") layouts.set(props.testID, props.onLayout as Layout);
    return React.createElement(actual.View, { ...props, ref } as React.ComponentProps<typeof actual.View>);
  });
  return { ...actual, View: Recorded };
});

afterEach(() => layouts.clear());

const presets: RangePreset[] = [
  { id: "today", label: "Hoje", range: { min: "2026-12-24", max: "2026-12-24" } },
  { id: "week", label: "Últimos 7 dias", range: { min: "2026-12-18", max: "2026-12-24" } },
  { id: "month", label: "Este mês", range: { min: "2026-12-01", max: "2026-12-24" } },
];

function withUi(children: React.ReactNode, theme?: ReturnType<typeof createUiTheme>): React.JSX.Element {
  return (
    <UiProvider theme={theme}>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{children}</DataViewsCopyProvider>
    </UiProvider>
  );
}

/** Lays a measured view out `width` wide, as a device does after the first frame. */
function layOut(testId: string, width: number): void {
  const onLayout = layouts.get(testId);
  if (!onLayout) throw new Error(`nothing measured as ${testId}`);
  act(() => onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height: 40 } } }));
}

/** The row `room` wide, each part `part` wide at its natural width. */
function measure(room: number, part: number): void {
  presets.forEach((preset) => layOut(`d-presets-measure-${preset.id}`, part));
  layOut("d-presets-room", room);
}

/** `colour` as it shows over the opaque `under`: a translucent wash (the selected tint, an ink) flattened, as the eye reads it. */
function seen(colour: string, under: string): string {
  const { values } = decomposeColor(colour);
  return blend(under, colour, values[3] ?? 1);
}

describe("RangePresets (native)", () => {
  it("draws the parts on one line before anything is measured, and nothing for a field with none", () => {
    const { container } = render(withUi(<RangePresets presets={[]} value={{}} onChange={vi.fn()} testId="d" />));
    expect(container).toBeEmptyDOMElement();
    render(withUi(<RangePresets presets={presets} value={{}} onChange={vi.fn()} testId="d" />));
    expect(screen.getByTestId("d-preset-today")).toHaveAttribute("aria-pressed", "false");
    // The measuring line is clipped to the row, so labels wider than the screen never widen a page that scrolls.
    expect(getComputedStyle(screen.getByTestId("d-presets-measures")).overflowX).toBe("hidden");
    expect((RangePresets as InlineLevel).inlineLevel).toBe(false);
  });

  it("keeps the line where every part fits at the widest one's width", async () => {
    render(withUi(<RangePresets presets={presets} value={{}} onChange={vi.fn()} testId="d" />));
    measure(400, 110);
    expect(screen.getByTestId("d-preset-week")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId("d-presets-select")).toBeNull());
  });

  it("turns into a select where the row cannot hold them, which sets and clears the same windows", async () => {
    const onChange = vi.fn();
    const { rerender } = render(withUi(<RangePresets presets={presets} value={{}} onChange={onChange} testId="d" />));
    measure(280, 110);
    await waitFor(() => expect(screen.queryByTestId("d-preset-week")).toBeNull());
    const select = (): HTMLElement => screen.getByTestId("d-presets-select");
    const pick = (name: string): void => {
      fireEvent.click(select());
      fireEvent.click(screen.getByRole("option", { name }));
    };
    expect(screen.getByText(PT_BR_DATA_VIEWS_COPY.filters.presetSelect?.label ?? "")).toBeInTheDocument();
    pick("Últimos 7 dias");
    expect(onChange).toHaveBeenLastCalledWith({ min: "2026-12-18", max: "2026-12-24" });
    rerender(withUi(<RangePresets presets={presets} value={{ min: "2026-12-18", max: "2026-12-24" }} onChange={onChange} testId="d" />));
    expect(select()).toHaveTextContent("Últimos 7 dias");
    pick(PT_BR_DATA_VIEWS_COPY.filters.presetSelect?.none ?? "");
    expect(onChange).toHaveBeenLastCalledWith({});
  });
  // The platform's seeds by day and by night, and a blue: the label is read on the chip's own ground.
  it.each([
    ["light", undefined],
    ["dark", undefined],
    ["light", "#3B82F6"],
  ] as const)("draws the active part's label at 4.5:1 or more on its pill, %s %s (FUT-9056)", (mode, primary) => {
    const theme = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(withUi(<RangePresets presets={presets} value={{ min: "2026-12-24", max: "2026-12-24" }} onChange={vi.fn()} testId="d" />, theme));
    const chip = screen.getByTestId("d-preset-today");
    expect(chip).toHaveAttribute("aria-pressed", "true");
    const face = chip.firstElementChild as HTMLElement;
    // The pill is laid on the panel's paper, so a translucent ground is read over it.
    const ground = seen(getComputedStyle(face).backgroundColor, theme.palette.background.paper);
    const ink = seen(getComputedStyle(within(face).getByText("Hoje")).color, ground);
    expect(getContrastRatio(ink, ground)).toBeGreaterThanOrEqual(4.5);
  });
});
