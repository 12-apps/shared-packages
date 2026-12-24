import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { InlineLevel } from "../../../../platform/inline-level";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { getContrastRatio } from "../../../../tokens/color";
import { createUiTheme } from "../../../../tokens/theme";
import { errorTextInk } from "../../../form/Form/Form.ink.native";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { PT_BR_TABLE_FILTER_COPY } from "../../../../pt-BR.layout";
import { TableFilterContext } from "../../../layout/TableFilter/index.native";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import {
  DayRangeCalendar,
  PanelRangeField,
  RangeBounds,
  RangePill,
  RangePresets,
  RangeSummary,
} from "../data-views-core.native";
import type { RangeFieldConfig, RangeValue } from "../data-views-types";

/** FUT-7935: the native range filter, as the bar's pill, its popover and the panel's field. */

type Row = { total: number; day: string };

const total: RangeFieldConfig<Row> = {
  id: "total",
  label: "Valor",
  accessor: (row) => row.total,
  unit: "R$",
  presets: [
    { id: "small", label: "Até R$ 50", range: { max: 50 } },
    { id: "big", label: "Acima de R$ 200", range: { min: 200 } },
  ],
};
const day: RangeFieldConfig<Row> = { id: "day", kind: "day", label: "Data", accessor: (row) => row.day };

function withUi(children: React.ReactNode, mode: "light" | "dark" = "light"): React.JSX.Element {
  return (
    <UiProvider theme={{ mode }}>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{children}</DataViewsCopyProvider>
    </UiProvider>
  );
}

/** A host that keeps the range, as `DataViewState` does, and records every write. */
function Host({
  field,
  initial = {},
  onChange,
  onOpenChange,
}: {
  field: RangeFieldConfig<Row>;
  initial?: RangeValue;
  onChange: (range: RangeValue) => void;
  onOpenChange?: (open: boolean) => void;
}): React.JSX.Element {
  const [value, setValue] = React.useState<RangeValue>(initial);
  return (
    <RangePill
      field={field}
      value={value}
      onChange={(range) => {
        onChange(range);
        setValue(range);
      }}
      onOpenChange={onOpenChange}
      testIdPrefix="pedidos"
    />
  );
}

/** A `TableFilter` panel's context, open or closed. */
const panel = (open: boolean): React.ContextType<typeof TableFilterContext> => ({
  open,
  onOpenChange: vi.fn(),
  hasActiveFilters: false,
  copy: PT_BR_TABLE_FILTER_COPY,
});

/** The colour the text is drawn on: the first ancestor that paints one. */
function paperBehind(element: HTMLElement): string {
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    const ground = getComputedStyle(node).backgroundColor;
    if (ground && ground !== "transparent" && ground !== "rgba(0, 0, 0, 0)") return ground;
  }
  throw new Error("no painted ancestor");
}

/** The night theme the dark `UiProvider` builds. */
const night = createUiTheme({ mode: "dark" });

/** `rgb(...)` as the DOM writes a colour. */
function drawn(color: string): string {
  const probe = document.createElement("span");
  probe.style.color = color;
  return probe.style.color;
}

/** The edge of the pill face a label sits on. */
const edgeOf = (label: HTMLElement): string => getComputedStyle(label.parentElement as HTMLElement).borderTopColor;

/** The fill an icon of the pill is drawn with. */
const inkOf = (end: HTMLElement, name: string): string =>
  within(end).getByTestId(`icon-${name}`).getAttribute("fill") ?? "";

/** The window's width, as `useWindowDimensions` reads it. */
function windowWidth(width: number): void {
  Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, value: width });
  act(() => {
    window.dispatchEvent(new Event("resize"));
  });
}

const pill = (id: string): HTMLElement => screen.getByTestId(`pedidos-range-${id}`);
const press = (element: HTMLElement): void => {
  fireEvent.click(element);
};
/** The popover's backdrop: an outside tap. */
const outside = (id: string): void => {
  const backdrop = screen.getByTestId(`pedidos-range-${id}-popover-backdrop`);
  fireEvent.mouseDown(backdrop);
  fireEvent.mouseUp(backdrop);
  fireEvent.click(backdrop);
};

