/**
 * THE OVERFLOW'S ARITHMETIC, with no renderer in it: which filter controls fit
 * the measured bar, and which rungs of the degradation ladder are taken. The
 * web hook (`data-views-overflow`) and the native one
 * (`data-views-overflow.native`) each measure their bar and read their scale,
 * then hand both here, so the two renderers collapse the same row the same way.
 * The rules themselves are documented on `useFilterOverflow`.
 */
import { useRef } from "react";

import { splitToFit } from "../../utility/Overflow/overflow.base";

import type { OverflowField, OverflowLayout } from "./data-views-overflow.base";
import {
  estimateWidth,
  furnitureCost,
  isRangeSet,
  pillText,
  pricesFor,
  rightClusterCost,
  type Prices,
} from "./data-views-overflow-costs";
import { anyApplied, isQuickActive, keepChipsInOrder } from "./data-views-overflow-fields";
import type { RangeValue } from "./data-views-types";

/** Is this control carrying a value the operator set? */
function isActiveField<T extends Record<string, unknown>>(
  field: OverflowField<T>,
  pills: Record<string, string[]>,
  ranges: Record<string, RangeValue>,
): boolean {
  if (field.group === "quick" && field.quick) return isQuickActive(field.quick, pills);
  return field.group === "pill"
    ? (pills[field.id]?.length ?? 0) > 0
    : isRangeSet(ranges[field.id]);
}

/** Estimated rendered width of one control at its CURRENT value, in px at `scale`. */
function fieldWidth<T extends Record<string, unknown>>(
  scale: number,
  field: OverflowField<T>,
  pills: Record<string, string[]>,
  ranges: Record<string, RangeValue>,
): number {
  // A chip is a pill with its count beside the label and no chevron.
  if (field.group === "quick") return estimateWidth(scale, `${field.label} ${field.quick?.count ?? ""}`, -20);
  if (field.group === "pill") return estimateWidth(scale, pillText(field, pills[field.id] ?? []), 0);
  // A bounded range renders two number inputs (100 design px) beside its label.
  return estimateWidth(scale, field.label, isRangeSet(ranges[field.id]) ? 100 : 0);
}

/** What one split costs on the bar, so the ladder below can price the next step. */
type Split<T extends Record<string, unknown>> = {
  inline: OverflowField<T>[];
  overflow: OverflowField<T>[];
  /** Width the surviving inline controls occupy, incl. the "Mais" button. */
  used: number;
};

/** Step 1 — shed filter controls into the overflow. Pure. */
function splitFilters<T extends Record<string, unknown>>(
  all: OverflowField<T>[],
  pills: Record<string, string[]>,
  ranges: Record<string, RangeValue>,
  width: number,
  /** Search + counter + right cluster + chrome, at the rung being considered. */
  furniture: number,
  /** Is the bar already down to icons? "Mais" shrinks with everything else. */
  compact: boolean,
  /** Real px per design px — the bar's own type scale, every price is read at it. */
  scale: number,
): Split<T> {
  // `inMore` fields never compete for the bar: they are behind "Mais" from the
  // start, so "Mais" is on the bar whatever else fits.
  const pinned = all.filter((field) => field.pinned);
  const candidates = all.filter((field) => !field.pinned);
  const chips = candidates.filter((field) => field.group === "quick");
  const rest = candidates.filter((field) => field.group !== "quick");
  const active = rest.filter((field) => isActiveField(field, pills, ranges));
  const idle = rest.filter((field) => !isActiveField(field, pills, ranges));
  const price = pricesFor(scale);
  const moreCost = compact ? price.overflowButtonCompact : price.overflowButton;
  const gap = price.betweenControls;

  // "Limpar" rides the end of the cluster whenever anything is applied —
  // ANYTHING, a pinned field and a chip's field included, since the bar draws
  // it on the active count, not on what it can see. Pressing a chip can
  // therefore cost the bar room; chips rank first and stay a prefix (below),
  // so what leaves is an idle pill, or the chips together — never one chip
  // swapped for another.
  const clearCost = anyApplied(all, pills, ranges) ? price.clearAll + gap : 0;
  // APPLIED FIRST, BUT NOT EXEMPT.
  //
  // Applied controls take the visible slots ahead of idle ones — that part was
  // always right. Exempting them from the overflow entirely was not: applying
  // a value LENGTHENS a control ("Pagamento (1)"), so on a phone four applied
  // filters claimed more width than the row had and the bar simply painted
  // past its own edge, leaving pills reachable only by scrolling sideways.
  //
  // An applied filter hidden in "Mais" is not lost the way it would be if it
  // vanished silently: the trigger goes to the applied tone and says how many
  // are in there (see `MoreTrigger`), which is the same signal the pill itself
  // was carrying. A control you scroll off-screen carries no signal at all.
  //
  // Quick chips come before all of it, in their DECLARED order whatever is
  // pressed: they are the bar's fixed vocabulary, so their slots never move.
  //
  // The keep-what-fits loop is `splitToFit` (`utility/Overflow`). With pinned
  // fields "Mais" is always drawn, so its cost is paid up front.
  const pinnedCost = pinned.length > 0 ? moreCost + gap : 0;
  // Each field's slot is its width plus the gap after it, so the gap rides in
  // `slotOf` and `splitToFit` adds none of its own: the same sums, with the
  // scale-relative gap kept in one place.
  const slotOf = (field: OverflowField<T>): number => fieldWidth(scale, field, pills, ranges) + gap;
  const split = keepChipsInOrder(
    splitToFit(candidates, {
      widthOf: slotOf,
      keyOf: (field) => field.id,
      gap: 0,
      available: width - furniture - clearCost - pinnedCost,
      overflowCost: pinned.length > 0 ? 0 : moreCost,
      priority: [...chips, ...active, ...idle],
    }),
    chips,
    slotOf,
  );
  return {
    inline: split.inline,
    overflow: [...split.overflow, ...pinned],
    used: split.used + clearCost + pinnedCost,
  };
}

