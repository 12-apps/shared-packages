import { cleanup, render, screen } from "@testing-library/react";
import * as React from "react";
import type { View } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { InlineFilterControls } from "../data-views-inline-bar.native";
import type { OverflowField, OverflowSplit } from "../data-views-overflow.native";
import { toOverflowFields } from "../data-views-overflow-fields";
import type { FilterFieldConfig } from "../data-views-types";

/**
 * FUT-9170: the native bar measures the controls after the search box as ONE
 * group, so the ladder prices what they drew (`OverflowSplit.controlsMeasureProps`).
 * The group wraps exactly those controls, never the box, and it is mounted only
 * around a control: an empty group is still a child of the row, and the row's
 * gap would draw 8 px after a search-only bar's box.
 */
type Row = { canal: string; status: string };
const canal: FilterFieldConfig<Row> = { id: "canal", label: "Canal", options: [{ value: "loja", label: "Loja" }] };
const status: FilterFieldConfig<Row> = { id: "status", label: "Status", options: [{ value: "pago", label: "Pago" }] };
const fields = toOverflowFields([canal, status], []);
const byId = (id: string): OverflowField<Row>[] => fields.filter((field) => field.id === id);

const noop = { ref: { current: null }, onLayout: () => undefined };

function split(controls: React.RefObject<View | null>, overrides: Partial<OverflowSplit<Row>>): OverflowSplit<Row> {
  return {
    inline: byId("canal"),
    overflow: byId("status"),
    compactControls: false,
    counterHidden: false,
    searchCollapsed: false,
    clearAllHidden: false,
    searchTakeover: false,
    measureProps: noop,
    stripMeasureProps: noop,
    searchMeasureProps: noop,
    counterMeasureProps: noop,
    controlsMeasureProps: { ref: controls, onLayout: vi.fn() },
    ...overrides,
  };
}

function renderBar(overrides: Partial<OverflowSplit<Row>>, activeFilterCount = 0): React.RefObject<View | null> {
  const controls = React.createRef<View | null>();
  render(
    <UiProvider>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        <InlineFilterControls
          testIdPrefix="pedidos"
          search=""
          pills={{}}
          ranges={{}}
          onSearchChange={vi.fn()}
          onTogglePill={vi.fn()}
          onChangeRange={vi.fn()}
          onClearField={vi.fn()}
          onClearAll={vi.fn()}
          activeFilterCount={activeFilterCount}
          split={split(controls, overrides)}
        />
      </DataViewsCopyProvider>
    </UiProvider>,
  );
  return controls;
}

/** The measured group as a DOM node, or `null` when the bar mounted none. */
function group(controls: React.RefObject<View | null>): HTMLElement | null {
  return controls.current as unknown as HTMLElement | null;
}

describe("InlineFilterControls (native): the controls after the box are measured as one group (FUT-9170)", () => {
  afterEach(cleanup);

  it("hands the group's measure props to the element wrapping the filters, Mais and Limpar, not the box", () => {
    const controls = renderBar({}, 1);
    const measured = group(controls);
    expect(measured).not.toBeNull();
    expect(measured?.contains(screen.getByTestId("pedidos-filter-canal"))).toBe(true);
    expect(measured?.contains(screen.getByTestId("pedidos-more-filters"))).toBe(true);
    expect(measured?.contains(screen.getByTestId("pedidos-clear-all"))).toBe(true);
    expect(measured?.contains(screen.getByTestId("pedidos-search-all"))).toBe(false);
  });

  it("mounts no group on a search-only bar, so the box is the row's only child", () => {
    const controls = renderBar({ inline: [], overflow: [] });
    expect(group(controls)).toBeNull();
    expect(screen.getByTestId("pedidos-inline-filters").children).toHaveLength(1);
  });

  it("mounts the group on a search-only bar once a keyword brings Limpar", () => {
    const controls = renderBar({ inline: [], overflow: [] }, 1);
    expect(group(controls)?.contains(screen.getByTestId("pedidos-clear-all"))).toBe(true);
  });
});
