import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";

import type { InlineLevel } from "../../../../platform/inline-level";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { InlineFilterControls } from "../data-views-inline-bar.native";
import type { OverflowField, OverflowSplit } from "../data-views-overflow.native";
import { toOverflowFields } from "../data-views-overflow-fields";
import type { FilterFieldConfig, QuickFilterConfig, RangeFieldConfig, RangeValue } from "../data-views-types";

/** FUT-7820: the native inline filter bar — what it draws for each rung of the split, and what it wires. */

type Row = { status: string; canal: string; mesa: string; total: number };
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
  ],
};
const total: RangeFieldConfig<Row> = { id: "total", label: "Valor", accessor: (row) => row.total, unit: "R$" };
const mesa: FilterFieldConfig<Row> = { id: "mesa", label: "Mesa", options: [{ value: "balcao", label: "Balcão" }] };
/** Drives `mesa`, which the chip stands in for on the bar. */
const urgent: QuickFilterConfig = { id: "urgent", label: "No balcão", fieldId: "mesa", value: "balcao" };

/** Quick chip, Canal and Valor fit; Status goes behind "Mais". */
const fields = toOverflowFields([canal, status, mesa], [total], [urgent]);
const byId = (id: string): OverflowField<Row>[] => fields.filter((field) => field.id === id);

function split(overrides: Partial<OverflowSplit<Row>> = {}): OverflowSplit<Row> {
  return {
    inline: [...byId("quick:urgent"), ...byId("canal"), ...byId("total")],
    overflow: byId("status"),
    compactControls: false,
    counterHidden: false,
    searchCollapsed: false,
    clearAllHidden: false,
    searchTakeover: false,
    measureProps: { ref: { current: null }, onLayout: () => undefined },
    stripMeasureProps: { ref: { current: null }, onLayout: () => undefined },
    searchMeasureProps: { ref: { current: null }, onLayout: () => undefined },
    counterMeasureProps: { ref: { current: null }, onLayout: () => undefined },
    ...overrides,
  };
}

interface HostProps {
  layout?: Partial<OverflowSplit<Row>>;
  activeFilterCount?: number;
  search?: string;
  hideSearch?: boolean;
  pills?: Record<string, string[]>;
  ranges?: Record<string, RangeValue>;
  onToggleQuick?: (quick: QuickFilterConfig) => void;
  onClearAll?: () => void;
  onControlOpenChange?: (open: boolean) => void;
  clearKey?: number;
}

function Host({
  layout,
  activeFilterCount = 0,
  search = "",
  hideSearch,
  pills = {},
  ranges = {},
  onToggleQuick,
  onClearAll = vi.fn(),
  onControlOpenChange,
  clearKey,
}: HostProps): React.JSX.Element {
  return (
    <UiProvider>
      <DataViewsCopyProvider copy={copy}>
        <InlineFilterControls
          testIdPrefix="pedidos"
          search={search}
          hideSearch={hideSearch}
          pills={pills}
          ranges={ranges}
          onSearchChange={vi.fn()}
          onTogglePill={vi.fn()}
          onChangeRange={vi.fn()}
          onClearField={vi.fn()}
          onClearAll={onClearAll}
          onToggleQuick={onToggleQuick}
          onControlOpenChange={onControlOpenChange}
          activeFilterCount={activeFilterCount}
          split={split(layout)}
          clearKey={clearKey}
        />
      </DataViewsCopyProvider>
    </UiProvider>
  );
}

const bar = (): HTMLElement => screen.getByTestId("pedidos-inline-filters");