/**
 * THE DEGRADATION LADDER — cheapest loss first, and each rung taken only if
 * the one before it did not free enough:
 *
 *   1. filter controls move into the "Mais" overflow   (`splitFilters`)
 *   2. Exibir / Exportar drop their text labels        (`compactControls`)
 *   3. the search shrinks toward its minimum           (CSS: it is `flex: 1`)
 *   4. the search itself collapses to an icon          (`searchCollapsed`)
 *
 * Step 3 needs no flag — the search is a flex child, so it gives up width on
 * its own until it hits `RESERVED.search`. The flags mark the two steps that
 * change what is RENDERED rather than how wide it is.
 *
 * Measured against what is CURRENTLY on the bar, never a breakpoint: a
 * two-filter page and a five-filter page would otherwise collapse at the same
 * width, and only one of them would be right.
 */
function computeSplit<T extends Record<string, unknown>>(
  all: OverflowField<T>[],
  pills: Record<string, string[]>,
  ranges: Record<string, RangeValue>,
  width: number,
  /** Does the host render "Exportar" beside "Exibir"? Half the cluster if not. */
  hasExport: boolean,
  scale: number,
  showCounter = true, // the host shows the "N de N" counter — priced at 0 when not
): OverflowLayout<T> {
  // Unmeasured (SSR, or jsdom without a ResizeObserver) ⇒ degrade nothing.
  if (width === 0) {
    return {
      inline: all.filter((field) => !field.pinned),
      overflow: all.filter((field) => field.pinned),
      compactControls: false,
      counterHidden: false,
      searchCollapsed: false,
      clearAllHidden: false,
      searchTakeover: false,
    };
  }
  const price = pricesFor(scale, showCounter);
  // Pass 1 prices the furniture at its widest — no rung has been taken yet.
  let budget = furnitureCost(price, UNCOLLAPSED, hasExport);
  let split = splitFilters(all, pills, ranges, width, budget, false, scale);
  let flags = ladderFlags(split, width, hasExport, price);
  // RE-SPEND WHAT THE LATER RUNGS FREED.
  //
  // Rungs 2/4/5 turn 200 + 96 + 216 of furniture into 44 + 0 + 140, and until
  // this loop existed nobody handed those ~330px back to the filters: the
  // split was decided once, against the uncollapsed row, so a phone shed every
  // control and then sat with a band of empty bar beside "Mais 5".
  //
  // Settles rather than oscillates, and cannot overfill: a cheaper furniture
  // can only give the filters MORE room, more filter width can only push the
  // ladder FURTHER down, and a further rung can only make the furniture
  // cheaper again — so the budget decreases monotonically and the loop exits
  // the moment it stops moving. The bound is a backstop, not the exit.
  for (let pass = 0; pass < 3; pass += 1) {
    const freed = furnitureCost(price, flags, hasExport);
    if (freed >= budget) break;
    budget = freed;
    split = splitFilters(all, pills, ranges, width, budget, flags.compactControls, scale);
    flags = ladderFlags(split, width, hasExport, price);
  }
  return { inline: split.inline, overflow: split.overflow, ...flags };
}

/** The widest the furniture ever is — every rung still untaken. */
const UNCOLLAPSED = { searchCollapsed: false, counterHidden: false, compactControls: false };

