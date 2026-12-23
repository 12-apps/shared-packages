/**
 * FUT-7933: the native "Lista" row and its group. The group owns the columns:
 * each slot takes the widest content of that slot in any row, so the value sits
 * on one edge down the list; the breaks answer the group's measured width.
 * jsdom lays nothing out, so each View's `onLayout` is recorded by testID and
 * handed a width.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { PT_BR_DATA_VIEWS_COPY } from "../../../../pt-BR.data-display";
import type { InlineLevel } from "../../../../platform/inline-level";
import { BaseListCard } from "../base-list-card.native";
import { DataViewsCopyProvider } from "../data-views-copy-context";
import { CardBody } from "../data-views-card-body.native";
import type { ListCardCellConfig } from "../list-card-cells.core";
import { ListCardGroup, droppableGutters, listBand } from "../list-card-group.native";
import { layoutIsOwnWidth, parseTrack, resolveTracks, slotMode } from "../list-card-tracks";

type Layout = (event: { nativeEvent: { layout: { width: number; height: number } } }) => void;
const layouts = new Map<string, Layout>();
const moved = vi.fn();

vi.mock("react-native", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-native")>();
  return {
    ...actual,
    View: React.forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      if (typeof props.testID === "string" && typeof props.onLayout === "function") layouts.set(props.testID, props.onLayout as Layout);
      return React.createElement(actual.View as React.ElementType, { ...props, ref });
    }),
  };
});

vi.mock("../../../navigation/Link/useMove.native", () => ({ useMove: () => moved }));

afterEach(() => {
  layouts.clear();
  moved.mockReset();
});

function withUi(children: React.ReactNode): React.JSX.Element {
  return (
    <UiProvider>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{children}</DataViewsCopyProvider>
    </UiProvider>
  );
}

/** Hands the View with this testID a laid-out width. */
function lay(testID: string, width: number): void {
  const onLayout = layouts.get(testID);
  if (onLayout == null) throw new Error(`no onLayout recorded for ${testID}`);
  act(() => onLayout({ nativeEvent: { layout: { width, height: 40 } } }));
}

const widthOf = (testID: string): number => Number.parseFloat(screen.getByTestId(testID).style.width);
const gapOf = (testID: string): number => Number.parseFloat(screen.getByTestId(testID).style.marginLeft || "0");

/** Track order: disclose, drag, select, leading, caption, meta, value, actions. */
const CAPTION = 4;
const META = 5;
const VALUE = 6;

const styleOf = (testID: string): CSSStyleDeclaration => screen.getByTestId(testID).style;

