import { act, cleanup, render, screen } from "@testing-library/react";
import { Text, View, type LayoutChangeEvent } from "react-native";
import { afterEach, describe, expect, it } from "vitest";

import { UiProvider } from "../../../../provider/UiProvider.native";
import { toOverflowFields, useFilterOverflow, type OverflowSplit } from "../data-views-overflow.native";
import type { FilterFieldConfig } from "../data-views-types";
import type { RangeFieldConfig } from "../data-views-range-types";
import type { QuickFilterConfig } from "../data-views-quick-types";

/**
 * FUT-9170: with the box opened from the magnifier, the "N de N" counter left
 * the bar though it fit beside the open box. The widths below are the ones the
 * native story (`quick-filters-sticky`) drew at 652 px and 700 px: the row, the
 * open box (300 px empty, 326 px with its clear ✕), what sits beside the strip
 * at each rung, and each control the strip draws.
 */
type Row = { data: string; valor: number };
const PILLS: FilterFieldConfig<Row>[] = [
  { id: "pagamento", label: "Pagamento", options: [{ value: "pendente", label: "Pendente" }] },
  ...["Situação", "Método", "Cliente"].map((label, index) => ({
    id: `pill${index}`,
    label,
    options: [{ value: "a", label: "A" }],
    inMore: true,
  })),
];
const RANGES: RangeFieldConfig<Row>[] = [
  { id: "data", label: "Data", kind: "day", accessor: (row) => row.data },
  { id: "valor", label: "Valor", kind: "number", accessor: (row) => row.valor },
];
const QUICK: QuickFilterConfig[] = [
  { id: "pendente", label: "Pagamento pendente", fieldId: "pagamento", value: "pendente", count: 4, tone: "warning" },
];
const ALL = toOverflowFields<Row>(PILLS, RANGES, QUICK);

/** The open (`fill`) box as drawn: empty, and with a keyword (its clear ✕ widens it). */
const OPEN_BOX = { empty: 300, typed: 326 };
/** Each control as the strip drew it, and the gap between two of them. */
const DRAWN: Record<string, number> = { "quick:pendente": 173.1, data: 75, valor: 75 };
const MORE = 69.1;
const CLEAR = 40;
const GAP = 8;

function layoutEvent(width: number): LayoutChangeEvent {
  return { nativeEvent: { layout: { x: 0, y: 0, width, height: 40 } } } as unknown as LayoutChangeEvent;
}

/** What the bar draws beside its strip at a rung: the right cluster, and the counter with its gap. */
function restAt(split: OverflowSplit<Row>): number {
  return (split.compactControls ? 149 : 279) + (split.counterHidden ? 0 : 71.8);
}

/** What the controls after the box draw ("Mais", "Limpar", the filters kept), with a gap between two. */
function controlsWidth(split: OverflowSplit<Row>, applied: boolean, clearHidden = split.clearAllHidden): number {
  const controls = split.inline.map((field) => DRAWN[field.id] ?? 100);
  if (split.overflow.length > 0) controls.push(MORE);
  if (applied && !clearHidden) controls.push(CLEAR);
  return controls.reduce((sum, width) => sum + width, 0) + GAP * Math.max(0, controls.length - 1);
}

/** What the strip's content draws: the box, then the controls after a gap. */
function contentWidth(split: OverflowSplit<Row>, box: number, applied: boolean): number {
  return box + GAP + controlsWidth(split, applied);
}

/** Would these controls and the box fit whole with the counter on the bar ("Limpar" with it)? */
function fitsWithCounter(split: OverflowSplit<Row>, row: number, box: number, applied: boolean): boolean {
  const strip = row - restAt({ ...split, counterHidden: false });
  return box + GAP + controlsWidth(split, applied, false) <= strip;
}

interface Probe {
  split?: OverflowSplit<Row>;
}

