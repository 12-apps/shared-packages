import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";

import type { InlineLevel } from "../../../../platform/inline-level";
import { UiProvider } from "../../../../provider/UiProvider.native";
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

function withUi(children: React.ReactNode): React.JSX.Element {
  return (
    <UiProvider>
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

  it("says an inverted window matches nothing, in the danger ink on the pill too", () => {
    render(withUi(<Host field={total} initial={{ min: 90, max: 10 }} onChange={vi.fn()} />));
    const label = screen.getByTestId("pedidos-range-total-label");
    render(withUi(<Host field={total} initial={{ min: 10, max: 90 }} onChange={vi.fn()} />));
    const fine = screen.getAllByTestId("pedidos-range-total-label")[1] as HTMLElement;
    expect(getComputedStyle(label).color).not.toBe(getComputedStyle(fine).color);
    press(screen.getAllByTestId("pedidos-range-total")[0] as HTMLElement);
    expect(screen.getByTestId("pedidos-range-total-inverted")).toHaveTextContent(
      PT_BR_DATA_VIEWS_COPY.filters.rangeInvalid,
    );
    expect(screen.getByTestId("pedidos-range-total-inverted")).toHaveAttribute("role", "alert");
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
