import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";

import type { InlineLevel } from "../../../../platform/inline-level";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { blend, decomposeColor, getContrastRatio } from "../../../../tokens/color";
import { createUiTheme } from "../../../../tokens/theme";
import { Box } from "../../../layout/Box/Box.native";
import { drawnGround } from "../__stories__/drawn-ground";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { MoreFilters } from "../data-views-more-filters.native";
import { MoreGroup, MoreQuick } from "../data-views-more-fields.native";
import { toOverflowFields } from "../data-views-overflow-fields";
import type { FilterFieldConfig, QuickFilterConfig, RangeFieldConfig, RangeValue } from "../data-views-types";

/** FUT-7820: "Mais" on the native renderer, its trigger, its popover, its fields and its footer. */

type Row = { status: string; canal: string; total: number; day: string };
const copy = PT_BR_DATA_VIEWS_COPY;

const canal: FilterFieldConfig<Row> = {
  id: "canal",
  label: "Canal",
  options: [
    { value: "loja", label: "Loja" },
    { value: "ifood", label: "iFood" },
  ],
};
const status: FilterFieldConfig<Row> = {
  id: "status",
  label: "Status",
  options: [
    { value: "aberto", label: "Aberto" },
    { value: "pago", label: "Pago" },
    { value: "cancelado", label: "Cancelado" },
  ],
};
const total: RangeFieldConfig<Row> = { id: "total", label: "Valor", accessor: (row) => row.total, unit: "R$" };
const day: RangeFieldConfig<Row> = { id: "day", kind: "day", label: "Data", accessor: (row) => row.day };
const urgent: QuickFilterConfig = { id: "urgent", label: "Atrasados", fieldId: "status", value: "aberto" };

interface HostProps {
  pills?: Record<string, string[]>;
  ranges?: Record<string, RangeValue>;
  ranged?: RangeFieldConfig<Row>[];
  quick?: QuickFilterConfig[];
  onTogglePill?: (fieldId: string, value: string, checked: boolean) => void;
  onChangeRange?: (fieldId: string, range: RangeValue) => void;
  onToggleQuick?: (quick: QuickFilterConfig) => void;
  onClearAll?: () => void;
  onOpenChange?: (open: boolean) => void;
  compact?: boolean;
  clearKey?: number;
  theme?: ReturnType<typeof createUiTheme>;
}

function Host({
  pills = {},
  ranges = {},
  ranged = [total],
  quick = [],
  onTogglePill = vi.fn(),
  onChangeRange = vi.fn(),
  onToggleQuick,
  onClearAll = vi.fn(),
  onOpenChange,
  compact,
  clearKey,
  theme,
}: HostProps): React.JSX.Element {
  const anyApplied = Object.values(pills).some((values) => values.length > 0) || Object.keys(ranges).length > 0;
  return (
    <UiProvider theme={theme}>
      <DataViewsCopyProvider copy={copy}>
        {/* The bar's paper, which the trigger is laid on: a test reads its drawn ground from here up (FUT-9056). */}
        <Box bg="paper">
        <MoreFilters
          fields={toOverflowFields([canal, status], ranged, quick)}
          pills={pills}
          ranges={ranges}
          onTogglePill={onTogglePill}
          onChangeRange={onChangeRange}
          onToggleQuick={onToggleQuick}
          onClearAll={onClearAll}
          anyApplied={anyApplied}
          onOpenChange={onOpenChange}
          compact={compact}
          clearKey={clearKey}
          testIdPrefix="pedidos"
        />
        </Box>
      </DataViewsCopyProvider>
    </UiProvider>
  );
}

/** `colour` as it shows over the opaque `under`: a translucent wash (the selected tint, an ink) flattened, as the eye reads it. */
function seen(colour: string, under: string): string {
  const { values } = decomposeColor(colour);
  return blend(under, colour, values[3] ?? 1);
}

/**
 * The platform's seeds by day and by night, a blue, and a light brand that no
 * fixed shade of itself can hold: each label is read on the ground drawn under
 * it, the bar's paper or the popover's raised paper (FUT-9056).
 */
const SEEDS = [
  ["light", undefined],
  ["dark", undefined],
  ["light", "#3B82F6"],
  ["light", "#FACC15"],
] as const;

/**
 * The glyphs' seeds: every label seed, and the light brand by night too. A brand
 * glyph is non-text, so it is held at 3:1 (WCAG 1.4.11) on the ground drawn
 * under it, bare and pressed (FUT-9069).
 */
const GLYPH_SEEDS = [...SEEDS, ["dark", "#FACC15"]] as const;

