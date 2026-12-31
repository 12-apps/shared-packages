/**
 * THE FIRST PICK IN AN OPEN MENU PAYS FOR "LIMPAR" (FUT-9640).
 *
 * The bar is Pedidos' at a 1280 px window: three pills and two ranges on a
 * 924 px row, with no "Exportar". Split with nothing applied, it keeps the
 * three pills and a labelled "Mais" and leaves "Limpar" unpriced; held while a
 * menu is open, it then drew the "Limpar" of the first pick 6 px past its strip.
 */
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { toOverflowFields } from "../data-views-overflow";
import { restKey, useOverflowArrangement, type OverflowMeasure } from "../data-views-overflow.core";
import { RESERVED, fieldWidth } from "../data-views-overflow-costs";
import type { FilterFieldConfig, RangeFieldConfig, RangeValue } from "../data-views-types";

type Row = Record<string, unknown>;

const pill = (id: string, label: string): FilterFieldConfig<Row> => ({
  id,
  label,
  accessor: () => "",
  options: ["a", "b", "c"].map((value) => ({ value, label: `Opção ${value}` })),
});
const fields = [pill("payment", "Pagamento"), pill("situation", "Situação"), pill("method", "Método")];
const rangeFields: RangeFieldConfig<Row>[] = [
  { id: "date", label: "Data", accessor: () => 0, kind: "number" },
  { id: "amount", label: "Valor", accessor: () => 0, kind: "number" },
];
const all = toOverflowFields(fields, rangeFields);

type Props = { pills: Record<string, string[]>; frozen: boolean; measured: number; drawn?: OverflowMeasure["drawn"] };
const NONE: Record<string, RangeValue> = {};

function arrange(initialProps: Props) {
  return renderHook(
    ({ pills, frozen, measured, drawn }: Props) => {
      const measure: OverflowMeasure = { measured, scale: 1, frozen, hasExport: false, showCounter: true, drawn };
      return useOverflowArrangement<Row>(all, pills, NONE, measure);
    },
    { initialProps },
  );
}

/** What the bar draws at its estimate: the strip's controls, "Limpar", then the furniture at the rungs taken. */
function drawnWidth(layout: ReturnType<typeof arrange>["result"]["current"], clear: boolean): number {
  const gap = RESERVED.betweenControls;
  const controls = layout.inline.reduce((sum, field) => sum + fieldWidth(1, field, {}, NONE) + gap, 0);
  const more = layout.compactControls ? RESERVED.overflowButtonCompact : RESERVED.overflowButton;
  const search = layout.searchCollapsed ? RESERVED.searchIcon : RESERVED.search;
  const counter = layout.counterHidden ? 0 : RESERVED.counter;
  const display = layout.compactControls ? RESERVED.displayControlCompact : RESERVED.displayControl;
  return controls + more + (clear ? RESERVED.clearAll + gap : 0) + search + counter + display + RESERVED.chrome;
}

const ids = (layout: { inline: { id: string }[] }): string[] => layout.inline.map((field) => field.id);

