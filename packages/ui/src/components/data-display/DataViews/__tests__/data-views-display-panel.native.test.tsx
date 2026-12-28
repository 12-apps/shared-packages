import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { layOut, type LaidOut } from "../../../../platform/__tests__/laid-out";
import type { InlineLevel } from "../../../../platform/inline-level";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import { UiProvider } from "../../../../provider/UiProvider.native";
import { createUiTheme } from "../../../../tokens/theme";
import { memoryStorage } from "../../../utility/Storage/Storage.base";
import { StorageProvider } from "../../../utility/Storage/Storage.native";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { TILE_ACTIVE_TINT } from "../data-views-display-tabs.native";
import {
  ColumnsTab,
  DataViewsDisplayPanel,
  type DisplayPanelView,
  SortTab,
  ViewActions,
  ViewFooter,
  ViewHeader,
  ViewsList,
} from "../data-views-core.native";
import { availableLayouts, densityTiles, directionLabels, displayTabs, moved } from "../data-views-display.core";
import { exportColumns, exportRequest, runExport } from "../data-views-export.core";
import { DataViewsLayoutProvider } from "../data-views-layout-context.native";
import type { SavedViewSummary } from "../data-views-types";
import type { DataViewsController } from "../use-data-views-state.core";

/** FUT-7938: the native "Exibir" panel — its tabs, the views drill-down and the save footer. */

type Row = { id: string; name: string };
const copy = PT_BR_DATA_VIEWS_COPY;

let layout: LaidOut;
beforeEach(() => {
  layout = layOut({ width: 390, height: 844 }, { width: 320, height: 400 });
});
afterEach(() => layout.undo());

function controller(overrides: Partial<DataViewsController<Row>> = {}): DataViewsController<Row> {
  return {
    resolvedSortFields: [
      { value: "name", label: "Nome" },
      { value: "total", label: "Total" },
    ],
    activeSortField: "name",
    activeSortOrder: "asc",
    hideableColumns: [
      { id: "name", label: "Nome" },
      { id: "total", label: "Total" },
      { id: "status", label: "Situação" },
    ],
    columnOrder: ["name", "total", "status"],
    state: { visibleColumns: ["name", "total"] },
    patch: vi.fn(),
    toggleColumn: vi.fn(),
    ...overrides,
  } as unknown as DataViewsController<Row>;
}

const saved = (id: string, extra: Partial<SavedViewSummary> = {}): SavedViewSummary =>
  ({
    id,
    name: `Visão ${id}`,
    description: null,
    state: {},
    shared: false,
    pinned: false,
    isDefault: false,
    isOwner: true,
    ...extra,
  }) as SavedViewSummary;

function viewOf(extra: Partial<DisplayPanelView> = {}): DisplayPanelView {
  return {
    activeViewName: "Visão a",
    dirty: true,
    onReset: vi.fn(),
    onUpdate: vi.fn(),
    onSaveAs: vi.fn(),
    nav: {
      views: [saved("a"), saved("b")],
      activeViewId: "a",
      onSelectView: vi.fn(),
      onEditView: vi.fn(),
      onPatchView: vi.fn(),
      onDeleteView: vi.fn(),
    },
    ...extra,
  };
}

type Mode = "light" | "dark";

function Host({
  children,
  canUseBoard = false,
  mode = "light",
}: {
  children: React.ReactNode;
  canUseBoard?: boolean;
  mode?: Mode;
}): React.JSX.Element {
  return (
    <UiProvider theme={{ mode }}>
      <DataViewsCopyProvider copy={copy}>
        <StorageProvider binding={memoryStorage()}>
          <DataViewsLayoutProvider canUseCards canUseBoard={canUseBoard}>
            {children}
          </DataViewsLayoutProvider>
        </StorageProvider>
      </DataViewsCopyProvider>
    </UiProvider>
  );
}

async function openPanel(
  c: DataViewsController<Row>,
  view?: DisplayPanelView,
  canUseBoard = false,
  mode: Mode = "light",
): Promise<void> {
  render(
    <Host canUseBoard={canUseBoard} mode={mode}>
      <DataViewsDisplayPanel c={c} view={view} testIdPrefix="lista" />
    </Host>,
  );
  fireEvent.click(screen.getByTestId("lista-display-trigger"));
  await waitFor(() => expect(screen.getByTestId("lista-display-panel")).toBeTruthy());
}