/** The fill a native `Icon` draws, read off its path, and the ground drawn under the glyph. */
function glyphOn(scope: HTMLElement, name: string): { fill: string; ground: string } {
  const icon = within(scope).getByTestId(`icon-${name}`);
  const fill = icon.querySelector("path")?.getAttribute("fill") ?? "";
  return { fill, ground: drawnGround(icon) };
}

const trigger = (): HTMLElement => screen.getByTestId("pedidos-more-filters");
const open = (): void => {
  fireEvent.click(trigger());
};

describe("MoreFilters (native)", () => {
  it("renders nothing when every field fitted", async () => {
    render(
      <UiProvider>
        <DataViewsCopyProvider copy={copy}>
          <MoreFilters
            fields={[]}
            pills={{}}
            ranges={{}}
            onTogglePill={vi.fn()}
            onChangeRange={vi.fn()}
            onClearAll={vi.fn()}
            anyApplied={false}
            testIdPrefix="pedidos"
          />
        </DataViewsCopyProvider>
      </UiProvider>,
    );
    await waitFor(() => expect(screen.queryByTestId("pedidos-more-filters")).toBeNull());
  });

  it("counts the shed fields, and counts the applied ones instead when there are any", () => {
    const { unmount } = render(<Host />);
    expect(trigger()).toHaveAttribute("aria-label", copy.filters.moreFilters(3));
    expect(screen.getByTestId("pedidos-more-badge").textContent).toBe("3");
    expect(within(trigger()).getByText(copy.filters.moreTriggerLabel)).toBeInTheDocument();
    unmount();
    render(<Host pills={{ canal: ["loja"] }} ranges={{ total: { min: 10 } }} />);
    expect(trigger()).toHaveAttribute("aria-label", copy.filters.moreFiltersApplied(3, 2));
    expect(screen.getByTestId("pedidos-more-badge").textContent).toBe("2");
  });

  it.each(SEEDS)("draws the applied count at 4.5:1 or more on its badge, %s %s (FUT-9056)", (mode, primary) => {
    const theme = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(<Host pills={{ canal: ["loja"] }} theme={theme} />);
    const badge = screen.getByTestId("pedidos-more-badge");
    // The trigger sits on the bar's paper: the ground is read as drawn, a translucent one flattened over it.
    const ground = drawnGround(badge);
    const ink = seen(getComputedStyle(within(badge).getByText("1")).color, ground);
    expect(getContrastRatio(ink, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it("drops the word on the compact rung and keeps the count and the name", async () => {
    render(<Host compact />);
    await waitFor(() => expect(within(trigger()).queryByText(copy.filters.moreTriggerLabel)).toBeNull());
    expect(screen.getByTestId("pedidos-more-badge").textContent).toBe("3");
    expect(trigger()).toHaveAttribute("aria-label", copy.filters.moreFilters(3));
  });

  it("opens the panel, tells the bar to freeze, and tells it again on the way out", async () => {
    const onOpenChange = vi.fn();
    render(<Host onOpenChange={onOpenChange} />);
    await waitFor(() => expect(screen.queryByTestId("pedidos-more-panel")).toBeNull());
    open();
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    const panel = screen.getByTestId("pedidos-more-panel");
    expect(within(panel).getByText(copy.filters.overflowNote)).toBeInTheDocument();
    const backdrop = screen.getByTestId("pedidos-more-popover-backdrop");
    fireEvent.mouseDown(backdrop);
    fireEvent.mouseUp(backdrop);
    fireEvent.click(backdrop);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await waitFor(() => expect(screen.queryByTestId("pedidos-more-panel")).toBeNull());
  });

  it("sizes the panel to the room the popover leaves its paper, so nothing in it is cut", async () => {
    // react-native-web takes the window from here, and jsdom leaves it at 0.
    const setWindowWidth = (width: number): void => {
      Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, value: width });
      act(() => {
        window.dispatchEvent(new Event("resize"));
      });
    };
    setWindowWidth(320);
    try {
      render(<Host />);
      open();
      // 320 less the popover's 16px edge gap each side; the paper is capped there.
      await waitFor(() => expect(screen.getByTestId("pedidos-more-panel").style.width).toBe("288px"));
    } finally {
      setWindowWidth(0);
    }
  });

  it("keeps the panel at the web's 320 from sm up, however wide the window", async () => {
    const setWindowWidth = (width: number): void => {
      Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, value: width });
      act(() => {
        window.dispatchEvent(new Event("resize"));
      });
    };
    setWindowWidth(1280);
    try {
      render(<Host />);
      open();
      await waitFor(() => expect(screen.getByTestId("pedidos-more-panel").style.width).toBe("320px"));
    } finally {
      setWindowWidth(0);
    }
  });

  it("keeps the footer only while something is applied, and clears everything from it", async () => {
    const onClearAll = vi.fn();
    const { unmount } = render(<Host onClearAll={onClearAll} />);
    open();
    await waitFor(() => expect(screen.queryByTestId("pedidos-more-footer")).toBeNull());
    unmount();
    render(<Host pills={{ status: ["pago"] }} onClearAll={onClearAll} />);
    open();
    fireEvent.click(screen.getByTestId("pedidos-more-clear-all"));
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });

  it("holds the footer's row with a day range in, unpressable, so the panel does not grow under the finger", async () => {
    const onClearAll = vi.fn();
    render(<Host ranged={[day]} onClearAll={onClearAll} />);
    open();
    expect(screen.getByTestId("pedidos-more-footer")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId("pedidos-more-clear-all")).toBeNull());
    fireEvent.click(within(screen.getByTestId("pedidos-more-footer")).getByText(copy.filters.clearAll));
    expect(onClearAll).not.toHaveBeenCalled();
  });

  it("draws the held footer row as nothing and hides it from the screen reader, as on the web (FUT-9055)", () => {
    render(<Host ranged={[day]} />);
    open();
    const footer = screen.getByTestId("pedidos-more-footer");
    expect(footer).toHaveStyle({ opacity: "0" });
    expect(footer).toHaveAttribute("aria-hidden", "true");
  });

  it("draws the footer at full strength, in reach, once a filter is on", () => {
    render(<Host ranged={[day]} pills={{ status: ["pago"] }} />);
    open();
    const footer = screen.getByTestId("pedidos-more-footer");
    expect(footer).toHaveStyle({ opacity: "1" });
    expect(footer).not.toHaveAttribute("aria-hidden");
  });
  it("takes the held footer's button out of the Tab order, and gives it back once a filter is on (FUT-9055)", () => {
    const onClearAll = vi.fn();
    const { unmount } = render(<Host ranged={[day]} onClearAll={onClearAll} />);
    open();
    const held = footerButton();
    expect(held).toBeDisabled();
    expect(held).toHaveAttribute("tabindex", "-1");
    unmount();
    render(<Host ranged={[day]} pills={{ status: ["pago"] }} onClearAll={onClearAll} />);
    open();
    const live = footerButton();
    expect(live).toBeEnabled();
    expect(live).toHaveAttribute("tabindex", "0");
    fireEvent.click(live);
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });
});