describe("BaseListCard (native) in a group: the list owns the columns", () => {
  it("gives the value the same width in every row, the widest any row measured", () => {
    render(
      withUi(
        <ListCardGroup testID="list">
          <BaseListCard testId="a" title="Pão" value="R$ 5,00" />
          <BaseListCard testId="b" title="Coxinha de frango" value="R$ 120,00" />
        </ListCardGroup>,
      ),
    );
    lay("list", 800);
    lay("a-line", 800);
    lay("b-line", 800);
    lay(`a-track-${VALUE}-content`, 40);
    expect(widthOf(`a-track-${VALUE}`)).toBe(40);
    lay(`b-track-${VALUE}-content`, 72);
    expect(widthOf(`a-track-${VALUE}`)).toBe(72);
    expect(widthOf(`b-track-${VALUE}`)).toBe(72);
    lay(`b-track-${VALUE}-content`, 20);
    expect(widthOf(`b-track-${VALUE}`)).toBe(40);
    lay(`a-track-${CAPTION}-content`, 60);
    lay(`b-track-${CAPTION}-content`, 140);
    expect(widthOf(`a-track-${CAPTION}`)).toBe(widthOf(`b-track-${CAPTION}`));
  });

  it("narrows the column back when the row that widened it leaves", () => {
    const tree = (both: boolean) =>
      withUi(
        <ListCardGroup testID="list">
          <BaseListCard testId="a" title="Pão" value="R$ 5,00" />
          {both && <BaseListCard testId="b" title="Coxinha" value="R$ 120,00" />}
        </ListCardGroup>,
      );
    const view = render(tree(true));
    lay("list", 800);
    lay("a-line", 800);
    lay(`a-track-${VALUE}-content`, 40);
    lay(`b-track-${VALUE}-content`, 72);
    expect(widthOf(`a-track-${VALUE}`)).toBe(72);
    view.rerender(tree(false));
    expect(widthOf(`a-track-${VALUE}`)).toBe(40);
  });

  it("hides the meta pairs at the meta break, and halves the rail gap in the compact band", async () => {
    render(
      withUi(
        <ListCardGroup testID="list" metaColumns={1}>
          <BaseListCard testId="a" title="Pão" meta={[{ label: "Estoque", value: "12" }]} value="R$ 5,00" />
        </ListCardGroup>,
      ),
    );
    lay("list", 800);
    lay("a-line", 800);
    expect(screen.getByText("Estoque")).toBeInTheDocument();
    expect(gapOf(`a-track-${CAPTION}`)).toBe(24);
    lay("list", 600);
    expect(gapOf(`a-track-${CAPTION}`)).toBe(12);
    expect(screen.getByText("Estoque")).toBeInTheDocument();
    lay("list", 520);
    await waitFor(() => expect(screen.queryByText("Estoque")).not.toBeInTheDocument());
  });

  it("pulls the value back over the gap after the meta cluster's closing rule", () => {
    render(
      withUi(
        <ListCardGroup testID="list" metaColumns={1}>
          <BaseListCard testId="a" title="Pão" meta={[{ label: "Estoque", value: "12" }]} value="R$ 5,00" />
        </ListCardGroup>,
      ),
    );
    lay("list", 800);
    lay("a-line", 800);
    lay(`a-track-${VALUE}-content`, 40);
    expect(gapOf(`a-track-${VALUE}`)).toBe(0);
    expect(widthOf(`a-track-${VALUE}`)).toBe(64);
  });

  it("goes two-line at the stack break: the title on line 1, the value under it", async () => {
    render(
      withUi(
        <ListCardGroup testID="list">
          <BaseListCard testId="a" title="Pão" value="R$ 5,00" />
        </ListCardGroup>,
      ),
    );
    lay("list", 361);
    expect(screen.getByTestId("a-line")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId("a-stacked")).not.toBeInTheDocument());
    lay("list", 360);
    await waitFor(() => expect(screen.queryByTestId("a-line")).not.toBeInTheDocument());
    expect(screen.getByTestId("a-stacked")).toBeInTheDocument();
    expect(screen.getByTestId("a-value")).toHaveTextContent("R$ 5,00");
  });

  it("holds a squeezed caption to its track, so its text ends in an ellipsis, and measures again once it fits", () => {
    render(
      withUi(
        <ListCardGroup testID="list" metaColumns={1}>
          <BaseListCard testId="a" title="Comanda 12 — mesa da varanda, perto da janela" meta={[{ label: "Mesa", value: "4" }]} value="R$ 5,00" />
        </ListCardGroup>,
      ),
    );
    lay("list", 600);
    lay("a-line", 600);
    lay(`a-track-${META}-content`, 120);
    lay(`a-track-${VALUE}-content`, 64);
    expect(styleOf(`a-track-${CAPTION}-content`).flexShrink).toBe("0");
    lay(`a-track-${CAPTION}-content`, 900);
    const track = widthOf(`a-track-${CAPTION}`);
    expect(track).toBeLessThan(900);
    // Held: a column box that may shrink, so the title's one line is bounded by the track and ellipsizes.
    expect(styleOf(`a-track-${CAPTION}-content`).flexDirection).toBe("column");
    expect(styleOf(`a-track-${CAPTION}-content`).flexShrink).toBe("1");
    // A held box lays out at the track's width: that is not the title's, and it changes nothing.
    lay(`a-track-${CAPTION}-content`, track);
    expect(widthOf(`a-track-${CAPTION}`)).toBe(track);
    expect(styleOf(`a-track-${CAPTION}-content`).flexDirection).toBe("column");
    // Narrower than the track is the title's own width again.
    lay(`a-track-${CAPTION}-content`, 100);
    expect(widthOf(`a-track-${CAPTION}`)).toBe(100);
    expect(styleOf(`a-track-${CAPTION}-content`).flexShrink).toBe("0");
  });

  it("stretches the meta pairs over a meta rail wider than they are, as the web's grid item does", () => {
    render(
      withUi(
        <ListCardGroup testID="list" metaColumns={2}>
          <BaseListCard
            testId="a"
            title="Comanda 12"
            meta={[
              { label: "Mesa", value: "4" },
              { label: "Itens", value: "3" },
            ]}
            value="R$ 5,00"
          />
        </ListCardGroup>,
      ),
    );
    lay("list", 1280);
    lay("a-line", 1280);
    lay(`a-track-${CAPTION}-content`, 90);
    lay(`a-track-${VALUE}-content`, 64);
    lay(`a-track-${META}-content`, 104);
    expect(widthOf(`a-track-${META}`)).toBeGreaterThan(104);
    expect(styleOf(`a-track-${META}-content`).flexGrow).toBe("1");
    // A stretched box lays out at the rail's width: it is not the pairs' own, so the rail keeps its floor.
    lay(`a-track-${META}-content`, widthOf(`a-track-${META}`));
    expect(styleOf(`a-track-${META}-content`).flexGrow).toBe("1");
    // Pairs wider than the rail are their own width, and the rail's floor follows them.
    lay("list", 700);
    lay("a-line", 700);
    lay(`a-track-${META}-content`, widthOf(`a-track-${META}`) + 300);
    expect(styleOf(`a-track-${META}-content`).flexGrow).not.toBe("1");
  });

  it("sizes configured cells from the list's config, the same width in every row", () => {
    type Row = { name: string; total: string };
    const cells: ListCardCellConfig<Row>[] = [
      { id: "name", primary: (row) => row.name },
      { id: "total", primary: (row) => row.total, align: "end", width: "120px", strong: true },
    ];
    render(
      withUi(
        <ListCardGroup testID="list" cells={cells as unknown as ListCardCellConfig<never>[]}>
          <BaseListCard testId="a" row={{ name: "Mesa 1", total: "R$ 10,00" }} />
          <BaseListCard testId="b" row={{ name: "Mesa 12", total: "R$ 1.200,00" }} />
        </ListCardGroup>,
      ),
    );
    lay("list", 800);
    lay("a-line", 800);
    lay("b-line", 800);
    expect(screen.getAllByTestId("cell-total")).toHaveLength(2);
    expect(widthOf("a-track-5")).toBe(120);
    expect(widthOf("b-track-5")).toBe(120);
  });
});

