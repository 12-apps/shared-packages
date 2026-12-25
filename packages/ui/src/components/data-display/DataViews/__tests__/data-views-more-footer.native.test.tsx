import { fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { layOut } from "../../../../platform/__tests__/laid-out";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { POPOVER_BORDER, POPOVER_EDGE_GAP } from "../../Popover/Popover.metrics";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { MoreFilters } from "../data-views-more-filters.native";
import { toOverflowFields } from "../data-views-overflow-fields";
import type { FilterFieldConfig } from "../data-views-types";

/**
 * FUT-7943 R1 UI F12: the native "Mais" panel's "Limpar filtros" footer stays
 * under the fields' scroller, as the web's column pins it. The native paper
 * scrolls whatever it holds, so the panel is held to the paper's room: the
 * window less the paper's edge gap and border each side. Taller than that, the
 * panel scrolled in the paper whole and took its footer along.
 */

type Row = { status: string };

const status: FilterFieldConfig<Row> = {
  id: "status",
  label: "Status",
  options: [
    { value: "aberto", label: "Aberto" },
    { value: "pago", label: "Pago" },
  ],
};

/** A 390x844 phone: what the panel's room is read from. */
const WINDOW = { width: 390, height: 844 };

function renderOpen(): void {
  const layout = layOut(WINDOW, { width: 358, height: 400 });
  onTestFinished(() => layout.undo());
  render(
    <UiProvider>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        <MoreFilters
          fields={toOverflowFields([status], [], [])}
          pills={{ status: ["aberto"] }}
          ranges={{}}
          onTogglePill={vi.fn()}
          onChangeRange={vi.fn()}
          onClearAll={vi.fn()}
          anyApplied
          testIdPrefix="pedidos"
        />
      </DataViewsCopyProvider>
    </UiProvider>,
  );
  fireEvent.click(screen.getByTestId("pedidos-more-filters"));
}

/** The nearest box between `node` and `stop` that scrolls vertically, if any. */
function scrollerAbove(node: HTMLElement, stop: HTMLElement): HTMLElement | null {
  for (let up = node.parentElement; up && up !== stop; up = up.parentElement) {
    const overflow = getComputedStyle(up).overflowY || getComputedStyle(up).overflow;
    if (overflow === "auto" || overflow === "scroll") return up;
  }
  return null;
}

describe("native Mais panel: the footer stays out of the scroll", () => {
  it("holds the panel to the paper's room, so the paper never scrolls it", () => {
    renderOpen();
    const panel = screen.getByTestId("pedidos-more-panel");
    const room = WINDOW.height - 2 * (POPOVER_EDGE_GAP + POPOVER_BORDER.width);
    expect(getComputedStyle(panel).maxHeight).toBe(`${room}px`);
  });

  // A guard on the structure the fix relies on, not a proof of F12: the footer
  // already sat outside the fields' scroller before the fix, so this passes on
  // the pre-fix code too. The test above is the one that fails without it.
  it("draws the footer after the fields' scroller, not inside it", () => {
    renderOpen();
    const panel = screen.getByTestId("pedidos-more-panel");
    const footer = screen.getByTestId("pedidos-more-footer");
    expect(footer.parentElement).toBe(panel);
    expect(scrollerAbove(footer, panel)).toBeNull();
    expect(screen.getByTestId("pedidos-more-clear-all")).toBeInTheDocument();
  });
});