describe("InlineFilterControls (native)", () => {
  it("draws the search, each field that fits in its own control, then Mais and Limpar, in that order", async () => {
    render(<Host activeFilterCount={1} pills={{ canal: ["loja"] }} />);
    const order = [
      "pedidos-search-all",
      "pedidos-quick-urgent",
      "pedidos-filter-canal",
      "pedidos-range-total",
      "pedidos-more-filters",
      "pedidos-clear-all",
    ].map((id) => within(bar()).getByTestId(id));
    for (let index = 1; index < order.length; index += 1) {
      const before = order[index - 1];
      const after = order[index];
      if (!before || !after) throw new Error("missing control");
      expect(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    // Status had no room: it is behind "Mais", not on the bar.
    await waitFor(() => expect(within(bar()).queryByTestId("pedidos-filter-status")).toBeNull());
  });

  it("shows Limpar only with a filter applied and the split keeping it, and it clears everything", async () => {
    const onClearAll = vi.fn();
    const { rerender } = render(<Host onClearAll={onClearAll} activeFilterCount={2} />);
    fireEvent.click(screen.getByTestId("pedidos-clear-all"));
    expect(onClearAll).toHaveBeenCalledTimes(1);
    rerender(<Host onClearAll={onClearAll} activeFilterCount={2} layout={{ clearAllHidden: true }} />);
    await waitFor(() => expect(screen.queryByTestId("pedidos-clear-all")).toBeNull());
    rerender(<Host onClearAll={onClearAll} activeFilterCount={0} />);
    expect(screen.getByTestId("pedidos-more-filters")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId("pedidos-clear-all")).toBeNull());
  });

  it("drops Limpar's and Mais's labels on the compact rung", async () => {
    render(<Host activeFilterCount={1} layout={{ compactControls: true }} />);
    expect(screen.getByTestId("pedidos-clear-all")).not.toHaveTextContent(copy.filters.clear);
    expect(screen.getByTestId("pedidos-more-filters")).not.toHaveTextContent(copy.filters.moreTriggerLabel);
  });

  it("collapses the search to a magnifier that opens the box beside the filters when there is room", async () => {
    render(<Host layout={{ searchCollapsed: true }} />);
    await waitFor(() => expect(screen.queryByTestId("pedidos-search-all")).toBeNull());
    fireEvent.click(screen.getByTestId("pedidos-search-all-collapsed"));
    expect(screen.getByTestId("pedidos-search-all")).toBeInTheDocument();
    expect(screen.getByTestId("pedidos-filter-canal")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId("pedidos-search-close")).toBeNull());
  });

  it("lets the opened box take the cluster when sharing would leave it unreadable, and its ✕ gives it back", async () => {
    render(<Host layout={{ searchCollapsed: true, searchTakeover: true }} />);
    fireEvent.click(screen.getByTestId("pedidos-search-all-collapsed"));
    expect(screen.getByTestId("pedidos-search-all")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId("pedidos-filter-canal")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId("pedidos-more-filters")).toBeNull());
    fireEvent.click(screen.getByTestId("pedidos-search-close"));
    expect(screen.getByTestId("pedidos-search-all-collapsed")).toBeInTheDocument();
    expect(screen.getByTestId("pedidos-filter-canal")).toBeInTheDocument();
  });

  it("draws no search at all when the host owns it", async () => {
    render(<Host hideSearch layout={{ searchCollapsed: true }} />);
    expect(screen.getByTestId("pedidos-filter-canal")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId("pedidos-search-all")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId("pedidos-search-all-collapsed")).toBeNull());
  });

  it("toggles a quick chip with its config", () => {
    const onToggleQuick = vi.fn();
    render(<Host onToggleQuick={onToggleQuick} />);
    fireEvent.click(screen.getByTestId("pedidos-quick-urgent"));
    expect(onToggleQuick).toHaveBeenCalledWith(urgent);
  });

  it("reports an inline control opening so the host can freeze the split", () => {
    const onControlOpenChange = vi.fn();
    render(<Host onControlOpenChange={onControlOpenChange} />);
    fireEvent.click(screen.getByTestId("pedidos-range-total"));
    expect(onControlOpenChange).toHaveBeenCalledWith(true);
  });

  it("hands clearKey to Mais, so a clear-all drops a half-typed bound behind it", async () => {
    const shed = { inline: [...byId("canal")], overflow: [...byId("status"), ...byId("total")] };
    const { rerender } = render(<Host layout={shed} clearKey={0} />);
    fireEvent.click(screen.getByTestId("pedidos-more-filters"));
    fireEvent.change(screen.getByTestId("pedidos-more-total-min"), { target: { value: "25" } });
    await waitFor(() => expect(screen.getByTestId("pedidos-more-total-min")).toHaveValue("25"));
    rerender(<Host layout={shed} clearKey={1} />);
    await waitFor(() => expect(screen.getByTestId("pedidos-more-total-min")).toHaveValue(""));
  });

  it("is an inline-level component", () => {
    expect((InlineFilterControls as InlineLevel).inlineLevel).toBe(true);
  });
});
