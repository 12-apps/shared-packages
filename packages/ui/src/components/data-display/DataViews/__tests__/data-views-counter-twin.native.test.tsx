import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, onTestFinished } from "vitest";

import { layOut } from "../../../../platform/__tests__/laid-out";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { memoryStorage } from "../../../utility/Storage/Storage.base";
import { StorageProvider } from "../../../utility/Storage/Storage.native";
import { DataViewsCopyProvider, DataViewsTableBase } from "../index.native";
import type { DataViewColumn, FilterFieldConfig, RangeFieldConfig } from "../data-views-types";

/**
 * FUT-9078: the counter text is measured where the toolbar draws it, and by an
 * invisible twin while the ladder hides it, so the counter rungs are priced at
 * the text on screen now ("13 de 20" once a chip is pressed, not the idle
 * "20 de 20"). This file renders the whole path, grid-parts to `ShellToolbar`
 * to `GridToolbar` to `Counter`; the pricing itself is pinned in
 * `data-views-overflow-pressed-chip.native.test`. The bar is the
 * `QuickFiltersSticky` story's, drawn with that story's measured widths.
 */
interface Row extends Record<string, unknown> {
  id: string;
  pagamento: string;
}

const OPTIONS = [
  { value: "Pendente", label: "Pendente" },
  { value: "Pago", label: "Pago" },
];
const FIELDS: FilterFieldConfig<Row>[] = [
  { id: "pagamento", label: "Pagamento", options: OPTIONS },
  { id: "situacao", label: "Situação", options: OPTIONS, inMore: true },
  { id: "metodo", label: "Método", options: OPTIONS, inMore: true },
  { id: "cliente", label: "Cliente", options: OPTIONS, inMore: true },
];
const RANGES = [
  { id: "data", label: "Data", kind: "day", accessor: () => "" },
  { id: "valor", label: "Valor", kind: "number", accessor: () => 0 },
] as RangeFieldConfig<Row>[];
const QUICK = [{ id: "pendente", label: "Pagamento pendente", fieldId: "pagamento", value: "Pendente", count: 4 }];
const COLUMNS: DataViewColumn<Row>[] = [{ id: "pagamento", header: "Pagamento", accessor: "pagamento" }];
/** 20 pedidos, 13 of them pending: the counter reads "20 de 20", then "13 de 20" once the chip is pressed. */
const ROWS: Row[] = Array.from({ length: 20 }, (_, at) => ({ id: String(at), pagamento: at < 13 ? "Pendente" : "Pago" }));
const PREFIX = "pedidos";

/**
 * The story's drawn widths (native storybook, FUT-9078 round 4): the search
 * box draws 300; beside the leading strip the bar draws 149 with icons only
 * and no counter, 114 more with the labels on, and the counter text plus its
 * divider and gaps (19) when the counter shows. The counter text is 53 px
 * reading "20 de 20" and 50 px reading "13 de 20".
 */
const SEARCH = 300;
const COMPACT_REST = 149;
const LABELS = 114;
const COUNTER_GAPS = 19;
const counterText = (reading: string): number => (reading.startsWith("20 ") ? 53 : 50);

const byTestId = (id: string): HTMLElement | null => document.querySelector(`[data-testid="${id}"]`);
const childTestId = (node: HTMLElement): string | undefined => (node.firstElementChild as HTMLElement | null)?.dataset.testid;

/** What the controls beside the strip draw, for the rung the toolbar shows now. */
function restOnScreen(): number {
  const labelled = byTestId(`${PREFIX}-display-trigger`)?.textContent?.includes(PT_BR_DATA_VIEWS_COPY.display.trigger);
  const counter = byTestId(`${PREFIX}-counter`);
  return COMPACT_REST + (labelled ? LABELS : 0) + (counter ? counterText(counter.textContent ?? "") + COUNTER_GAPS : 0);
}