describe("the first pick in an open menu, on a 924 px row", () => {
  it("fits Limpar by taking the labels of Exibir and Mais, and moves no control", () => {
    const { result, rerender } = arrange({ pills: {}, frozen: false, measured: 924 });
    expect(ids(result.current)).toEqual(["payment", "situation", "method"]);
    expect(result.current.compactControls).toBe(false);
    // The bug: the resting bar has no room for the "Limpar" the pick draws.
    expect(drawnWidth(result.current, true)).toBeGreaterThan(924);

    rerender({ pills: {}, frozen: true, measured: 924 });
    // Opening the menu draws no "Limpar": the labels stay until a pick does.
    expect(result.current.compactControls).toBe(false);
    rerender({ pills: { payment: ["a"] }, frozen: true, measured: 924 });

    expect(ids(result.current)).toEqual(["payment", "situation", "method"]);
    expect(result.current.overflow.map((field) => field.id)).toEqual(["date", "amount"]);
    expect(result.current.compactControls).toBe(true);
    expect(result.current.searchCollapsed).toBe(false);
    expect(result.current.clearAllHidden).toBe(false);
    expect(drawnWidth(result.current, true)).toBeLessThanOrEqual(924);
  });

  it("asks once: the second and third picks leave the bar as the first left it", () => {
    const { result, rerender } = arrange({ pills: {}, frozen: true, measured: 924 });
    rerender({ pills: { payment: ["a"] }, frozen: true, measured: 924 });
    const first = { ...result.current, inline: ids(result.current) };

    rerender({ pills: { payment: ["a", "b", "c"] }, frozen: true, measured: 924 });

    expect({ ...result.current, inline: ids(result.current) }).toMatchObject({ ...first, overflow: expect.any(Array) });
  });

  it("asks once: a bar whose Limpar is paid for is held as it is, whatever comes after", () => {
    // Paid at the first pick, with room to spare.
    const picked = arrange({ pills: {}, frozen: true, measured: 1564 });
    picked.rerender({ pills: { payment: ["a"] }, frozen: true, measured: 1564 });
    picked.rerender({ pills: { payment: ["a", "b"] }, frozen: true, measured: 924 });
    expect(picked.result.current.compactControls).toBe(false);
    // Undone, the next pick is a first pick again, asked of the bar as it is by then.
    picked.rerender({ pills: {}, frozen: true, measured: 924 });
    picked.rerender({ pills: { payment: ["b"] }, frozen: true, measured: 924 });
    expect(picked.result.current.compactControls).toBe(true);

    // Paid by the split itself.
    const split = arrange({ pills: { situation: ["a"] }, frozen: false, measured: 1564 });
    split.rerender({ pills: { situation: ["a"], payment: ["a"] }, frozen: true, measured: 924 });
    expect(split.result.current.compactControls).toBe(false);
  });

  it("leaves a bar that was split with Limpar drawn as it is held", () => {
    const { result, rerender } = arrange({ pills: { situation: ["a"] }, frozen: false, measured: 924 });
    const before = { inline: ids(result.current), compactControls: result.current.compactControls };

    rerender({ pills: { situation: ["a"], payment: ["a"] }, frozen: true, measured: 924 });

    expect({ inline: ids(result.current), compactControls: result.current.compactControls }).toEqual(before);
  });

  it("changes nothing on a bar with room to spare: Limpar fits beside the labels at 1564 px", () => {
    const { result, rerender } = arrange({ pills: {}, frozen: true, measured: 1564 });
    const before = ids(result.current);

    rerender({ pills: { payment: ["a"] }, frozen: true, measured: 1564 });

    expect(ids(result.current)).toEqual(before);
    expect(result.current.compactControls).toBe(false);
    expect(result.current.overflow).toEqual([]);
  });

  it("leaves a bar already down to icons as it is: no later rung is taken under an open menu", () => {
    const { result, rerender } = arrange({ pills: {}, frozen: true, measured: 400 });
    expect(result.current.compactControls).toBe(true);
    const before = { ...result.current, inline: ids(result.current), overflow: result.current.overflow.length };

    rerender({ pills: { payment: ["a"] }, frozen: true, measured: 400 });

    expect({ ...result.current, inline: ids(result.current), overflow: result.current.overflow.length }).toEqual(before);
  });

  it("degrades nothing on a bar not measured yet", () => {
    const { result, rerender } = arrange({ pills: {}, frozen: true, measured: 0 });
    rerender({ pills: { payment: ["a"] }, frozen: true, measured: 0 });
    expect(result.current.compactControls).toBe(false);
  });

  it("asks it of what a native bar DREW outside its strip, not of the estimate", () => {
    // All five controls fit either bar (563 px of 924); "Limpar" takes 80 more.
    const after = (rest: number, search = 200): boolean => {
      const drawn = { rest: { [restKey({ compactControls: false, counterHidden: false })]: rest }, search };
      const { result, rerender } = arrange({ pills: {}, frozen: true, measured: 924, drawn });
      expect(result.current.compactControls).toBe(false);
      rerender({ pills: { payment: ["a"] }, frozen: true, measured: 924, drawn });
      return result.current.compactControls;
    };
    // 924 - 643 - 100 leaves the box 181 of its 200; - 60 leaves it 221.
    expect(after(100)).toBe(true);
    expect(after(60)).toBe(false);
    // The box's minimum is the one it drew too: 221 is short of 240.
    expect(after(60, 240)).toBe(true);
  });

  it("gives the labels back when the pick is undone before the menu closes", () => {
    const layout = (current: ReturnType<typeof arrange>["result"]["current"]) => ({
      inline: ids(current),
      compactControls: current.compactControls,
    });
    // Unpicked in the menu, and "Limpar" pressed under it: either leaves what the bar rested with.
    const starts: Record<string, string[]>[] = [{ payment: [] }, {}];
    for (const start of starts) {
      const { result, rerender } = arrange({ pills: start, frozen: false, measured: 924 });
      const rested = layout(result.current);
      rerender({ pills: start, frozen: true, measured: 924 });
      rerender({ pills: { payment: ["a"] }, frozen: true, measured: 924 });
      expect(result.current.compactControls).toBe(true);
      rerender({ pills: start, frozen: true, measured: 924 });

      rerender({ pills: start, frozen: false, measured: 924 });

      expect(layout(result.current)).toEqual(rested);
      expect(rested.compactControls).toBe(false);
    }
  });

  it("is the resting bar again while the menu stays open with nothing applied", () => {
    const layout = (current: ReturnType<typeof arrange>["result"]["current"]) => ({
      inline: ids(current),
      compactControls: current.compactControls,
    });
    const { result, rerender } = arrange({ pills: {}, frozen: false, measured: 924 });
    const rested = layout(result.current);
    const held = (pills: Record<string, string[]>) => {
      rerender({ pills, frozen: true, measured: 924 });
      return layout(result.current);
    };
    const picked = { ...rested, compactControls: true };
    expect(rested.compactControls).toBe(false);

    // Picked and unpicked: the labels come back with the menu still open.
    expect(held({ payment: ["a"] })).toEqual(picked);
    expect(held({ payment: [] })).toEqual(rested);
    // A new first pick prices "Limpar" again, and its unpick gives it back again.
    expect(held({ payment: ["b"] })).toEqual(picked);
    expect(held({})).toEqual(rested);
    // Two picks unpicked one by one: "Limpar" is drawn until the last one goes.
    expect(held({ payment: ["a", "b"] })).toEqual(picked);
    expect(held({ payment: ["a"] })).toEqual(picked);
    expect(held({ payment: [] })).toEqual(rested);
  });

  it("re-splits as before when the menu closes", () => {
    const { result, rerender } = arrange({ pills: {}, frozen: true, measured: 924 });
    rerender({ pills: { payment: ["a"] }, frozen: true, measured: 924 });
    rerender({ pills: { payment: ["a"] }, frozen: false, measured: 924 });
    const closed = { inline: ids(result.current), compactControls: result.current.compactControls };

    const fresh = arrange({ pills: { payment: ["a"] }, frozen: false, measured: 924 });
    expect(closed).toEqual({ inline: ids(fresh.result.current), compactControls: fresh.result.current.compactControls });
  });
});