/** Rungs 2 and 4-6, priced against what the filters actually took. */
function ladderFlags<T extends Record<string, unknown>>(
  split: Split<T>,
  width: number,
  hasExport: boolean,
  price: Prices,
): Omit<OverflowLayout<T>, "inline" | "overflow"> {
  const { overflow, used } = split;
  const base = width - used - price.chrome;

  // Would the search still make its minimum with the labels on?
  const compactControls = base - price.counter - rightClusterCost(price, hasExport, false) < price.search;
  const rightCost = rightClusterCost(price, hasExport, compactControls);
  // …and with them off?
  const searchCollapsed = base - price.counter - rightCost < price.search;
  // Everything has collapsed and the row STILL overflows. The controls cannot
  // shrink further — they are `flexShrink: 0` precisely so an over-packed row
  // sheds rather than squeezes — so without this last rung they simply paint
  // outside the toolbar, which is what a narrow phone was doing.
  const counterHidden =
    searchCollapsed && base - price.counter - rightCost < price.searchIcon;
  // Step 6 — below even that, "Limpar" leaves the bar. It is the ONLY control
  // here with a second home: the overflow panel's footer carries "Limpar todos
  // os filtros", so nothing is lost, which is exactly why it goes before the
  // search icon or "Mais" (neither of which has anywhere else to be). Guarded
  // on there BEING an overflow, because with no panel the footer does not
  // exist and dropping this would strand the operator.
  const clearAllHidden = counterHidden && overflow.length > 0;
  // What the keyword box would get if the operator expanded the magnifier.
  // `searchCollapsed` is a different question — it asks whether the box fits at
  // its PREFERRED 200px, and is deliberately pessimistic — so reusing it to
  // decide the takeover evicted the filters on screens where the box had plenty
  // of room to simply shrink.
  //
  // Asked with the inline filters SHED, because shedding them is exactly what
  // expanding the box does: the row re-splits and they go behind "Mais".
  // Measuring against the resting row instead made a filter argue for its own
  // eviction — now that a large phone keeps one, its width came out of `base`,
  // pushed the box under `usableSearch`, and tipped a row that had ample space
  // to share into a full takeover.
  const overflowButton = compactControls
    ? price.overflowButtonCompact
    : price.overflowButton;
  const shedRoom = width - price.chrome - (overflow.length > 0 ? overflowButton : 0);
  const searchBoxRoom = shedRoom - (counterHidden ? 0 : price.counter) - rightCost;
  // Below this a box is too narrow to read what you typed into it, and shrinking
  // further buys nothing; that is the only point at which taking the whole
  // cluster is worth losing the filters.
  const searchTakeover = searchCollapsed && searchBoxRoom < price.usableSearch;

  return { compactControls, counterHidden, searchCollapsed, clearAllHidden, searchTakeover };
}

/** What the bar measured and how it prices, beside the declared controls. */
export interface OverflowMeasure {
  /** The bar's measured width in real px; `0` until measured, read as "degrade nothing". */
  measured: number;
  /** Real px per design px, read off the renderer's theme. */
  scale: number;
  /** A filter control is open — hold the current answer until it closes. */
  frozen: boolean;
  /** Whether "Exportar" is on the bar — see `rightClusterCost`. */
  hasExport: boolean;
  /** Whether the "N de N" counter is on the bar — see `computeSplit`. */
  showCounter: boolean;
}

/**
 * The arrangement for a measured bar, cached on a SIGNATURE rather than by
 * `useMemo` over the inputs: hosts declare their fields inline, so `all` is a
 * fresh array on every render while the configuration is unchanged, and a
 * reference-keyed memo would never hit.
 */
export function useOverflowArrangement<T extends Record<string, unknown>>(
  all: OverflowField<T>[],
  pills: Record<string, string[]>,
  ranges: Record<string, RangeValue>,
  measure: OverflowMeasure,
): OverflowLayout<T> {
  const { measured, scale, frozen, hasExport, showCounter } = measure;
  const signature = JSON.stringify({
    // A chip's count and `inMore` move its price or place, not its id: both key.
    ids: all.map((field) => [field.id, field.quick?.count ?? null, field.pinned === true]),
    pills,
    ranges,
    measured,
    hasExport,
    showCounter,
    scale,
  });
  const cache = useRef<{ signature: string; split: OverflowLayout<T> } | null>(null);
  if (cache.current === null || (!frozen && cache.current.signature !== signature)) {
    cache.current = { signature, split: computeSplit(all, pills, ranges, measured, hasExport, scale, showCounter) };
  }
  // The cache holds the ARRANGEMENT — which ids sit on the bar, which in "Mais"
  // — never the fields themselves. The signature keys on ids, so a field whose
  // options arrive after the first measurement (a category list still loading)
  // does not re-split, and handing back the cached objects served the empty
  // list for good: "Categoria" in "Mais" rendered a label with no control under
  // it (FUT-2828). Re-reading each field from `all` keeps the slots and the
  // current config.
  const { split } = cache.current;
  const current = new Map(all.map((field) => [field.id, field]));
  const fresh = (fields: OverflowField<T>[]): OverflowField<T>[] =>
    fields.map((field) => current.get(field.id) ?? field);
  return { ...split, inline: fresh(split.inline), overflow: fresh(split.overflow) };
}
