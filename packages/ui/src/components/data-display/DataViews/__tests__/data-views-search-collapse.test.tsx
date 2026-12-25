/**
 * A pending search survives the bar collapsing its box to the magnifier (FUT-9118).
 *
 * The overflow ladder can collapse the search on any re-measure, a chip press
 * among them. Swapping the box for the magnifier unmounted the box, and its
 * debounce timer went with it: the term typed in the last 350ms was never
 * committed and was gone when the box opened again.
 */
import { act, fireEvent, render, screen } from "./test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InlineFilterControls } from "../data-views-inline-bar";
import { SEARCH_DEBOUNCE_MS } from "../data-views-search-draft";

type Row = Record<string, unknown>;

const SPLIT = {
  inline: [],
  overflow: [],
  compactControls: false,
  counterHidden: false,
  searchCollapsed: false,
  clearAllHidden: false,
  searchTakeover: false,
  barRef: { current: null },
};

function Bar({ collapsed, onSearchChange }: { collapsed: boolean; onSearchChange: (value: string) => void }) {
  return (
    <InlineFilterControls<Row>
      split={{ ...SPLIT, searchCollapsed: collapsed }}
      testIdPrefix="grid"
      search=""
      pills={{}}
      ranges={{}}
      onSearchChange={onSearchChange}
      onTogglePill={vi.fn()}
      onChangeRange={vi.fn()}
      onClearField={vi.fn()}
      onClearAll={vi.fn()}
      activeFilterCount={0}
    />
  );
}

describe("InlineFilterControls: the search collapsing mid-debounce", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("still commits the term typed just before the box became the magnifier", () => {
    const onSearchChange = vi.fn();
    const { rerender } = render(<Bar collapsed={false} onSearchChange={onSearchChange} />);

    fireEvent.change(screen.getByTestId("grid-search-all"), { target: { value: "Castanha" } });
    rerender(<Bar collapsed onSearchChange={onSearchChange} />);
    expect(screen.getByTestId("grid-search-all-collapsed")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    });
    expect(onSearchChange).toHaveBeenCalledWith("Castanha");
  });

  it("gives the box back with the term still in it", () => {
    const onSearchChange = vi.fn();
    const { rerender } = render(<Bar collapsed={false} onSearchChange={onSearchChange} />);

    fireEvent.change(screen.getByTestId("grid-search-all"), { target: { value: "Caju" } });
    rerender(<Bar collapsed onSearchChange={onSearchChange} />);
    rerender(<Bar collapsed={false} onSearchChange={onSearchChange} />);

    expect(screen.getByTestId("grid-search-all")).toHaveValue("Caju");
  });
});
