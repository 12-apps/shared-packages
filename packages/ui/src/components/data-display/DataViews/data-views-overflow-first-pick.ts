/**
 * THE FIRST PICK IN AN OPEN MENU PAYS FOR "LIMPAR" (FUT-9640) — split from
 * `data-views-overflow.core` at the file-size gate.
 *
 * The arrangement is held while a filter control is open, so the bar does not
 * rearrange under a hand that is mid-edit. But the first pick made in that
 * menu draws "Limpar", and a bar split with nothing applied never priced it.
 * The keyword box gives up what it has above its minimum, and past that
 * "Limpar" was drawn outside the strip: Pedidos at 1280 cut it by 6px the day
 * its row narrowed from 940 to 924.
 *
 * Pricing "Limpar" on every resting bar instead would shed a control on each
 * bar near a threshold, for a button it does not draw. So rung 2 of the ladder
 * is asked again ONCE, at that pick, of the bar AS IT IS HELD with "Limpar"
 * priced: would the keyword box still make its minimum with the labels on? If
 * not, "Exibir", "Exportar" and "Mais" drop their labels. Those sit after the
 * filters, so no control moves under the open menu, which no later rung can
 * promise (the keyword box comes first on the bar). The bar keeps both: what
 * it rested with and what that pick made of it. The second is drawn only
 * while "Limpar" is, so a pick undone in the open menu gets its labels back,
 * and a new first pick asks again. Closing the menu re-splits as it always did.
 */
import type { OverflowField, OverflowLayout } from "./data-views-overflow.base";
import { fieldWidth, pricesFor } from "./data-views-overflow-costs";
import { lessRest, type DrawnFurniture } from "./data-views-overflow-rest";
import type { RangeValue } from "./data-views-types";

/** The arrangement the bar holds, with what it was split for. */
export interface HeldArrangement<T extends Record<string, unknown>> {
  signature: string;
  split: OverflowLayout<T>;
  /** "Limpar" was on the bar when this was split, so it is paid for. */
  clear: boolean;
  /** The values the split priced its labels at: a pill draws its picks when its menu closes. */
  pills: Record<string, string[]>;
  ranges: Record<string, RangeValue>;
  /** `split` as the first pick left it, for as long as that pick's "Limpar" is drawn. */
  firstPick?: OverflowLayout<T>;
}

/** How the held bar is priced — the fields of `OverflowMeasure` this reads. */
interface HeldMeasure {
  measured: number;
  scale: number;
  hasExport: boolean;
  showCounter: boolean;
  drawn?: DrawnFurniture;
}

/** What the held controls take with their labels on and "Limpar" beside them, as `splitFilters` prices them. */
function usedWithClear<T extends Record<string, unknown>>(held: HeldArrangement<T>, scale: number): number {
  const price = pricesFor(scale);
  const gap = price.betweenControls;
  const slot = (field: OverflowField<T>): number => fieldWidth(scale, field, held.pills, held.ranges) + gap;
  const { inline, overflow } = held.split;
  const pinnedGap = overflow.some((field) => field.pinned) ? gap : 0;
  const more = overflow.length > 0 ? price.overflowButton + pinnedGap : 0;
  return inline.reduce((sum, field) => sum + slot(field), 0) + more + price.clearAll + gap;
}

/** Would the keyword box lose its minimum to "Limpar", with the labels on? Rung 2, asked of the held bar. */
function labelsMustPay<T extends Record<string, unknown>>(held: HeldArrangement<T>, measure: HeldMeasure): boolean {
  const { measured, scale, hasExport, showCounter, drawn } = measure;
  if (measured === 0) return false;
  const price = pricesFor(scale, showCounter);
  const ctx = { price, hasExport, drawn: drawn?.rest, searchApplied: true, searchOpen: false };
  const left = lessRest(measured - usedWithClear(held, scale), 0, { compactControls: false, counterHidden: false }, ctx);
  return left < (drawn?.search ?? price.search);
}

/**
 * `held` with what the first pick makes of it — see the file's header. Asked
 * once per first pick: "Limpar" is drawn (`clear`) and the split did not price
 * it. Only a held bar gets here with the two apart: what draws "Limpar" is in
 * the signature, so any other re-splits.
 */
export function withClearPaid<T extends Record<string, unknown>>(
  held: HeldArrangement<T>,
  measure: HeldMeasure,
  clear: boolean,
): HeldArrangement<T> {
  if (!clear || held.clear) return { ...held, firstPick: undefined };
  if (held.firstPick) return held;
  const compactControls = labelsMustPay(held, measure) || held.split.compactControls;
  return { ...held, firstPick: { ...held.split, compactControls } };
}

/** What the held bar draws: the first pick's arrangement while its "Limpar" is drawn, else the split. */
export function heldSplit<T extends Record<string, unknown>>(held: HeldArrangement<T>): OverflowLayout<T> {
  return held.firstPick ?? held.split;
}