describe("DataViewsDisplayPanel (native)", () => {
  it("opens on the columns tab, named by the trigger, and is a run-level control", async () => {
    await openPanel(controller());
    expect(screen.getByTestId("lista-display-trigger")).toHaveAttribute("aria-label", copy.display.trigger);
    expect(screen.getByTestId("lista-display-tab-columns")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("lista-columns-count")).toHaveTextContent(copy.columns.visibleCount(2, 3));
    expect((DataViewsDisplayPanel as InlineLevel).inlineLevel).toBe(true);
  });

  it("toggles, moves, shows all and resets the columns through the controller", async () => {
    const c = controller();
    await openPanel(c);
    fireEvent.click(screen.getByTestId("lista-column-toggle-status"));
    expect(c.toggleColumn).toHaveBeenCalledWith("status", true);
    fireEvent.click(screen.getByLabelText(copy.columns.moveDown("Nome")));
    expect(c.patch).toHaveBeenCalledWith({ order: ["total", "name", "status"] });
    fireEvent.click(screen.getByTestId("lista-columns-show-all"));
    expect(c.patch).toHaveBeenCalledWith({ visibleColumns: ["name", "total", "status"] });
    fireEvent.click(screen.getByTestId("lista-columns-reset"));
    expect(c.patch).toHaveBeenCalledWith({ visibleColumns: ["name", "total", "status"], order: undefined });
  });

  it("sorts by a direction and by a field on the sort tab", async () => {
    const c = controller();
    await openPanel(c);
    fireEvent.click(screen.getByTestId("lista-display-tab-sort"));
    fireEvent.click(screen.getByTestId("lista-sort-dir-desc"));
    expect(c.patch).toHaveBeenCalledWith({ sortBy: [{ id: "name", dir: "desc" }] });
    fireEvent.click(screen.getByTestId("lista-sort-field-total"));
    expect(c.patch).toHaveBeenCalledWith({ sortBy: [{ id: "total", dir: "asc" }] });
  });

  it("offers the layouts and densities this table can render on the display tab", async () => {
    await openPanel(controller());
    fireEvent.click(screen.getByTestId("lista-display-tab-display"));
    expect(screen.getByTestId("lista-layout-table")).toBeTruthy();
    expect(screen.getByTestId("lista-layout-cards")).toBeTruthy();
    expect(screen.getAllByTestId(/^lista-layout-/)).toHaveLength(2);
    fireEvent.click(screen.getByTestId("lista-density-compact"));
    expect(screen.getByTestId("lista-density-compact")).toHaveAttribute("aria-pressed", "true");
  });

  it("replaces the body with the views, drills into one view's actions and back", async () => {
    const view = viewOf();
    await openPanel(controller(), view);
    fireEvent.click(screen.getByTestId("lista-display-view-toggle"));
    expect(screen.getByTestId("lista-views-list")).toBeTruthy();
    expect(screen.getByTestId("lista-display-tab-columns")).toHaveAttribute("aria-selected", "false");
    fireEvent.click(screen.getByTestId("lista-view-b"));
    expect(view.nav?.onSelectView).toHaveBeenCalledWith("b");
    fireEvent.click(screen.getByTestId("lista-view-b-menu"));
    fireEvent.click(screen.getByTestId("lista-view-action-pin"));
    expect(view.nav?.onPatchView).toHaveBeenCalledWith(view.nav?.views[1], { pinned: true });
    fireEvent.click(screen.getByTestId("lista-view-actions-back"));
    expect(screen.getByTestId("lista-views-list")).toBeTruthy();
    fireEvent.click(screen.getByTestId("lista-display-tab-sort"));
    await waitFor(() => expect(screen.queryByTestId("lista-views-list")).toBeNull());
  });

  it("saves over the applied view and closes; reset and save are off while clean", async () => {
    const view = viewOf();
    await openPanel(controller(), view);
    fireEvent.click(screen.getByTestId("lista-display-save"));
    expect(view.onUpdate).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId("lista-display-panel")).toBeNull());
  });

  it("disables reset and save on a clean view, and saves as new with no view applied", async () => {
    const clean = viewOf({ dirty: false, onUpdate: undefined });
    await openPanel(controller(), clean);
    expect(screen.getByTestId("lista-display-reset")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByTestId("lista-display-save")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByTestId("lista-display-save")).toHaveTextContent(copy.nav.save);
  });

  it("saves as a new view from the footer and closes the panel", async () => {
    const view = viewOf();
    await openPanel(controller(), view);
    fireEvent.click(screen.getByTestId("lista-display-save-as"));
    expect(view.onSaveAs).toHaveBeenCalledTimes(1);
    expect(view.onUpdate).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId("lista-display-panel")).toBeNull());
  });

  it("deletes a view and flips its default flag from its actions", async () => {
    const view = viewOf({ nav: { ...viewOf().nav!, views: [saved("a"), saved("b", { isDefault: true })] } });
    await openPanel(controller(), view);
    fireEvent.click(screen.getByTestId("lista-display-view-toggle"));
    fireEvent.click(screen.getByTestId("lista-view-a-menu"));
    fireEvent.click(screen.getByTestId("lista-view-action-default"));
    expect(view.nav?.onPatchView).toHaveBeenCalledWith(view.nav?.views[0], { isDefault: true });
    fireEvent.click(screen.getByTestId("lista-view-actions-back"));
    fireEvent.click(screen.getByTestId("lista-view-b-menu"));
    fireEvent.click(screen.getByTestId("lista-view-action-default"));
    expect(view.nav?.onPatchView).toHaveBeenCalledWith(view.nav?.views[1], { isDefault: false });
    fireEvent.click(screen.getByTestId("lista-view-action-delete"));
    expect(view.nav?.onDeleteView).toHaveBeenCalledWith(view.nav?.views[1]);
  });

  it("says how to save a view when there is none", async () => {
    const view = viewOf({ nav: { ...viewOf().nav!, views: [], activeViewId: null } });
    await openPanel(controller(), view);
    fireEvent.click(screen.getByTestId("lista-display-view-toggle"));
    expect(screen.getByTestId("lista-views-list")).toHaveTextContent(copy.nav.emptyHint);
  });

  it("keeps the hint out of a list that has views", async () => {
    await openPanel(controller(), viewOf());
    fireEvent.click(screen.getByTestId("lista-display-view-toggle"));
    expect(screen.getByTestId("lista-view-b")).toBeTruthy();
    expect(screen.getByTestId("lista-views-list")).not.toHaveTextContent(copy.nav.emptyHint);
  });

  it("says why there is no board only when this table cannot draw one", async () => {
    await openPanel(controller());
    fireEvent.click(screen.getByTestId("lista-display-tab-display"));
    expect(screen.getByTestId("lista-display-panel")).toHaveTextContent(copy.display.boardUnavailable);
  });

  it("offers the board and drops the board line when the table can draw one", async () => {
    await openPanel(controller(), undefined, true);
    fireEvent.click(screen.getByTestId("lista-display-tab-display"));
    expect(screen.getByTestId("lista-layout-board")).toBeTruthy();
    expect(screen.getByTestId("lista-display-panel")).not.toHaveTextContent(copy.display.boardUnavailable);
  });

  it("replaces the density tiles with a line for the card grid below sm", async () => {
    await openPanel(controller());
    fireEvent.click(screen.getByTestId("lista-display-tab-display"));
    expect(screen.getByTestId("lista-density-compact")).toBeTruthy();
    fireEvent.click(screen.getByTestId("lista-layout-cards"));
    await waitFor(() =>
      expect(screen.getByTestId("lista-display-panel")).toHaveTextContent(copy.display.densityUnavailableNarrow),
    );
    expect(screen.queryAllByTestId(/^lista-density-/)).toHaveLength(0);
  });

  describe("from sm up", () => {
    beforeEach(() => layout.resizeWindow({ width: 1280, height: 800 }));

    it("keeps the density tiles for the card grid from sm up", async () => {
      await openPanel(controller());
      fireEvent.click(screen.getByTestId("lista-display-tab-display"));
      fireEvent.click(screen.getByTestId("lista-layout-cards"));
      await waitFor(() => expect(screen.getByTestId("lista-layout-cards")).toHaveAttribute("aria-pressed", "true"));
      expect(screen.getAllByTestId(/^lista-density-/)).toHaveLength(3);
      expect(screen.getByTestId("lista-display-panel")).not.toHaveTextContent(copy.display.densityUnavailableNarrow);
    });
  });

  it("follows its popover's width cap instead of drawing past a narrow window", async () => {
    await openPanel(controller());
    expect(getComputedStyle(screen.getByTestId("lista-display-panel")).maxWidth).toBe("100%");
  });

  it("wraps the footer's save buttons instead of pushing one past a 320 panel", async () => {
    await openPanel(controller(), viewOf());
    const saveAs = screen.getByTestId("lista-display-save-as");
    const save = screen.getByTestId("lista-display-save");
    let group = saveAs.parentElement;
    while (group && !group.contains(save)) group = group.parentElement;
    expect(group).not.toBeNull();
    expect(getComputedStyle(group as HTMLElement).flexWrap).toBe("wrap");
    expect(getComputedStyle(group as HTMLElement).justifyContent).toBe("flex-end");
    expect(getComputedStyle(group as HTMLElement).maxWidth).toBe("100%");
  });

  describe("its labels hold 4.5:1 at night (FUT-7938 F42, F43)", () => {
    const dark = createUiTheme({ mode: "dark" }).palette;
    /** A colour as the DOM reads it back, so a hex and an rgb() compare equal. */
    const css = (color: string): string => {
      const probe = document.createElement("i");
      probe.style.color = color;
      return probe.style.color;
    };
    const textIn = (testId: string, text: string): HTMLElement => {
      const node = [...screen.getByTestId(testId).querySelectorAll<HTMLElement>("*")].find(
        (el) => el.textContent === text && el.children.length === 0,
      );
      expect(node).toBeDefined();
      return node as HTMLElement;
    };

    it("draws the footer's quiet labels on the bare panel, not on a hover band", async () => {
      await openPanel(controller(), viewOf(), false, "dark");
      const panel = screen.getByTestId("lista-display-panel");
      const bands: string[] = [];
      for (let el = screen.getByTestId("lista-display-reset").parentElement; el && el !== panel; el = el.parentElement)
        bands.push(getComputedStyle(el).backgroundColor);
      expect(bands).not.toContain(css(dark.action.hover));
    });

    it("draws Excluir visão in the danger ink that holds on the panel", async () => {
      await openPanel(controller(), viewOf(), false, "dark");
      fireEvent.click(screen.getByTestId("lista-display-view-toggle"));
      fireEvent.click(screen.getByTestId("lista-view-b-menu"));
      const label = textIn("lista-view-action-delete", copy.nav.deleteView);
      expect(getComputedStyle(label).color).toBe(css(dark.danger.light));
    });

    it("draws the chosen view and the main view in the accent's light step", async () => {
      await openPanel(controller(), viewOf(), false, "dark");
      fireEvent.click(screen.getByTestId("lista-display-view-toggle"));
      expect(getComputedStyle(textIn("lista-view-a", "Visão a")).color).toBe(css(dark.primary.light));
      cleanup();
      const onMain = viewOf();
      const nav = onMain.nav && { ...onMain.nav, activeViewId: null };
      await openPanel(controller(), { ...onMain, nav }, false, "dark");
      fireEvent.click(screen.getByTestId("lista-display-view-toggle"));
      expect(getComputedStyle(textIn("lista-view-main", copy.nav.mainView)).color).toBe(css(dark.primary.light));
    });

    it("washes the chosen tile in the accent and draws its label onTint", async () => {
      await openPanel(controller(), undefined, false, "dark");
      fireEvent.click(screen.getByTestId("lista-display-tab-sort"));
      const tile = screen.getByTestId("lista-sort-dir-asc");
      const label = textIn("lista-sort-dir-asc", directionLabels(undefined)[0]);
      expect(getComputedStyle(label).color).toBe(css(dark.primary.light));
      const grounds = [...tile.querySelectorAll<HTMLElement>("*")].map((el) => getComputedStyle(el).backgroundColor);
      expect(grounds).not.toContain(css(dark.action.selected));
      expect(TILE_ACTIVE_TINT).toEqual({ color: "primary", alpha: 0.12 });
      expect(grounds).toContain("rgba(129, 140, 248, 0.12)");
    });

    it("draws the chosen sort field and the show-all link in the accent's light step", async () => {
      await openPanel(controller(), undefined, false, "dark");
      fireEvent.click(screen.getByTestId("lista-display-tab-sort"));
      expect(getComputedStyle(textIn("lista-sort-field-name", "Nome")).color).toBe(css(dark.primary.light));
      fireEvent.click(screen.getByTestId("lista-display-tab-columns"));
      const showAll = textIn("lista-columns-show-all", copy.columns.showAll);
      expect(getComputedStyle(showAll).color).toBe(css(dark.primary.light));
    });

    it("never fades a hint or a hidden column's label", async () => {
      await openPanel(controller(), undefined, false, "dark");
      const chain = (el: HTMLElement | null): HTMLElement[] => (el ? [el, ...chain(el.parentElement)] : []);
      // A faded word is one under an opacity, or in the quieter ink a caption fades to.
      const drawn = (label: HTMLElement): [string, number] =>
        [getComputedStyle(label).color, chain(label).reduce((product, el) => product * Number(getComputedStyle(el).opacity || 1), 1)];
      expect(drawn(textIn("lista-column-row-status", "Situação"))).toEqual([css(dark.text.secondary), 1]);
      fireEvent.click(screen.getByTestId("lista-display-tab-display"));
      expect(drawn(screen.getByText(copy.display.boardUnavailable))).toEqual([css(dark.text.secondary), 1]);
    });
  });

  it("marks the pieces it is built from as block-level", () => {
    for (const piece of [ColumnsTab, SortTab, ViewsList, ViewActions, ViewHeader, ViewFooter])
      expect((piece as InlineLevel).inlineLevel).toBe(false);
  });
});

