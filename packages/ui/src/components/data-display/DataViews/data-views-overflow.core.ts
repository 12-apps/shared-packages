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
import { fieldWidth, pricesFor, type Prices } from "./data-views-overflow-costs";
import { anyApplied, isActiveField, keepChipsInOrder } from "./data-views-overflow-fields";
import { withClearPaid, type HeldArrangement } from "./data-views-overflow-first-pick";
import { chipsToHold, holdChips, withChipsReleased } from "./data-views-overflow-hold";
import { controlsKey, furniture, lessRest, type DrawnFurniture, type RestContext } from "./data-views-overflow-rest";
import type { RangeValue } from "./data-views-types";

/** Chips held on the bar through a press, and the furniture at the bar's floor. */
type Hold<T extends Record<string, unknown>> = { chips: OverflowField<T>[]; floor: number };

/** What one split costs on the bar, so the ladder below can price the next step. */
type Split<T extends Record<string, unknown>> = {
  inline: OverflowField<T>[];
  overflow: OverflowField<T>[];
  /** Width the surviving inline controls occupy, incl. the "Mais" button. */
  used: number;
  /** `used` with "Mais" at its LABELLED price, whatever rung it was split at. */
  usedLabelled: number;
  /** "Limpar" is priced: something is applied, or a keyword committed. */
  clear: boolean;
  /** The controls kept, each at its estimate, and whether "Mais" is drawn — see `controlsKey`. */
  fields: string;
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
  /** Chips a press must not shed, and the furniture with every rung taken — see `holdChips`. */
  hold: Hold<T>,
  /** A search keyword is committed: the bar draws "Limpar" for it too. */
  searchApplied: boolean,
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
  // therefore cost the bar room, and the chip pressed is the one that must not
  // pay it: `hold` keeps it, and the ladder pays instead (FUT-9086). A
  // committed keyword counts too: unpriced, a search alone drew "Limpar" past
  // the strip, under the toolbar's controls (FUT-9118).
  const clearCost = searchApplied || anyApplied(all, pills, ranges) ? price.clearAll + gap : 0;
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
  // Quick chips come before all of it, in their DECLARED order whatever is
  // pressed: they are the bar's fixed vocabulary, so their slots never move.
  // The keep-what-fits loop is `splitToFit`; pinned fields always draw "Mais".
  const pinnedCost = pinned.length > 0 ? moreCost + gap : 0;
  // Each field's slot is its width plus the gap after it, so the gap rides in
  // `slotOf` and `splitToFit` adds none of its own: the same sums, with the
  // scale-relative gap kept in one place.
  const slotOf = (field: OverflowField<T>): number => fieldWidth(scale, field, pills, ranges) + gap;
  const request = {
    widthOf: slotOf,
    keyOf: (field: OverflowField<T>) => field.id,
    gap: 0,
    available: width - furniture - clearCost - pinnedCost,
    overflowCost: pinned.length > 0 ? 0 : moreCost,
    priority: [...chips, ...active, ...idle],
  };
  // The floor has rung 6 too: with "Mais" on the bar, "Limpar" goes behind it.
  const floor = width - hold.floor - pinnedCost;
  const fit = holdChips(candidates, splitToFit(candidates, request), hold.chips, { ...request, floor });
  const split = keepChipsInOrder(fit, chips, slotOf);
  const overflow = [...split.overflow, ...pinned];
  const used = split.used + clearCost + pinnedCost;
  // A compact split priced "Mais" without its label; rung 2 asks about the
  // bar WITH the labels, so it reads the labelled one (see `ladderFlags`).
  const relabel = compact && overflow.length > 0 ? price.overflowButton - price.overflowButtonCompact : 0;
  const fields = `${split.inline.map((field) => `${field.id}:${Math.round(slotOf(field))}`).join(",")}|${overflow.length > 0 ? "more" : "no-more"}`;
  return { inline: split.inline, overflow, used, usedLabelled: used + relabel, clear: clearCost > 0, fields };
}