function Bar({ probe, applied }: { probe: Probe; applied: boolean }): React.JSX.Element {
  const split = useFilterOverflow(ALL, {}, {}, false, true, true, applied);
  probe.split = split;
  return <Text testID="rung">{restAt(split)}</Text>;
}

/** What the controls report on layout; by default what the strip drew for the split on screen. */
type DrawnControlsAt = (split: OverflowSplit<Row>, applied: boolean) => number;

/** Lay the strip out at what the rung on screen leaves it, until the ladder settles. */
async function settle(
  probe: Probe,
  row: number,
  box: number,
  applied: boolean,
  drawnControls: DrawnControlsAt = controlsWidth,
): Promise<void> {
  for (let pass = 0; pass < 6; pass += 1) {
    const split = probe.split as OverflowSplit<Row>;
    // The box the bar draws: opened from the magnifier it is the `fill` box.
    act(() => split.searchMeasureProps.onLayout(layoutEvent(box)));
    // The controls after it, as the strip drew them (Limpar only for a keyword here).
    act(() => probe.split?.controlsMeasureProps?.onLayout(layoutEvent(drawnControls(probe.split, applied))));
    const rest = Number(screen.getByTestId("rung").textContent);
    act(() => probe.split?.stripMeasureProps.onLayout(layoutEvent(row - rest)));
    await act(async () => undefined);
  }
}

/** Render the bar at `row` with the box closed and let it settle. */
async function atRest(probe: Probe, row: number, drawnControls?: DrawnControlsAt): Promise<ReturnType<typeof render>> {
  const view = render(
    <UiProvider>
      <View>
        <Bar probe={probe} applied={false} />
      </View>
    </UiProvider>,
  );
  act(() => probe.split?.searchMeasureProps.onLayout(layoutEvent(OPEN_BOX.empty)));
  act(() => probe.split?.measureProps.onLayout(layoutEvent(row)));
  await act(async () => undefined);
  await settle(probe, row, OPEN_BOX.empty, false, drawnControls);
  return view;
}

/** Open the box at `row`, then type into it, reading the bar after each. */
async function openThenType(row: number): Promise<{ opened: OverflowSplit<Row>; typed: OverflowSplit<Row> }> {
  const probe: Probe = {};
  const view = await atRest(probe, row);
  expect(probe.split?.searchCollapsed).toBe(true);

  act(() => probe.split?.onSearchOpenChange?.(true));
  await settle(probe, row, OPEN_BOX.empty, false);
  const opened = probe.split as OverflowSplit<Row>;

  view.rerender(
    <UiProvider>
      <View>
        <Bar probe={probe} applied />
      </View>
    </UiProvider>,
  );
  await settle(probe, row, OPEN_BOX.typed, true);
  return { opened, typed: probe.split as OverflowSplit<Row> };
}

/** The strip is the row less what the rung draws beside it; its content must fit in it. */
function expectNothingClipped(split: OverflowSplit<Row>, row: number, box: number, applied: boolean): void {
  expect(contentWidth(split, box, applied)).toBeLessThanOrEqual(row - restAt(split));
}