describe("display and export cores", () => {
  it("swaps a column with its neighbour, and keeps the order at either end", () => {
    expect(moved(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(moved(["a", "b", "c"], "c", 1)).toEqual(["a", "b", "c"]);
  });

  it("lists the tabs, the layouts on offer and the density tiles", () => {
    expect(displayTabs(copy).map((tab) => tab.key)).toEqual(["sort", "columns", "display"]);
    expect(availableLayouts({ canUseList: false, canUseCards: true, canUseBoard: false })).toEqual(["table", "cards"]);
    expect(densityTiles("table", copy).map((tile) => tile.value)).toEqual(["compact", "cozy", "comfortable"]);
    expect(directionLabels(undefined)).toHaveLength(2);
  });

  it("asks for the whole filtered set, with the selection only when there is one", () => {
    const query = { page: 3, pageSize: 20 } as Parameters<typeof exportRequest>[1];
    const all = exportRequest("csv", query, 57, [], [{ id: "name", label: "Nome" }]);
    expect(all.query).toMatchObject({ page: 1, pageSize: 57 });
    expect(all.selectedIds).toBeUndefined();
    expect(exportRequest("xlsx", query, 0, [4], []).selectedIds).toEqual([4]);
  });

  it("lets go of the busy flag and passes the host's rejection on untouched when the export fails", async () => {
    const busy: boolean[] = [];
    const request = exportRequest("json", {} as Parameters<typeof exportRequest>[1], 1, [], []);
    const failure = new Error("falhou");
    await expect(runExport(() => Promise.reject(failure), request, (b) => busy.push(b))).rejects.toBe(failure);
    expect(busy).toEqual([true, false]);
    await expect(runExport(() => Promise.resolve(), request, () => undefined)).resolves.toBeUndefined();
  });

  it("names the shown columns in the operator's order, the ones that cannot be hidden included", () => {
    const labels = [
      { id: "photo", header: "Foto", hideable: false },
      { id: "name", header: "Nome" },
      { id: "total", header: "Total" },
      { id: "status", header: "Status" },
      { id: "actions", header: "", hideable: false },
    ];
    const order = ["total", "photo", "status", "name", "actions"];
    expect(exportColumns(order, ["name", "total"], labels)).toEqual([
      { id: "total", label: "Total" },
      { id: "photo", label: "Foto" },
      { id: "name", label: "Nome" },
    ]);
    expect(exportColumns(["name", "ghost"], ["name", "ghost"], labels)).toEqual([{ id: "name", label: "Nome" }]);
  });
});