/** The layout of a bar not measured yet: nothing degrades, only the pinned fields sit in "Mais". */
function unmeasuredLayout<T extends Record<string, unknown>>(all: OverflowField<T>[]): OverflowLayout<T> {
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

/**
 * How the bar's furniture is priced.
 *
 * A DRAWN keyword box is priced at that width: the native strip scrolls, so it
 * never squeezes the box toward `RESERVED.search` as the web's flex row does.
 * An OPEN box is never the icon: priced so, the box opened from the magnifier
 * drew the row under the toolbar's controls (FUT-9118). It costs what the open
 * box drew, kept apart from the resting box's width so closing it never
 * re-prices the resting box; until drawn, the resting box, then the narrowest
 * a `fill` box is still read at.
 */
function restContext(measure: Omit<OverflowMeasure, "frozen">): RestContext {
  const { hasExport, scale, showCounter, drawn, searchApplied = false, searchOpen = false } = measure;
  const price = searchPrices(pricesFor(scale, showCounter), drawn, searchOpen);
  return { price, hasExport, drawn: drawn?.rest, searchApplied, searchOpen, controls: drawn?.controls };
}

/** The estimate with the keyword box at its drawn width, and the box's own price while open — see {@link restContext}. */
function searchPrices(estimated: Prices, drawn: OverflowMeasure["drawn"], searchOpen: boolean): Prices {
  const opened = drawn?.openSearch ?? drawn?.search ?? estimated.usableSearch;
  const searchIcon = searchOpen ? opened : estimated.searchIcon;
  return { ...estimated, search: drawn?.search ?? estimated.search, searchIcon };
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
  /** The bar's width and how it prices: `hasExport` halves the cluster when off, `showCounter` zeroes the counter. */
  measure: Omit<OverflowMeasure, "frozen">,
  /** The ids on the bar as it stands: a chip in "Mais" before the press is never held (FUT-9078). */
  onScreen: ReadonlySet<string> = new Set(),
): OverflowLayout<T> {
  const { measured: width, scale } = measure;
  // Unmeasured (SSR, or jsdom without a ResizeObserver) ⇒ degrade nothing.
  if (width === 0) return unmeasuredLayout(all);
  const ctx = restContext(measure);
  // A press is not a resize: the chips on the bar before it stay (FUT-9086), and only those.
  const released = withChipsReleased(all, pills);
  const floor = furniture(FLOOR, ctx);
  const before = released === null ? null : settle(all, released, ranges, width, ctx, scale, { chips: [], floor });
  const free = settle(all, pills, ranges, width, ctx, scale, { chips: [], floor });
  const chips = before === null ? [] : chipsToHold(all, before.split.inline, pills, { onScreen, free: free.split });
  const { split, flags } = chips.length === 0 ? free : settle(all, pills, ranges, width, ctx, scale, { chips, floor });
  const drawnKey = controlsKey(flags.compactControls, split.clear && !flags.clearAllHidden, split.fields);
  return { inline: split.inline, overflow: split.overflow, ...flags, controlsKey: drawnKey };
}

/**
 * What the controls after an OPEN box take, for rung 5: as the strip DREW
 * them where it has drawn these very controls, else the estimate. The
 * estimate is generous on purpose, and its slack ("Mais" priced at 80 against
 * the 69 it draws) shed a counter that fitted beside the open box with room
 * to spare (FUT-9170). With the counter on the bar "Limpar" is too, so the
 * controls are looked up with it wherever it is priced.
 */
function counterUsed<T extends Record<string, unknown>>(split: Split<T>, compactControls: boolean, ctx: RestContext): number {
  if (!ctx.searchOpen) return split.used;
  const seen = ctx.controls?.[controlsKey(compactControls, split.clear, split.fields)];
  return seen === undefined ? split.used : seen + ctx.price.betweenControls;
}

/** Steps 1 and 2 until the ladder stops moving — see "re-spend" below. */
function settle<T extends Record<string, unknown>>(
  all: OverflowField<T>[],
  pills: Record<string, string[]>,
  ranges: Record<string, RangeValue>,
  width: number,
  ctx: RestContext,
  scale: number,
  hold: Hold<T>,
): { split: Split<T>; flags: ReturnType<typeof ladderFlags> } {
  // Pass 1 prices the furniture at its widest — no rung has been taken yet.
  let budget = furniture(UNCOLLAPSED, ctx);
  let split = splitFilters(all, pills, ranges, width, budget, false, scale, hold, ctx.searchApplied);
  let flags = ladderFlags(split, width, ctx);
  // RE-SPEND WHAT THE LATER RUNGS FREED.
  // Rungs 2/4/5 turn 200 + 96 + 216 of furniture into 44 + 0 + 140, and until
  // this loop existed nobody handed those ~330px back to the filters: the
  // split was decided once, against the uncollapsed row, so a phone shed every
  // control and then sat with a band of empty bar beside "Mais 5".
  // Settles rather than oscillates, and cannot overfill: a cheaper furniture
  // can only give the filters MORE room, more filter width can only push the
  // ladder FURTHER down, and a further rung can only make the furniture
  // cheaper again — so the budget decreases monotonically and the loop exits
  // the moment it stops moving. The bound is a backstop, not the exit.
  for (let pass = 0; pass < 3; pass += 1) {
    const freed = furniture(flags, ctx);
    if (freed >= budget) break;
    budget = freed;
    split = splitFilters(all, pills, ranges, width, budget, flags.compactControls, scale, hold, ctx.searchApplied);
    flags = ladderFlags(split, width, ctx);
  }
  return { split, flags };
}

/** The widest the furniture ever is — every rung still untaken. */
const UNCOLLAPSED = { searchCollapsed: false, counterHidden: false, compactControls: false };
/** The narrowest — every rung taken. */
const FLOOR = { searchCollapsed: true, counterHidden: true, compactControls: true };

export { restKey, type DrawnControls, type DrawnFurniture, type DrawnRest, type RestState } from "./data-views-overflow-rest";

/** Rungs 2 and 4-6, priced against what the filters actually took. */
function ladderFlags<T extends Record<string, unknown>>(
  split: Split<T>,
  width: number,
  /** What sits outside the leading strip, and how it is priced — see `lessRest`. */
  ctx: RestContext,
): Omit<OverflowLayout<T>, "inline" | "overflow"> {
  const { overflow, used } = split;
  const { price } = ctx;

  // Would the search still make its minimum with the labels on? On a DRAWN bar
  // "Mais" is asked about labelled: a re-split at rung 2 priced it unlabelled,
  // and reading that price here un-took the rung while the bar kept the filters
  // it had paid for — a labelled "Mais" then drew 56px past what was priced,
  // which only a search that can still shrink (the web's) absorbs. The web
  // keeps the price it split at.
  const rung2Used = ctx.drawn === undefined ? used : split.usedLabelled;
  const compactControls = lessRest(width - rung2Used, 0, UNCOLLAPSED, ctx) < price.search;
  const left = lessRest(width - used, 0, { compactControls, counterHidden: false }, ctx);
  // …and with them off?
  const searchCollapsed = left < price.search;
  // Everything has collapsed and the row STILL overflows. The controls cannot
  // shrink further — they are `flexShrink: 0` precisely so an over-packed row
  // sheds rather than squeezes — so without this last rung they simply paint
  // outside the toolbar, which is what a narrow phone was doing.
  // With the box open, asked of what the controls beside it DREW (`counterUsed`).
  const counterLeft = lessRest(width - counterUsed(split, compactControls, ctx), 0, { compactControls, counterHidden: false }, ctx);
  const counterHidden = searchCollapsed && counterLeft < price.searchIcon;
  // Step 6 — below even that, "Limpar" leaves the bar. It is the ONLY control
  // here with a second home: the overflow panel's footer carries "Limpar todos
  // os filtros", so nothing is lost, which is exactly why it goes before the
  // search icon or "Mais" (neither of which has anywhere else to be). Guarded
  // on there BEING an overflow, because with no panel the footer does not
  // exist and dropping this would strand the operator.
  // An OPEN box asks it again with the counter gone: "Limpar" leaves only if
  // the box still does not fit, since rung 5 alone may have made the room.
  const roomed = ctx.searchOpen && lessRest(width - used, 0, { compactControls, counterHidden }, ctx) >= price.searchIcon;
  const clearAllHidden = counterHidden && overflow.length > 0 && !roomed;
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
  const overflowButton = compactControls ? price.overflowButtonCompact : price.overflowButton;
  const searchBoxRoom = lessRest(width, overflow.length > 0 ? overflowButton : 0, { compactControls, counterHidden }, ctx);
  // Below this a box is too narrow to read what you typed into it, and shrinking
  // further buys nothing; that is the only point at which taking the whole
  // cluster is worth losing the filters.
  const searchTakeover =
    searchCollapsed && (searchBoxRoom < price.usableSearch || openBoxCut(split, width, { compactControls, counterHidden, clearAllHidden }, ctx));

  return { compactControls, counterHidden, searchCollapsed, clearAllHidden, searchTakeover };
}

/**
 * A DRAWN open box never shrinks (the native strip scrolls): where it and the
 * controls it drew after it do not fit the strip, the box takes the cluster.
 * Priced at the box's floor alone, "Mais" was drawn past the strip's clip at
 * 480 (FUT-9170 F11). The web draws nothing back, so this never reaches it.
 */
function openBoxCut<T extends Record<string, unknown>>(
  split: Split<T>,
  width: number,
  flags: { compactControls: boolean; counterHidden: boolean; clearAllHidden: boolean },
  ctx: RestContext,
): boolean {
  const { compactControls, counterHidden, clearAllHidden } = flags;
  const seen = ctx.searchOpen ? ctx.controls?.[controlsKey(compactControls, split.clear && !clearAllHidden, split.fields)] : undefined;
  if (seen === undefined) return false;
  return lessRest(width - seen - ctx.price.betweenControls, 0, { compactControls, counterHidden }, ctx) < ctx.price.searchIcon;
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
  /** What the bar drew, priced instead of the estimate — see `DrawnFurniture`. Absent on the web. */
  drawn?: DrawnFurniture;
  /** A search keyword is committed: "Limpar" is drawn for it, so it is priced. Defaults to `false`. */
  searchApplied?: boolean;
  /** The keyword box is open, from the magnifier: priced as a box, never the icon. Defaults to `false`. */
  searchOpen?: boolean;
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
  const { measured, scale, frozen, hasExport, showCounter, drawn, searchApplied = false, searchOpen = false } = measure;
  const signature = JSON.stringify({
    // A chip's count and `inMore` move its price or place, not its id: both key.
    ids: all.map((field) => [field.id, field.quick?.count ?? null, field.pinned === true]),
    pills,
    ranges,
    measured,
    hasExport,
    showCounter,
    scale,
    drawn,
    searchApplied,
    searchOpen,
  });
  const cache = useRef<HeldArrangement<T> | null>(null);
  const clear = searchApplied || anyApplied(all, pills, ranges);
  if (cache.current === null || (!frozen && cache.current.signature !== signature)) {
    const onScreen = new Set(cache.current?.split.inline.map((field) => field.id));
    const split = computeSplit(all, pills, ranges, measure, onScreen);
    // What closing the box leaves: asked again with it closed, only while it is open.
    const atRest = searchOpen ? computeSplit(all, pills, ranges, { ...measure, searchOpen: false }, onScreen) : split;
    cache.current = { signature, clear, pills, ranges, split: { ...split, searchCollapsedAtRest: atRest.searchCollapsed } };
  } else if (frozen && clear && !cache.current.clear) {
    // The first pick in an open menu draws a "Limpar" this bar never priced (FUT-9640).
    cache.current = withClearPaid(cache.current, measure);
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