describe("BaseListCard (native) standalone and its behaviour", () => {
  it("is a group of one whose empty head gutters leave, with no gap before the first slot", () => {
    render(withUi(<BaseListCard testId="a" title="Pão" value="R$ 5,00" />));
    lay("a-line", 400);
    for (const slot of [0, 1, 2]) expect(widthOf(`a-track-${slot}`)).toBe(0);
    expect(gapOf("a-track-0")).toBe(0);
    expect(gapOf("a-track-1")).toBe(0);
  });

  it("opens and closes its body with the chevron, telling the list", () => {
    const onExpandedChange = vi.fn();
    render(
      withUi(
        <BaseListCard testId="a" title="Pão" onExpandedChange={onExpandedChange}>
          <span>detalhes</span>
        </BaseListCard>,
      ),
    );
    const chevron = screen.getByTestId("a-disclose");
    expect(chevron).toHaveAttribute("aria-expanded", "false");
    expect(chevron).toHaveAttribute("aria-label", PT_BR_DATA_VIEWS_COPY.selection.expandRow);
    fireEvent.click(chevron);
    expect(onExpandedChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByTestId("a-disclose")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("a-disclose")).toHaveAttribute("aria-label", PT_BR_DATA_VIEWS_COPY.selection.collapseRow);
    expect(screen.getByTestId("a-body")).toHaveTextContent("detalhes");
    fireEvent.click(screen.getByTestId("a-disclose"));
    expect(onExpandedChange).toHaveBeenLastCalledWith(false);
  });

  it("draws no chevron without a body", async () => {
    render(withUi(<BaseListCard testId="a" title="Pão" />));
    expect(screen.getByText("Pão")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId("a-disclose")).not.toBeInTheDocument());
  });

  it("presses to onClick as a button, and to href through the navigator as a link", () => {
    const onClick = vi.fn();
    const view = render(withUi(<BaseListCard testId="a" title="Pão" onClick={onClick} />));
    expect(screen.getByTestId("a")).toHaveAttribute("role", "button");
    fireEvent.click(screen.getByTestId("a"));
    expect(onClick).toHaveBeenCalledTimes(1);
    view.rerender(withUi(<BaseListCard testId="a" title="Pão" href="/comandas/1" />));
    expect(screen.getByTestId("a")).toHaveAttribute("role", "link");
    fireEvent.click(screen.getByTestId("a"));
    expect(moved).toHaveBeenCalledWith("/comandas/1", false);
  });

  it("does not press when disabled", () => {
    const onClick = vi.fn();
    render(withUi(<BaseListCard testId="a" title="Pão" state="disabled" onClick={onClick} />));
    expect(screen.getByTestId("a")).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(screen.getByTestId("a"));
    expect(onClick).not.toHaveBeenCalled();
  });

  it("does not navigate when a link row is disabled", () => {
    render(withUi(<BaseListCard testId="a" title="Pão" state="disabled" href="/comandas/1" />));
    fireEvent.click(screen.getByTestId("a"));
    expect(moved).not.toHaveBeenCalled();
  });

  it("selects with its checkbox", () => {
    const onToggleSelect = vi.fn();
    render(withUi(<BaseListCard testId="a" title="Pão" onToggleSelect={onToggleSelect} />));
    fireEvent.click(screen.getByLabelText(PT_BR_DATA_VIEWS_COPY.selection.selectRow));
    expect(onToggleSelect).toHaveBeenCalledTimes(1);
  });
});

