/**
 * WHAT SITS OUTSIDE THE LEADING STRIP, priced for the ladder in
 * `data-views-overflow.core`: the counter, the right cluster and the row's
 * chrome, DRAWN where the renderer measured them and estimated where it did not.
 * Split from the core to keep each file under its size gate.
 */
import type { OverflowLayout } from "./data-views-overflow.base";
import { furnitureCost, rightClusterCost, type Prices } from "./data-views-overflow-costs";

/** Every rung that changes what the bar renders, as `furniture` prices it. */
export type RungFlags = { searchCollapsed: boolean; counterHidden: boolean; compactControls: boolean };

/** The rungs that change what sits OUTSIDE the leading strip: the right cluster's labels and the counter. */
export type RestState = Pick<OverflowLayout<Record<string, unknown>>, "compactControls" | "counterHidden">;

/**
 * What the bar DREW outside its leading strip (search, filters, "Mais"), in
 * real px — the row's width minus the strip's — keyed by `restKey` of the rung
 * state it was drawn in. A renderer that measures its strip hands this in;
 * one that does not (the web) hands nothing, and the estimate stands.
 */
export type DrawnRest = Readonly<Record<string, number>>;

/** What the bar has drawn, for the ladder to price instead of its estimate. */
export interface DrawnFurniture {
  /** Outside the leading strip, per rung — see {@link DrawnRest}. */
  rest: DrawnRest;
  /** The RESTING keyword box as drawn, in real px; absent until it has been drawn. */
  search?: number;
  /**
   * The box opened from the magnifier (`fill`) as drawn, in real px. Its own
   * field: in `search`, closing the box re-priced the resting box at the open
   * width, un-collapsing the bar for a frame (FUT-9118).
   */
  openSearch?: number;
  /**
   * The controls after the box ("Mais", "Limpar" and the filters kept) as
   * drawn, in real px, keyed by {@link controlsKey}: what the open box's
   * counter rung is asked with, since the estimate's slack shed a counter
   * that fitted beside the box (FUT-9170).
   */
  controls?: DrawnControls;
}

/** What the controls after the box drew, per set of controls — see {@link controlsKey}. */
export type DrawnControls = Readonly<Record<string, number>>;

/**
 * The key of {@link DrawnControls}: the controls on the bar, each at its
 * estimated width (a pill that reads a value is wider, and keys apart), whether
 * "Mais" and "Limpar" are drawn, and at which label rung. A width is read back
 * only for the very controls it was drawn with.
 */
export function controlsKey(compact: boolean, clear: boolean, fields: string): string {
  return `${compact ? "compact" : "labelled"}|${clear ? "clear" : "no-clear"}|${fields}`;
}

/** The key of {@link DrawnRest} for a rung state. */
export function restKey(state: RestState): string {
  return `${state.compactControls ? "compact" : "labelled"}|${state.counterHidden ? "no-counter" : "counter"}`;
}

/** How the ladder prices what sits outside the leading strip. */
export interface RestContext {
  price: Prices;
  hasExport: boolean;
  /** What the bar drew — see {@link DrawnRest}. Absent on the web, which prices its estimate. */
  drawn?: DrawnRest;
  /** A search keyword is committed, so "Limpar" is on the bar — see `splitFilters`. */
  searchApplied: boolean;
  /** The keyword box is open, so `price.searchIcon` is the box's — see `computeSplit`. */
  searchOpen: boolean;
  /** What the controls after the box drew — see {@link DrawnControls}. Absent on the web. */
  controls?: DrawnControls;
}

/**
 * `start`, less `after` and everything outside the leading strip at a rung:
 * the counter, the right cluster and the row's chrome — DRAWN when that state
 * has been drawn, the estimate (`data-views-overflow-costs`) until then. The
 * estimate is generous by design, but generous is still a guess: on the native
 * bar it over-reserved a phone's row by 46 px (the quick chip shed into "Mais"
 * with room to spare) and under-reserved a wide one by 7 (the kept "Mais" cut
 * by its strip). Keyed by state, so a drawn width is only ever read back for
 * the very rung it was drawn at, and the ladder cannot argue itself between
 * two rungs.
 *
 * The estimate is subtracted term by term in this order — chrome, `after`,
 * counter, cluster — because that is the order the ladder has always used: at
 * a fractional scale a reordered sum lands on the other side of a tie, and the
 * web bar would decide differently at the same width.
 */
export function lessRest(start: number, after: number, state: RestState, ctx: RestContext): number {
  const seen = ctx.drawn?.[restKey(state)];
  if (seen !== undefined) return start - after - seen;
  const { price, hasExport } = ctx;
  return (
    start -
    price.chrome -
    after -
    (state.counterHidden ? 0 : price.counter) -
    rightClusterCost(price, hasExport, state.compactControls)
  );
}

/** The furniture at a rung — drawn when that state has been drawn, else `furnitureCost`'s estimate. */
export function furniture(flags: RungFlags, ctx: RestContext): number {
  const seen = ctx.drawn?.[restKey(flags)];
  if (seen === undefined) return furnitureCost(ctx.price, flags, ctx.hasExport);
  return (flags.searchCollapsed ? ctx.price.searchIcon : ctx.price.search) + seen;
}
