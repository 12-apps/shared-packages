import { render, screen, waitFor, within } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, onTestFinished } from "vitest";

import { layOut } from "../../../../platform/__tests__/laid-out";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { memoryStorage } from "../../../utility/Storage/Storage.base";
import { StorageProvider } from "../../../utility/Storage/Storage.native";
import { DataViewsCopyProvider, DataViewsTableBase } from "../index.native";
import type { DataViewColumn, FilterFieldConfig } from "../data-views-types";

/**
 * FUT-7943 F11: the overflow ladder measures the toolbar's controls row INSIDE
 * the band's horizontal padding, as the web's `barRef` reads its content box.
 * Measuring the padded band handed the ladder 32 px the controls never had, and
 * at 320 the last control kept on the bar was cut off.
 */

interface Row extends Record<string, unknown> {
  id: string;
  pedido: string;
}

const SITUACAO: FilterFieldConfig<Row> = {
  id: "situacao",
  label: "Situação",
  options: [{ value: "aberta", label: "Aberta" }],
};

const COLUMNS: DataViewColumn<Row>[] = [{ id: "pedido", header: "Comanda", accessor: "pedido" }];

const px = (value: string): number => Number.parseFloat(value) || 0;

/** What a box's ancestors take from its width: their horizontal padding and borders. */
function insetAbove(node: HTMLElement): number {
  const ancestors: HTMLElement[] = [];
  for (let up = node.parentElement; up; up = up.parentElement) ancestors.push(up);
  return ancestors.reduce((inset, up) => {
    const style = getComputedStyle(up);
    return inset + px(style.paddingLeft) + px(style.paddingRight) + px(style.borderLeftWidth) + px(style.borderRightWidth);
  }, 0);
}

/**
 * The leading strip and the keyword box, which jsdom would draw as wide as the
 * row: they report no width, so the ladder prices them by its estimate — what
 * this file pins is the ROW's measure (the drawn ones: `data-views-overflow.native.test`).
 */
function drawsUnmeasured(node: HTMLElement): boolean {
  return node.dataset.testid === "content-toolbar-leading" || node.parentElement?.dataset.testid === "comandas-inline-filters";
}

/**
 * jsdom lays nothing out: here every box is the window's width less what its
 * ancestors' padding takes, so a padded band and the row inside it differ.
 */
async function renderAt(width: number): Promise<HTMLElement> {
  // jsdom's own `offsetWidth`, put back once the test ends: `undo` only
  // deletes what `layOut` defined, and this test redefines it again below.
  const jsdomOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
  const layout = layOut({ width, height: 640 }, { width, height: 40 });
  onTestFinished(() => {
    layout.undo();
    if (jsdomOffsetWidth) Object.defineProperty(HTMLElement.prototype, "offsetWidth", jsdomOffsetWidth);
  });
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return drawsUnmeasured(this) ? 0 : width - insetAbove(this);
    },
  });
  render(
    <UiProvider>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        <StorageProvider binding={memoryStorage()}>
          <DataViewsTableBase<Row>
            rows={[{ id: "1", pedido: "Comanda 1" }]}
            columns={COLUMNS}
            fields={[SITUACAO]}
            inlineFilters
            views={[]}
            persistence={{
              create: async () => ({ ok: true as const }),
              update: async () => ({ ok: true as const }),
              remove: async () => ({ ok: true as const }),
            }}
            router={{ syncViewParam: () => undefined, refresh: () => undefined }}
            getRowId={(row) => row.id}
            dataTestId="comandas"
            testIdPrefix="comandas"
          />
        </StorageProvider>
      </DataViewsCopyProvider>
    </UiProvider>,
  );
  await layout.settle();
  await layout.settle();
  return screen.getByTestId("comandas-toolbar");
}

describe("native DataViews toolbar: what the overflow ladder measures", () => {
  it("sheds the filter into Mais at 320, where the padded band leaves the row 288", async () => {
    const toolbar = await renderAt(320);
    await waitFor(() => expect(within(toolbar).queryByTestId("comandas-filter-situacao")).toBeNull());
    expect(within(toolbar).getByTestId("comandas-more-badge")).toBeTruthy();
  });

  it("keeps the filter on the bar once the row itself has the room (352 less the padding)", async () => {
    const toolbar = await renderAt(352);
    expect(within(toolbar).getByTestId("comandas-filter-situacao")).toBeTruthy();
  });
});