describe("CardBody (native)", () => {
  it("hands each card its selection and a toggle with its id, or the empty state", () => {
    const onToggleId = vi.fn();
    const rows = [{ id: 1, name: "Pão" }, { id: 2, name: "Bolo" }];
    const view = render(
      withUi(
        <CardBody
          rows={rows}
          getRowId={(row) => row.id}
          selectedIds={new Set([2])}
          onToggleId={onToggleId}
          targetCardWidth={240}
          cardScale={1}
          testID="dv"
          renderCard={(row, selection) => (
            <button type="button" data-testid={`card-${row.id}`} data-selected={String(selection.selected)} onClick={selection.onToggleSelect}>
              {row.name}
            </button>
          )}
        />,
      ),
    );
    expect(screen.getByTestId("dv-cards")).toBeInTheDocument();
    expect(screen.getByTestId("card-2")).toHaveAttribute("data-selected", "true");
    expect(screen.getByTestId("card-1")).toHaveAttribute("data-selected", "false");
    fireEvent.click(screen.getByTestId("card-1"));
    expect(onToggleId).toHaveBeenCalledWith(1);
    view.rerender(
      withUi(
        <CardBody rows={[]} getRowId={() => 0} selectedIds={new Set()} targetCardWidth={240} cardScale={1} renderCard={() => null} emptyState={<span>Nada aqui</span>} />,
      ),
    );
    expect(screen.getByText("Nada aqui")).toBeInTheDocument();
  });
});