/** The width a measured box draws at a `viewport`-wide window; 0 for a box the ladder does not measure. */
function drawnWidth(node: HTMLElement, viewport: number): number {
  const row = viewport - 48;
  if (node.parentElement?.parentElement?.dataset.testid === `${PREFIX}-toolbar`) return row;
  if (node.dataset.testid === "content-toolbar-leading") return row - restOnScreen();
  const inBar = node.parentElement?.dataset.testid === `${PREFIX}-inline-filters`;
  if (inBar && node.querySelectorAll(`[data-testid="${PREFIX}-search-all"]`).length > 0) return SEARCH;
  const child = childTestId(node);
  if (child === `${PREFIX}-counter` || child === `${PREFIX}-counter-measure`) {
    return counterText(node.textContent ?? "");
  }
  return 0;
}

/** Renders the story's bar at `viewport` px, its layout settled; `settle` settles it again after a change. */
async function renderAt(viewport: number, { showCounter = true } = {}): Promise<{ settle: () => Promise<void> }> {
  const jsdomOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
  const layout = layOut({ width: viewport, height: 900 }, { width: viewport, height: 40 });
  onTestFinished(() => {
    layout.undo();
    if (jsdomOffsetWidth) Object.defineProperty(HTMLElement.prototype, "offsetWidth", jsdomOffsetWidth);
  });
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return drawnWidth(this, viewport);
    },
  });
  render(
    <UiProvider>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
        <StorageProvider binding={memoryStorage()}>
          <DataViewsTableBase<Row>
            rows={ROWS}
            columns={COLUMNS}
            fields={FIELDS}
            rangeFields={RANGES}
            quickFilters={QUICK}
            inlineFilters
            showCounter={showCounter}
            exportConfig={{ onExport: () => undefined }}
            views={[]}
            persistence={{
              create: async () => ({ ok: true as const }),
              update: async () => ({ ok: true as const }),
              remove: async () => ({ ok: true as const }),
            }}
            router={{ syncViewParam: () => undefined, refresh: () => undefined }}
            getRowId={(row) => row.id}
            dataTestId={PREFIX}
            testIdPrefix={PREFIX}
          />
        </StorageProvider>
      </DataViewsCopyProvider>
    </UiProvider>,
  );
  // Each pass tells the ladder what the rung on screen draws; six reach a rung that stops moving.
  const settle = async (): Promise<void> => {
    for (let pass = 0; pass < 6; pass += 1) await layout.settle();
  };
  await settle();
  return { settle };
}

/** Presses "Pagamento pendente" on the bar and lets the layout settle. */
async function pressChip(settle: () => Promise<void>): Promise<void> {
  const chip = screen.getByTestId(`${PREFIX}-quick-pendente`);
  fireEvent.click(chip);
  await settle();
}

afterEach(cleanup);

describe("native DataViews: the counter twin the overflow ladder measures (FUT-9078)", () => {
  it("draws the counter while it shows, and its twin instead while the ladder hides it", async () => {
    const { settle } = await renderAt(620);
    expect(screen.getByTestId(`${PREFIX}-counter`)).toHaveTextContent("20 de 20");
    expect(screen.queryAllByTestId(`${PREFIX}-counter-measure`)).toHaveLength(0);
    await pressChip(settle);
    expect(screen.getByTestId(`${PREFIX}-quick-pendente`)).toHaveAttribute("aria-pressed", "true");
    // The rung hides the counter that was drawn above; its twin reads the text it would show.
    await waitFor(() => expect(screen.queryByTestId(`${PREFIX}-counter`)).toBeNull());
    expect(screen.getByTestId(`${PREFIX}-counter-measure`)).toHaveTextContent("13 de 20");
  });

  it("measures no counter and draws no twin when the host turns the counter off", async () => {
    const { settle } = await renderAt(620, { showCounter: false });
    await pressChip(settle);
    expect(screen.getByTestId(`${PREFIX}-clear-all`)).toBeTruthy();
    expect(screen.queryAllByTestId(`${PREFIX}-counter`)).toHaveLength(0);
    expect(screen.queryAllByTestId(`${PREFIX}-counter-measure`)).toHaveLength(0);
  });

  it.each([668, 670])("at %i px the chip pressed on the bar keeps Limpar and the counter", async (viewport) => {
    const { settle } = await renderAt(viewport);
    await pressChip(settle);
    expect(screen.getByTestId(`${PREFIX}-quick-pendente`)).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId(`${PREFIX}-clear-all`)).toBeTruthy();
    expect(screen.getByTestId(`${PREFIX}-counter`)).toHaveTextContent("13 de 20");
  });
});
