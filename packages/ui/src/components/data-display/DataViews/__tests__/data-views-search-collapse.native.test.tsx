import { act, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { InlineFilterControls } from "../data-views-inline-bar.native";
import type { OverflowSplit } from "../data-views-overflow.native";
import { SEARCH_DEBOUNCE_MS } from "../data-views-search-draft";

/**
 * FUT-9118: the native bar's search collapsing to its magnifier mid-debounce
 * keeps the pending term, as the web's does. The overflow ladder can collapse
 * it on a re-measure (a chip press among them); swapping the box for the
 * magnifier unmounted it and its timer, so the term was never committed.
 */

type Row = Record<string, unknown>;

const measure = { ref: { current: null }, onLayout: () => undefined };

function split(searchCollapsed: boolean): OverflowSplit<Row> {
  return {
    inline: [],
    overflow: [],
    compactControls: false,
    counterHidden: false,
    searchCollapsed,
    clearAllHidden: false,
    searchTakeover: false,
    measureProps: measure,
    stripMeasureProps: measure,
    searchMeasureProps: measure,
    counterMeasureProps: measure,
  };
}

function Bar({ collapsed, onSearchChange }: { collapsed: boolean; onSearchChange: (value: string) => void }) {
  return (
    <UiProvider>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        <InlineFilterControls
          testIdPrefix="pedidos"
          search=""
          pills={{}}
          ranges={{}}
          onSearchChange={onSearchChange}
          onTogglePill={vi.fn()}
          onChangeRange={vi.fn()}
          onClearField={vi.fn()}
          onClearAll={vi.fn()}
          activeFilterCount={0}
          split={split(collapsed)}
        />
      </DataViewsCopyProvider>
    </UiProvider>
  );
}

describe("InlineFilterControls (native): the search collapsing mid-debounce", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("still commits the term typed just before the box became the magnifier", () => {
    const onSearchChange = vi.fn();
    const { rerender } = render(<Bar collapsed={false} onSearchChange={onSearchChange} />);

    fireEvent.change(screen.getByTestId("pedidos-search-all"), { target: { value: "Castanha" } });
    rerender(<Bar collapsed onSearchChange={onSearchChange} />);
    expect(screen.getByTestId("pedidos-search-all-collapsed")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    });
    expect(onSearchChange).toHaveBeenCalledWith("Castanha");
  });

  it("gives the box back with the term still in it", () => {
    const onSearchChange = vi.fn();
    const { rerender } = render(<Bar collapsed={false} onSearchChange={onSearchChange} />);

    fireEvent.change(screen.getByTestId("pedidos-search-all"), { target: { value: "Caju" } });
    rerender(<Bar collapsed onSearchChange={onSearchChange} />);
    rerender(<Bar collapsed={false} onSearchChange={onSearchChange} />);

    expect(screen.getByTestId("pedidos-search-all")).toHaveValue("Caju");
  });
});