describe("the native list's pure parts", () => {
  it("bands a measured width, and none before it is measured", () => {
    expect(listBand(null)).toEqual({ compact: false, metaHidden: false, stack: false });
    expect(listBand(601)).toEqual({ compact: false, metaHidden: false, stack: false });
    expect(listBand(600)).toEqual({ compact: true, metaHidden: false, stack: false });
    expect(listBand(520)).toEqual({ compact: true, metaHidden: true, stack: false });
    expect(listBand(360)).toEqual({ compact: true, metaHidden: true, stack: true });
  });

  it("drops only the head gutters: all when not reserved, the grip alone when compact", () => {
    expect(droppableGutters(8, false, false)).toEqual([true, true, true, false, false, false, false, false]);
    expect(droppableGutters(8, true, false)).toEqual(Array(8).fill(false));
    expect(droppableGutters(8, true, true)).toEqual([false, true, false, false, false, false, false, false]);
  });

  it("picks a content-sized slot's mode from its track and its own width", () => {
    // Not measured yet: laid out at its own width.
    expect(slotMode("max-content", 100, null)).toBe("measure");
    // A track narrower than the content holds it.
    expect(slotMode("max-content", 80, 100)).toBe("squeezed");
    expect(slotMode("minmax(0, auto)", 80, 100)).toBe("squeezed");
    // A content track wider than its content (a shorter total in the value rail) keeps it at its own width, so it sits on the track's edge.
    expect(slotMode("max-content", 120, 100)).toBe("measure");
    // Only an fr track wider than the content stretches it.
    expect(slotMode("minmax(max-content, 2fr)", 120, 100)).toBe("fill");
    expect(slotMode("minmax(max-content, 2fr)", 100, 100)).toBe("measure");
    // Under half a pixel either way is the same width: layout rounds.
    expect(slotMode("minmax(max-content, 1fr)", 100.3, 100)).toBe("measure");
    expect(slotMode("minmax(max-content, 1fr)", 99.7, 100)).toBe("measure");
    expect(slotMode("minmax(max-content, 1fr)", 100.7, 100)).toBe("fill");
    expect(slotMode("minmax(max-content, 1fr)", 99.3, 100)).toBe("squeezed");
  });

  it("takes a layout as the content's own width only when the box's mode lets it differ from the track", () => {
    // Measuring: every layout is the content's own.
    expect(layoutIsOwnWidth("measure", 100, 60)).toBe(true);
    // Held: a layout at the track's width is the box, not the text; narrower is the text again.
    expect(layoutIsOwnWidth("squeezed", 100, 100)).toBe(false);
    expect(layoutIsOwnWidth("squeezed", 99.7, 100)).toBe(false);
    expect(layoutIsOwnWidth("squeezed", 80, 100)).toBe(true);
    // Stretched: a layout at the track's width is the box; wider is the content overflowing it.
    expect(layoutIsOwnWidth("fill", 100, 100)).toBe(false);
    expect(layoutIsOwnWidth("fill", 100.3, 100)).toBe(false);
    expect(layoutIsOwnWidth("fill", 130, 100)).toBe(true);
  });

  it("parses the track strings the web hands its grid", () => {
    expect(parseTrack("120px")).toEqual({ min: { kind: "fixed", length: 120 }, max: { kind: "fixed", length: 120 } });
    expect(parseTrack("2rem")).toEqual({ min: { kind: "fixed", length: 32 }, max: { kind: "fixed", length: 32 } });
    expect(parseTrack("1.5em")).toEqual({ min: { kind: "fixed", length: 24 }, max: { kind: "fixed", length: 24 } });
    expect(parseTrack("50%", 400)).toEqual({ min: { kind: "fixed", length: 200 }, max: { kind: "fixed", length: 200 } });
    expect(parseTrack("1fr")).toEqual({ min: { kind: "fixed", length: 0 }, max: { kind: "fr", fr: 1 } });
    expect(parseTrack("minmax(max-content, 2fr)")).toEqual({ min: { kind: "content" }, max: { kind: "fr", fr: 2 } });
    expect(parseTrack("fit-content(10rem)")).toEqual({ min: { kind: "content" }, max: { kind: "content" } });
  });

  it("shares the spare width among fr tracks by weight, after content and fixed tracks", () => {
    const resolved = resolveTracks(
      [
        { spec: "max-content", measure: 50 },
        { spec: "1fr", measure: 0 },
        { spec: "2fr", measure: 0 },
        { spec: "100px", measure: 0 },
      ],
      480,
      10,
    );
    expect(resolved.gaps).toEqual([0, 10, 10, 10]);
    expect(resolved.widths).toEqual([50, 100, 200, 100]);
  });

  it("keeps an fr track's content floor when its share is smaller, and the others share again", () => {
    const resolved = resolveTracks(
      [
        { spec: "minmax(max-content, 1fr)", measure: 300 },
        { spec: "1fr", measure: 0 },
      ],
      400,
      0,
    );
    expect(resolved.widths).toEqual([300, 100]);
  });

  it("drops an empty droppable track with its gap, and grows auto tracks toward their content", () => {
    const resolved = resolveTracks(
      [
        { spec: "auto", measure: 0, droppable: true },
        { spec: "minmax(0, auto)", measure: 80 },
        { spec: "auto", measure: 20 },
      ],
      90,
      10,
    );
    expect(resolved.shown).toEqual([false, true, true]);
    expect(resolved.gaps).toEqual([0, 0, 10]);
    expect(resolved.widths[0]).toBe(0);
    expect(resolved.widths[2]).toBe(20);
    expect(resolved.widths[1]).toBe(60);
  });

  it("marks each exported component as a block", () => {
    expect((BaseListCard as InlineLevel).inlineLevel).toBe(false);
    expect((ListCardGroup as InlineLevel).inlineLevel).toBe(false);
    expect((CardBody as InlineLevel).inlineLevel).toBe(false);
  });
});