describe("useFilterOverflow (native): the counter stays beside an open search where it fits (FUT-9170)", () => {
  afterEach(cleanup);

  // The toolbar rows the story drew at a 652 px and a 700 px window.
  it.each([
    { window: 652, row: 604 },
    { window: 700, row: 652 },
  ])("keeps the counter beside the box opened at $window px, nothing clipped", async ({ row }) => {
    const { opened } = await openThenType(row);
    expect(opened.searchOpen).toBe(true);
    expect(opened.counterHidden).toBe(false);
    expectNothingClipped(opened, row, OPEN_BOX.empty, false);
  });

  // Typed, the box draws its clear ✕ (326) and "Limpar" joins "Mais": at both
  // rows the counter no longer fits whole beside them, so it goes and "Limpar"
  // stays (rung 5 before rung 6, FUT-9118). Shown only where it fits whole.
  it.each([
    { window: 652, row: 604 },
    { window: 700, row: 652 },
  ])("shows the counter after typing at $window px only where it fits whole, nothing clipped", async ({ row }) => {
    const { typed } = await openThenType(row);
    expect(typed.counterHidden).toBe(!fitsWithCounter(typed, row, OPEN_BOX.typed, true));
    expectNothingClipped(typed, row, OPEN_BOX.typed, true);
  });

  // 594 px: the open box, the gap after it and "Mais" (300 + 8 + 69.1) fit
  // the strip only without the counter, by less than that one gap, so the
  // counter must go: priced without the gap it would be drawn over "Mais".
  it("hides the counter where the box, the gap and Mais leave it short by less than a gap, nothing clipped", async () => {
    const row = 594;
    const { opened } = await openThenType(row);
    expect(fitsWithCounter(opened, row, OPEN_BOX.empty, false)).toBe(false);
    expect(opened.counterHidden).toBe(true);
    expectNothingClipped(opened, row, OPEN_BOX.empty, false);
  });

  // With the box closed the bar keeps the estimate, as before FUT-9170: what
  // the controls drew is read only beside an open box. At a 424 px row main
  // hides the counter, keeps "Data" and sheds the rest behind "Mais".
  it("prices a closed bar at the estimate, whatever the controls drew", async () => {
    const row = 424;
    const drawn: Probe = {};
    await atRest(drawn, row);
    cleanup();
    const narrower: Probe = {};
    await atRest(narrower, row, (split, applied) => controlsWidth(split, applied) - 40);
    const read = (split?: OverflowSplit<Row>) => ({
      counterHidden: split?.counterHidden,
      inline: split?.inline.map((field) => field.id),
      overflow: split?.overflow.length,
    });
    expect(read(drawn.split)).toEqual({ counterHidden: true, inline: ["data"], overflow: 5 });
    expect(read(narrower.split)).toEqual(read(drawn.split));
  });

  // 480 px window, 432 px row: the strip is 283 px and the open box draws 300
  // (326 typed) — it never shrinks on native — so beside it "Mais" was drawn
  // past the strip's clip and could not be reached (FUT-9170 F11). The box
  // must take the cluster over instead: "Mais" is reached again by closing it.
  // At 522 (opened) and 548 (typed) the box and the controls fit only without
  // the gap between them: priced without it, "Mais" was drawn cut (F31).
  it.each([
    { window: 480, row: 432, state: "opened", box: OPEN_BOX.empty, applied: false, gapOnly: false },
    { window: 480, row: 432, state: "typed", box: OPEN_BOX.typed, applied: true, gapOnly: false },
    { window: 570, row: 522, state: "opened", box: OPEN_BOX.empty, applied: false, gapOnly: true },
    { window: 596, row: 548, state: "typed", box: OPEN_BOX.typed, applied: true, gapOnly: true },
  ])(
    "takes the cluster over where the $state box would push Mais past the strip at a $row px row",
    async ({ row, state, box, applied, gapOnly }) => {
      const { opened, typed } = await openThenType(row);
      const split = state === "opened" ? opened : typed;
      const strip = row - restAt(split);
      expect(fitsBeside(split, row, box, applied)).toBe(false);
      // Short by less than the gap alone at the F31 rows.
      expect(contentWidth(split, box, applied) - GAP <= strip).toBe(gapOnly);
      expect(split.searchTakeover).toBe(true);
      // Taken over, the box is held to the strip it measured, so nothing is drawn past its clip.
      expect(split.stripWidth).toBe(strip);
      expect(split.overflow.length).toBeGreaterThan(0);
    },
  );
});

/** Would the box and the controls after it fit whole in the strip the rung leaves? */
function fitsBeside(split: OverflowSplit<Row>, row: number, box: number, applied: boolean): boolean {
  return contentWidth(split, box, applied) <= row - restAt(split);
}