/** The one button the open panel's footer holds. */
function footerButton(): HTMLButtonElement {
  const button = screen.getByTestId("pedidos-more-footer").querySelector("button");
  if (button === null) throw new Error("the footer holds no button");
  return button;
}

describe("the panel's fields (native)", () => {
  it("lays a two-option field out flat, each chip a named checkbox", () => {
    const onTogglePill = vi.fn();
    render(<Host pills={{ canal: ["loja"] }} onTogglePill={onTogglePill} />);
    open();
    const loja = screen.getByTestId("pedidos-more-canal-loja");
    expect(loja).toHaveAttribute("aria-label", "Canal: Loja");
    expect(loja).toHaveAttribute("aria-checked", "true");
    fireEvent.click(loja);
    expect(onTogglePill).toHaveBeenLastCalledWith("canal", "loja", false);
    fireEvent.click(screen.getByTestId("pedidos-more-canal-ifood"));
    expect(onTogglePill).toHaveBeenLastCalledWith("canal", "ifood", true);
  });

  it.each(SEEDS)("draws a checked chip's label at 4.5:1 or more on its selected wash, %s %s (FUT-9056)", (mode, primary) => {
    const theme = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(<Host pills={{ canal: ["loja"] }} theme={theme} />);
    open();
    const face = screen.getByTestId("pedidos-more-canal-loja").firstElementChild as HTMLElement;
    // The chip is laid on the popover's raised paper (lifted by night): its selected wash is read flattened over it.
    const ground = drawnGround(face);
    expect(ground).toBe(seen(getComputedStyle(face).backgroundColor, getComputedStyle(screen.getByTestId("pedidos-more-popover-paper")).backgroundColor));
    const ink = seen(getComputedStyle(within(face).getByText("Loja")).color, ground);
    expect(getContrastRatio(ink, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(SEEDS)("draws the applied trigger's label at 4.5:1 or more at rest and pressed, %s %s (FUT-9056)", async (mode, primary) => {
    const theme = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(<Host pills={{ canal: ["loja"] }} theme={theme} />);
    const label = within(trigger()).getByText(copy.filters.moreTriggerLabel);
    const rest = drawnGround(label);
    expect(decomposeColor(rest).values).toEqual(decomposeColor(theme.palette.background.paper).values);
    expect(getContrastRatio(seen(getComputedStyle(label).color, rest), rest)).toBeGreaterThanOrEqual(4.5);
    // Pressed, the outline button draws a ring inside its edge, after the Pressable's short press-in delay (FUT-8231).
    fireEvent.mouseDown(trigger(), { button: 0, buttons: 1 });
    await waitFor(() => expect(getComputedStyle(trigger()).boxShadow).toContain("inset"));
    const pressed = drawnGround(label);
    expect(getContrastRatio(seen(getComputedStyle(label).color, pressed), pressed)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(SEEDS)("draws an on quick row's label at 4.5:1 or more on the panel and pressed, %s %s (FUT-9056)", async (mode, primary) => {
    const theme = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(<Host quick={[urgent]} pills={{ status: ["aberto"] }} onToggleQuick={vi.fn()} theme={theme} />);
    open();
    const row = screen.getByTestId("pedidos-more-quick-urgent");
    expect(row).toHaveAttribute("aria-checked", "true");
    const label = within(row).getByText(urgent.label);
    // The row is laid on the popover's raised paper (lifted by night), not on the page.
    const rest = drawnGround(label);
    expect(rest).toBe(getComputedStyle(screen.getByTestId("pedidos-more-popover-paper")).backgroundColor);
    expect(getContrastRatio(seen(getComputedStyle(label).color, rest), rest)).toBeGreaterThanOrEqual(4.5);
    fireEvent.mouseDown(row, { button: 0, buttons: 1 });
    await waitFor(() => expect(getComputedStyle(row.firstElementChild as HTMLElement).backgroundColor).toBe(theme.palette.action.hover));
    const pressed = drawnGround(label);
    expect(getContrastRatio(seen(getComputedStyle(label).color, pressed), pressed)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(GLYPH_SEEDS)("draws a checked chip's box at 3:1 or more on its selected wash, %s %s (FUT-9069)", (mode, primary) => {
    const theme = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(<Host pills={{ canal: ["loja"] }} theme={theme} />);
    open();
    const { fill, ground } = glyphOn(screen.getByTestId("pedidos-more-canal-loja"), "CheckBox");
    expect(ground).toBe(drawnGround(screen.getByTestId("pedidos-more-canal-loja").firstElementChild));
    expect(getContrastRatio(fill, ground)).toBeGreaterThanOrEqual(3);
    // Off, the box stays the muted ink it was.
    expect(glyphOn(screen.getByTestId("pedidos-more-canal-ifood"), "CheckBoxOutlineBlank").fill).toBe(theme.palette.text.secondary);
  });

  it.each(GLYPH_SEEDS)("draws the applied trigger's funnel at 3:1 or more at rest and pressed, %s %s (FUT-9069)", async (mode, primary) => {
    const theme = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(<Host pills={{ canal: ["loja"] }} theme={theme} />);
    const rest = glyphOn(trigger(), "FilterAltRounded");
    expect(getContrastRatio(rest.fill, rest.ground)).toBeGreaterThanOrEqual(3);
    fireEvent.mouseDown(trigger(), { button: 0, buttons: 1 });
    await waitFor(() => expect(getComputedStyle(trigger()).boxShadow).toContain("inset"));
    const pressed = glyphOn(trigger(), "FilterAltRounded");
    expect(getContrastRatio(pressed.fill, pressed.ground)).toBeGreaterThanOrEqual(3);
  });

  it.each(GLYPH_SEEDS)("leaves the unapplied trigger's funnel in the body ink it inherits, %s %s (FUT-9069)", (mode, primary) => {
    const theme = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(<Host theme={theme} />);
    expect(glyphOn(trigger(), "FilterAltRounded").fill).toBe(theme.palette.text.primary);
  });

  it.each(GLYPH_SEEDS)("draws an on quick row's box at 3:1 or more on the panel and pressed, %s %s (FUT-9069)", async (mode, primary) => {
    const theme = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(<Host quick={[urgent]} pills={{ status: ["aberto"] }} onToggleQuick={vi.fn()} theme={theme} />);
    open();
    const row = screen.getByTestId("pedidos-more-quick-urgent");
    const rest = glyphOn(row, "CheckBox");
    expect(rest.ground).toBe(getComputedStyle(screen.getByTestId("pedidos-more-popover-paper")).backgroundColor);
    expect(getContrastRatio(rest.fill, rest.ground)).toBeGreaterThanOrEqual(3);
    fireEvent.mouseDown(row, { button: 0, buttons: 1 });
    await waitFor(() => expect(glyphOn(row, "CheckBox").ground).not.toBe(rest.ground));
    const pressed = glyphOn(row, "CheckBox");
    expect(getContrastRatio(pressed.fill, pressed.ground)).toBeGreaterThanOrEqual(3);
  });

  it.each(GLYPH_SEEDS)("leaves an off quick row's box in the muted ink, %s %s (FUT-9069)", (mode, primary) => {
    const theme = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(<Host quick={[urgent]} onToggleQuick={vi.fn()} theme={theme} />);
    open();
    expect(glyphOn(screen.getByTestId("pedidos-more-quick-urgent"), "CheckBoxOutlineBlank").fill).toBe(theme.palette.text.secondary);
  });

  it("keeps the bar's own control for a field past two options", async () => {
    render(<Host />);
    open();
    expect(screen.getByTestId("pedidos-more-status")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId("pedidos-more-status-aberto")).toBeNull());
  });

  it("offers a group's Limpar only while it is applied, and clears that field alone", async () => {
    const onTogglePill = vi.fn();
    const onChangeRange = vi.fn();
    render(
      <Host
        pills={{ canal: ["loja", "ifood"] }}
        ranges={{ total: { min: 10 } }}
        onTogglePill={onTogglePill}
        onChangeRange={onChangeRange}
      />,
    );
    open();
    await waitFor(() => expect(screen.queryByTestId("pedidos-more-status-clear")).toBeNull());
    fireEvent.click(screen.getByTestId("pedidos-more-canal-clear"));
    expect(onTogglePill.mock.calls).toEqual([
      ["canal", "loja", false],
      ["canal", "ifood", false],
    ]);
    fireEvent.click(screen.getByTestId("pedidos-more-total-clear"));
    expect(onChangeRange).toHaveBeenLastCalledWith("total", {});
    expect(screen.getByText("Valor •")).toBeInTheDocument();
  });

  it("draws a range as the pill's own bounds", () => {
    const onChangeRange = vi.fn();
    render(<Host onChangeRange={onChangeRange} />);
    open();
    fireEvent.change(screen.getByTestId("pedidos-more-total-min"), { target: { value: "25" } });
    expect(onChangeRange).toHaveBeenLastCalledWith("total", { min: 25 });
  });

  it("drops a half-typed range bound when the host bumps clearKey on a clear-all", async () => {
    const { rerender } = render(<Host clearKey={0} />);
    open();
    fireEvent.change(screen.getByTestId("pedidos-more-total-min"), { target: { value: "25" } });
    await waitFor(() => expect(screen.getByTestId("pedidos-more-total-min")).toHaveValue("25"));
    rerender(<Host clearKey={1} />);
    await waitFor(() => expect(screen.getByTestId("pedidos-more-total-min")).toHaveValue(""));
  });

  it("gives a field's Limpar a finger-sized target of at least 40px", () => {
    render(<Host ranges={{ total: { min: 10 } }} />);
    open();
    const target = screen.getByTestId("pedidos-more-total-clear");
    expect(Number.parseFloat(getComputedStyle(target).minHeight)).toBeGreaterThanOrEqual(40);
  });

  it("keeps a field's header row the same height applied and unapplied", () => {
    const floor = (): number =>
      Number.parseFloat(getComputedStyle(screen.getByTestId("pedidos-more-total-header")).minHeight);
    const { unmount } = render(<Host />);
    open();
    const unapplied = floor();
    unmount();
    render(<Host ranges={{ total: { min: 10 } }} />);
    open();
    const limpar = Number.parseFloat(getComputedStyle(screen.getByTestId("pedidos-more-total-clear")).minHeight);
    expect(unapplied).toBe(floor());
    expect(unapplied).toBeGreaterThanOrEqual(limpar);
  });

  it("toggles a shed quick chip from its row", () => {
    const onToggleQuick = vi.fn();
    render(<Host quick={[urgent]} pills={{ status: ["aberto"] }} onToggleQuick={onToggleQuick} />);
    open();
    const row = screen.getByTestId("pedidos-more-quick-urgent");
    expect(row).toHaveAttribute("aria-checked", "true");
    fireEvent.click(row);
    expect(onToggleQuick).toHaveBeenCalledWith(urgent);
  });

  it("marks its parts as blocks and the trigger as inline", () => {
    expect((MoreFilters as InlineLevel).inlineLevel).toBe(true);
    expect((MoreGroup as InlineLevel).inlineLevel).toBe(false);
    expect((MoreQuick as InlineLevel).inlineLevel).toBe(false);
  });
});