describe("RangePill (native)", () => {
  it("names the field at rest and the applied window when set, and says it opens a dialog", async () => {
    render(withUi(<Host field={total} onChange={vi.fn()} />));
    expect(pill("total")).toHaveAttribute("aria-haspopup", "dialog");
    expect(pill("total")).toHaveAttribute("aria-expanded", "false");
    expect(within(pill("total")).getByText("Valor")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId("pedidos-range-total-clear-inline")).toBeNull());
    expect((RangePill as InlineLevel).inlineLevel).toBe(true);
  });

  it("opens on press, commits each bound as typed, and closes on an outside tap without committing more", async () => {
    const onChange = vi.fn();
    const onOpenChange = vi.fn();
    render(withUi(<Host field={total} onChange={onChange} onOpenChange={onOpenChange} />));
    press(pill("total"));
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    expect(pill("total")).toHaveAttribute("aria-expanded", "true");
    fireEvent.change(screen.getByTestId("pedidos-range-total-min"), { target: { value: "10" } });
    expect(onChange).toHaveBeenLastCalledWith({ min: 10 });
    fireEvent.change(screen.getByTestId("pedidos-range-total-max"), { target: { value: "90" } });
    expect(onChange).toHaveBeenLastCalledWith({ min: 10, max: 90 });
    // Still open: "De" and then "Até" without re-opening.
    expect(screen.getByTestId("pedidos-range-total-panel")).toBeInTheDocument();
    expect(within(pill("total")).getByText("Valor: R$ 10–R$ 90")).toBeInTheDocument();

    const writes = onChange.mock.calls.length;
    outside("total");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await waitFor(() => expect(screen.queryByTestId("pedidos-range-total-panel")).toBeNull());
    expect(onChange).toHaveBeenCalledTimes(writes);
  });

  it("sets a preset, and a second tap on it clears it", () => {
    const onChange = vi.fn();
    render(withUi(<Host field={total} onChange={onChange} />));
    press(pill("total"));
    const big = (): HTMLElement => screen.getByTestId("pedidos-range-total-preset-big");
    press(big());
    expect(onChange).toHaveBeenLastCalledWith({ min: 200 });
    expect(big()).toHaveAttribute("aria-pressed", "true");
    press(big());
    expect(onChange).toHaveBeenLastCalledWith({});
    expect(big()).toHaveAttribute("aria-pressed", "false");
  });

  it("clears from the pill's ✕, which opens nothing", async () => {
    const onChange = vi.fn();
    render(withUi(<Host field={total} initial={{ min: 10 }} onChange={onChange} />));
    const cross = screen.getByTestId("pedidos-range-total-clear-inline");
    expect(cross).toHaveAttribute("aria-label", "Limpar Valor");
    press(cross);
    expect(onChange).toHaveBeenLastCalledWith({});
    await waitFor(() => expect(screen.queryByTestId("pedidos-range-total-panel")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId("pedidos-range-total-clear-inline")).toBeNull());
  });

  it("says an inverted window matches nothing, at AA on the night paper, the pill's edge carrying the state (F13)", () => {
    render(withUi(<Host field={total} initial={{ min: 90, max: 10 }} onChange={vi.fn()} />, "dark"));
    const label = screen.getByTestId("pedidos-range-total-label");
    render(withUi(<Host field={total} initial={{ min: 10, max: 90 }} onChange={vi.fn()} />, "dark"));
    const fine = screen.getAllByTestId("pedidos-range-total-label")[1] as HTMLElement;
    // The danger hue reads 3.2:1 as a label on the night paper: the label keeps the body ink.
    expect(getComputedStyle(label).color).toBe(getComputedStyle(fine).color);
    // The state is carried by the edge and the icons, in the danger hue; an applied window's are not (F32).
    const [invertedPill, finePill] = screen.getAllByTestId("pedidos-range-total") as [HTMLElement, HTMLElement];
    const [invertedClear, fineClear] = screen.getAllByTestId("pedidos-range-total-clear-inline") as [HTMLElement, HTMLElement];
    const danger = drawn(night.palette.danger.main);
    expect(edgeOf(label)).toBe(danger);
    expect(edgeOf(fine)).not.toBe(danger);
    for (const [inverted, applied, name] of [
      [invertedPill, finePill, "KeyboardArrowDown"],
      [invertedClear, fineClear, "Close"],
    ] as const) {
      expect(drawn(inkOf(inverted, name))).toBe(danger);
      expect(drawn(inkOf(applied, name))).not.toBe(danger);
    }
    press(invertedPill);
    const message = screen.getByTestId("pedidos-range-total-inverted");
    expect(message).toHaveTextContent(PT_BR_DATA_VIEWS_COPY.filters.rangeInvalid);
    expect(message.closest('[role="alert"]')).not.toBeNull();
    // The form's own error ink, lifted for the night paper: never a grey that also passes 4.5:1.
    expect(getComputedStyle(message).color).toBe(drawn(errorTextInk(night)));
    expect(getContrastRatio(getComputedStyle(message).color, paperBehind(message))).toBeGreaterThanOrEqual(4.5);
  });

  it("drops a half-typed bound when the window is cleared (FUT-7814)", () => {
    const onChange = vi.fn();
    render(withUi(<Host field={total} initial={{ min: 10 }} onChange={onChange} />));
    press(pill("total"));
    fireEvent.change(screen.getByTestId("pedidos-range-total-max"), { target: { value: "," } });
    expect(screen.getByTestId("pedidos-range-total-max")).toHaveValue(",");
    press(screen.getByTestId("pedidos-range-total-clear"));
    expect(onChange).toHaveBeenLastCalledWith({});
    expect(screen.getByTestId("pedidos-range-total-min")).toHaveValue("");
    expect(screen.getByTestId("pedidos-range-total-max")).toHaveValue("");
    outside("total");
    press(pill("total"));
    expect(screen.getByTestId("pedidos-range-total-max")).toHaveValue("");
  });

  it("takes a typed day window, and a day tapped on its calendar", () => {
    const onChange = vi.fn();
    render(withUi(<Host field={day} onChange={onChange} />));
    press(pill("day"));
    expect(screen.getByTestId("pedidos-range-day-calendar")).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("pedidos-range-day-min"), { target: { value: "01122026" } });
    expect(onChange).toHaveBeenLastCalledWith({ min: "2026-12-01" });
    const calendar = screen.getByTestId("pedidos-range-day-calendar");
    press(within(calendar).getAllByTestId("calendar-date-10")[0] as HTMLElement);
    expect(onChange.mock.calls.at(-1)?.[0]).toMatchObject({ min: "2026-12-01", max: "2026-12-10" });
    // The window, and its "Limpar", on the calendar's hint line.
    expect(screen.getByTestId("pedidos-range-day-calendar-hint")).toHaveTextContent("Data: 01/12–10/12");
    press(screen.getByTestId("pedidos-range-day-clear"));
    expect(onChange).toHaveBeenLastCalledWith({});
    expect(screen.getByTestId("pedidos-range-day-min")).toHaveValue("");
  });

  it("keeps a long pt-BR label whole for a screen reader, on one line that ends in an ellipsis inside the row (F14)", () => {
    const long = { ...total, label: "Valor total da comanda com a taxa de serviço" };
    render(withUi(<Host field={long} initial={{ min: 200 }} onChange={vi.fn()} />));
    const label = screen.getByTestId("pedidos-range-total-label");
    expect(label).toHaveTextContent("Valor total da comanda com a taxa de serviço: ≥ R$ 200");
    expect(getComputedStyle(label).textOverflow).toBe("ellipsis");
    expect(getComputedStyle(label).whiteSpace).toBe("nowrap");
    // The trigger may shrink below its text, so the pill ends inside the row rather than past it.
    expect(getComputedStyle(pill("total").parentElement as HTMLElement).minWidth).toBe("0px");
  });

  describe("by window width", () => {
    afterEach(() => windowWidth(0));

    it("gives two months the paper's whole width from md, so they sit side by side (F11)", () => {
      windowWidth(1280);
      render(withUi(<Host field={day} onChange={vi.fn()} />));
      press(pill("day"));
      // 680 less the paper's two 1px borders: two 280px months and their 24px gap fit in it, padding and all.
      expect(screen.getByTestId("pedidos-range-day-popover-body")).toHaveStyle({ width: "678px" });
      expect(screen.getAllByTestId(/^calendar-month-/).length).toBe(2);
    });

    it("leaves a one-month popover and a number pill to hug their content", () => {
      windowWidth(390);
      render(withUi(<Host field={day} onChange={vi.fn()} />));
      press(pill("day"));
      expect(screen.getByTestId("pedidos-range-day-popover-body").style.width).toBe("");
    });

    it("lets the phone's calendar grid reach over the paper's padding, for 40px days at 320 (F12)", () => {
      windowWidth(320);
      render(withUi(<Host field={day} onChange={vi.fn()} />));
      press(pill("day"));
      expect(screen.getByTestId("pedidos-range-day-calendar-grid")).toHaveStyle({ marginLeft: "-8px", marginRight: "-8px" });
      // The hint line keeps the padding.
      expect(screen.getByTestId("pedidos-range-day-calendar-line").style.marginLeft).toBe("");
    });
  });
});

