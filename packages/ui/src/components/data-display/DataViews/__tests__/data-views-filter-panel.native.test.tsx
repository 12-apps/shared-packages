import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";

import type { InlineLevel } from "../../../../platform/inline-level";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { PT_BR_TABLE_FILTER_COPY } from "../../../../pt-BR";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { TableFilter } from "../../../layout/TableFilter/index.native";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { FilterDialog, GridFilterPanel, type GridFilterPanelProps } from "../data-views-filter-panel.native";
import type { FilterFieldConfig, RangeFieldConfig } from "../data-views-types";

/** FUT-7820: the native filter panel and its narrow-screen dialog. */

type Row = { canal: string; produto: string; total: number };
const copy = PT_BR_DATA_VIEWS_COPY;

const canal: FilterFieldConfig<Row> = {
  id: "canal",
  label: "Canal",
  options: [
    { value: "loja", label: "Loja" },
    { value: "ifood", label: "iFood" },
  ],
};
const produto: FilterFieldConfig<Row> = {
  id: "produto",
  label: "Produto",
  control: "multiselect",
  options: [{ value: "cafe", label: "Café" }],
};
const total: RangeFieldConfig<Row> = { id: "total", label: "Valor", accessor: (row) => row.total, unit: "R$" };

function props(overrides: Partial<GridFilterPanelProps<Row>> = {}): GridFilterPanelProps<Row> {
  return {
    testIdPrefix: "pedidos",
    search: "",
    fields: [canal, produto],
    rangeFields: [total],
    pills: {},
    ranges: {},
    onSearchChange: vi.fn(),
    onTogglePill: vi.fn(),
    onChangeRange: vi.fn(),
    onClearField: vi.fn(),
    onClearAll: vi.fn(),
    ...overrides,
  };
}

function withUi(node: React.ReactNode): React.JSX.Element {
  return (
    <UiProvider>
      <DataViewsCopyProvider copy={copy}>{node}</DataViewsCopyProvider>
    </UiProvider>
  );
}

function Panel(overrides: Partial<GridFilterPanelProps<Row>>): React.JSX.Element {
  return withUi(
    <TableFilter open onOpenChange={() => undefined} copy={PT_BR_TABLE_FILTER_COPY}>
      <GridFilterPanel {...props(overrides)} />
    </TableFilter>,
  );
}

function Dialog({ onClose = vi.fn(), ...overrides }: Partial<GridFilterPanelProps<Row>> & { onClose?: () => void }): React.JSX.Element {
  // As on the web (`data-views-grid-parts`), the host draws it inside its `TableFilter` root, whose panel is closed.
  return withUi(
    <TableFilter open={false} onOpenChange={() => undefined} copy={PT_BR_TABLE_FILTER_COPY}>
      <FilterDialog open onClose={onClose} {...props(overrides)} />
    </TableFilter>,
  );
}

const typeInto = (testId: string, text: string): void => {
  fireEvent.change(screen.getByTestId(testId), { target: { value: text } });
};

describe("GridFilterPanel (native)", () => {
  it("draws the keyword, a checkbox list for a plain facet, the stacked pill for a multi-select, and each range", async () => {
    render(<Panel />);
    expect(screen.getByTestId("pedidos-search-all")).toBeInTheDocument();
    expect(screen.getByText(copy.filters.panelTitle)).toBeInTheDocument();
    expect(screen.getByTestId("pedidos-filter-canal-loja")).toBeInTheDocument();
    expect(screen.getByTestId("pedidos-filter-produto")).toBeInTheDocument();
    expect(screen.getByTestId("pedidos-range-total-min")).toBeInTheDocument();
    // The multi-select is the stacked pill, not a checkbox list of its options.
    await waitFor(() => expect(screen.queryByTestId("pedidos-filter-produto-cafe")).toBeNull());
  });

  it("sends a ticked checkbox as one toggle of that field's value", () => {
    const onTogglePill = vi.fn();
    render(<Panel onTogglePill={onTogglePill} pills={{ canal: ["ifood"] }} />);
    fireEvent.click(screen.getByTestId("pedidos-filter-canal-loja"));
    expect(onTogglePill).toHaveBeenCalledWith("canal", "loja", true);
  });

  it("draws no keyword when the host owns the search, and no section with nothing to filter by", async () => {
    render(<Panel hideSearch fields={[]} rangeFields={[]} />);
    expect(screen.getByTestId("pedidos-clear-filters")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByTestId("pedidos-search-all")).toBeNull();
      expect(screen.queryByText(copy.filters.panelTitle)).toBeNull();
    });
  });

  it("clears every filter from its own link", () => {
    const onClearAll = vi.fn();
    render(<Panel onClearAll={onClearAll} />);
    fireEvent.click(screen.getByTestId("pedidos-clear-filters"));
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });

  it("drops a half-typed keyword and range bound when the host bumps clearKey on a clear-all", async () => {
    const { rerender } = render(<Panel clearKey={0} />);
    typeInto("pedidos-search-all", "café");
    typeInto("pedidos-range-total-min", "10");
    await waitFor(() => {
      expect(screen.getByTestId("pedidos-search-all")).toHaveValue("café");
      expect(screen.getByTestId("pedidos-range-total-min")).toHaveValue("10");
    });
    rerender(<Panel clearKey={1} />);
    await waitFor(() => {
      expect(screen.getByTestId("pedidos-search-all")).toHaveValue("");
      expect(screen.getByTestId("pedidos-range-total-min")).toHaveValue("");
    });
  });

  it("is a block-level component", () => {
    expect((GridFilterPanel as InlineLevel).inlineLevel).toBe(false);
  });
});

describe("FilterDialog (native)", () => {
  it("opens the same controls in a modal titled Filtros, and its header's close closes it", () => {
    const onClose = vi.fn();
    render(<Dialog onClose={onClose} />);
    const dialog = screen.getByTestId("pedidos-filter-dialog");
    // The header's title, and the section's.
    expect(within(dialog).getAllByText(copy.filters.panelTitle)).toHaveLength(2);
    expect(within(dialog).getByTestId("pedidos-filter-canal-loja")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("pedidos-filter-dialog-close-button"));
    expect(onClose).toHaveBeenCalled();
  });

  it("drops a half-typed keyword and range bound on a clear-all, not just the committed filters", async () => {
    const onClearAll = vi.fn();
    const { rerender } = render(<Dialog onClearAll={onClearAll} clearKey={0} />);
    typeInto("pedidos-search-all", "café");
    typeInto("pedidos-range-total-min", "10");
    await waitFor(() => {
      expect(screen.getByTestId("pedidos-search-all")).toHaveValue("café");
      expect(screen.getByTestId("pedidos-range-total-min")).toHaveValue("10");
    });
    fireEvent.click(screen.getByTestId("pedidos-clear-filters"));
    expect(onClearAll).toHaveBeenCalledTimes(1);
    // The host bumps `clearKey` as it clears.
    rerender(<Dialog onClearAll={onClearAll} clearKey={1} />);
    await waitFor(() => {
      expect(screen.getByTestId("pedidos-search-all")).toHaveValue("");
      expect(screen.getByTestId("pedidos-range-total-min")).toHaveValue("");
    });
  });

  it("gives Limpar todos os filtros a finger-sized target of at least 40px", () => {
    render(<Dialog />);
    const target = screen.getByTestId("pedidos-clear-filters");
    expect(Number.parseFloat(getComputedStyle(target).minHeight)).toBeGreaterThanOrEqual(40);
  });

  it("is a block-level component", () => {
    expect((FilterDialog as InlineLevel).inlineLevel).toBe(false);
  });
});