describe("RangeSummary (native)", () => {
  it("says a number window and clears it; a day window and an empty one say nothing here", async () => {
    const onClear = vi.fn();
    const { rerender } = render(withUi(<RangeSummary field={total} value={{ max: 50 }} onClear={onClear} testId="s" />));
    expect(screen.getByTestId("s-summary")).toHaveTextContent("Valor: ≤ R$ 50");
    press(screen.getByTestId("s-clear"));
    expect(onClear).toHaveBeenCalledTimes(1);
    rerender(withUi(<RangeSummary field={total} value={{}} onClear={onClear} testId="s" />));
    await waitFor(() => expect(screen.queryByTestId("s-summary")).toBeNull());
    rerender(withUi(<RangeSummary field={day} value={{ min: "2026-12-01" }} onClear={onClear} testId="s" />));
    await waitFor(() => expect(screen.queryByTestId("s-summary")).toBeNull());
    expect((RangeSummary as InlineLevel).inlineLevel).toBe(false);
  });
});

describe("PanelRangeField (native)", () => {
  it("is the panel's numeric control with the presets below it for a number range", () => {
    const onChange = vi.fn();
    render(
      withUi(
        <TableFilterContext.Provider value={panel(true)}>
          <PanelRangeField field={total} value={{}} onChange={onChange} testId="panel-total" />
        </TableFilterContext.Provider>,
      ),
    );
    press(screen.getByTestId("panel-total-preset-small"));
    expect(onChange).toHaveBeenLastCalledWith({ max: 50 });
    expect((PanelRangeField as InlineLevel).inlineLevel).toBe(false);
  });

  it("mounts a day range's calendar only while the panel is open, and always outside one", async () => {
    const { rerender } = render(withUi(<PanelRangeField field={day} value={{}} onChange={vi.fn()} testId="pd" />));
    expect(screen.getByText("Data")).toBeInTheDocument();
    expect(screen.getByTestId("pd-calendar")).toBeInTheDocument();
    rerender(
      withUi(
        <TableFilterContext.Provider value={panel(false)}>
          <PanelRangeField field={day} value={{}} onChange={vi.fn()} testId="pd" />
        </TableFilterContext.Provider>,
      ),
    );
    await waitFor(() => expect(screen.queryByTestId("pd-calendar")).toBeNull());
    expect(screen.getByTestId("pd-min")).toBeInTheDocument();
  });
});

describe("the popover's parts (native)", () => {
  it("are blocks, not inline", () => {
    expect((RangeBounds as InlineLevel).inlineLevel).toBe(false);
    expect((RangePresets as InlineLevel).inlineLevel).toBe(false);
    expect((DayRangeCalendar as InlineLevel).inlineLevel).toBe(false);
  });
});
