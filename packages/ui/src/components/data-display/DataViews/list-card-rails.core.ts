import type { DataViewsDensity } from "./data-views-layout.core";
import { LIST_CARD } from "./card-surface.metrics";
import type { ListCardCellConfig } from "./list-card-cells.core";

/*
 * The list's rails, as data: the track strings a row's columns are built from,
 * shared by the web grid (list-card-rails.tsx re-exports them) and the native
 * list (list-card-group.native.tsx). No MUI, no DOM, no React (ADR 0497: moved
 * here, never copied). The rationale for each rail is in list-card-rails.tsx.
 */
/** One rail. Fixed where alignment matters, flexible where it does not. */
export interface ListRails {
  /**
   * The disclosure chevron, ahead of everything.
   *
   * Reserved on the same terms as the gutters behind it: a list where only SOME
   * rows carry an expandable body would otherwise indent those rows and no
   * others, and a column of captions that starts at two different offsets reads
   * as a rendering fault rather than as a row you can open.
   */
  disclose: string;
  /**
   * Reserved even when nothing drags: toggling drag mode must not shift the
   * list. The one exception is the compact band (`COMPACT_BREAK`), where a drag
   * track no row fills leaves the template (`list-card-group-tracks`).
   */
  drag: string;
  /** Reserved even when nothing is selectable, for the same reason. */
  select: string;
  leading: string;
  /** Absorbs spare width, alongside `meta`. */
  caption: string;
  /** Also absorbs spare width, so the middle columns spread rather than bunch. */
  meta: string;
  /** The value's own rail, with a fixed right edge. */
  value: string;
  actions: string;
}

/**
 * The meta rail, sized to sit its pairs on even intervals WITH the caption.
 *
 * ONE SHARE OF THE SPARE WIDTH PER PAIR, not one for the cluster. A single `1fr`
 * handed the whole cluster as much room as the title and then split it between
 * the pairs, so the title sat on a full share while `DATA` and `MÉTODO` had half
 * a share each — which is why the gap after the title came out twice the gap
 * between the pairs. Even columns need even shares, so the rail grows with the
 * number of pairs it has to hold.
 *
 * `max-content` still floors it: the evenness is never paid for with a clipped
 * label on a row too narrow to afford it.
 */
export function metaRail(columns: number): string {
  return `minmax(max-content, ${Math.max(columns, 1)}fr)`;
}

/**
 * The caption and meta rails, resolved TOGETHER — because exactly one of them
 * has to be the flexible track, and which one depends on whether the row has any
 * middle columns at all.
 *
 * A grid distributes its free space to `fr` tracks; with no `fr` present it
 * spreads it across every `auto` track instead — including the empty gutters,
 * the empty meta rail and the empty status rail. So a row with a title and a
 * value and nothing between them drifted its title into the middle of the row,
 * each empty rail having claimed an equal share of the slack.
 *
 * With pairs to place, `meta` is the flexible one and the caption sizes to its
 * title (the spare width belongs to the only rail with several things to space
 * out). With no pairs, there is nothing to distribute and the caption takes the
 * slack back, which is what it always did.
 */
export function contentRails(metaColumns: number): Pick<ListRails, "caption" | "meta"> {
  return metaColumns > 0
    ? { caption: "minmax(0, auto)", meta: metaRail(metaColumns) }
    : { caption: "minmax(0, 1fr)", meta: "auto" };
}

export const DEFAULT_RAILS: ListRails = {
  disclose: "auto",
  drag: "auto",
  select: "auto",
  leading: "auto",
  // Two is the canonical row (a date and a method); a list carrying a different
  // number says so with `metaColumns`, and a standalone card counts its own.
  ...contentRails(2),
  // `max-content` on the value, so the rail is as wide as the widest amount in
  // the list and no wider — a fixed px guess is either clipping or dead space.
  // NOT an `fr`: the value's whole promise is a fixed right edge, and a rail
  // that grows with the spare width moves that edge on every list.
  value: "max-content",
  actions: "auto",
};

export interface ListRailsValue {
  density: DataViewsDensity;
  /**
   * Whether the group holds its gutters open even when empty. The GROUP's grid
   * acts on it (`list-card-group-tracks`); a row inside a group renders every
   * gutter regardless, empty when unused, so the group can ask.
   */
  reserveGutters: boolean;
  /**
   * How many tracks a row spans.
   *
   * Fixed at {@link RAIL_COUNT} for the named-slot layout, but a cell-configured
   * list has as many tracks as the config declares, and every row must span the
   * same number or subgrid tears.
   */
  railCount: number;
}

/**
 * The column template, as one `grid-template-columns` value.
 *
 * A rail set to `null` is DROPPED rather than sized to zero. The two are not the
 * same: a zero-width track still takes a `column-gap` beside it, so a gutter
 * nobody is using still pushes the row's contents inward. A standalone card drops
 * the ones it does not render; a group drops one only when NO row fills it
 * (`list-card-group-tracks`), since its rows are subgrid over one template and
 * must all span the same count.
 */
export function railsTemplate(rails: RailOverrides): string {
  return joinTracks(railsTracks(rails));
}

/**
 * The same rails as a list, one entry per slot in render order, `null` where a
 * rail is dropped: the native row sizes each slot from its own entry
 * (`list-card-group.native.tsx`), since React Native has no grid to hand the
 * template to.
 */
export function railsTracks(rails: RailOverrides): (string | null)[] {
  return [rails.disclose, rails.drag, rails.select, rails.leading, rails.caption, rails.meta, rails.value, rails.actions];
}

/** A track list as one `grid-template-columns` value, the dropped ones left out. */
function joinTracks(tracks: readonly (string | null)[]): string {
  return tracks.filter((rail): rail is string => rail != null).join(" ");
}

/** A rail set, where `null` means "this rail is not in the template at all". */
export type RailOverrides = { [K in keyof ListRails]: ListRails[K] | null };

/** The gap between rails, in theme spacing units. */
export const RAIL_GAP = LIST_CARD.railGap;

/** …the same gap in pixels, for anything drawing INTO it. */
export const RAIL_GAP_PX = RAIL_GAP * 8;

/**
 * AN EMPTY GUTTER COSTS ITS OWN WIDTH *AND* THE RAIL GAP BESIDE IT.
 *
 * A zero-width grid track still gets a `column-gap`, and no margin on the item
 * inside it can win that back — gaps sit between TRACKS, and a track's position
 * is settled before any item's margin is applied. (Tried it; the box simply
 * overhangs its own track and everything after it stays put.) So a row with
 * nothing to drag was paying 24px for a rail holding nothing, which was the
 * single biggest contributor to the left inset the checkbox appeared to have.
 *
 * The only way out is for the track NOT TO EXIST: the slot renders nothing and
 * the rail leaves the template, which is safe because grid auto-placement fills
 * the remaining tracks in DOM order. This is the standalone rule — inside a
 * {@link ListCardGroup} the rails are subgrid across a shared template and the
 * count cannot vary per row, which is also where `reserveGutters` earns its
 * keep: a selectable list and a read-only one still line up, and turning drag
 * mode on does not shift every row sideways. (A group drops a gutter only when
 * no row fills it: `list-card-group-tracks`.)
 */
export function railsTemplateFor(
  gutters: { disclose: boolean; drag: boolean; select: boolean },
  metaColumns: number,
): string {
  return railsTemplate({
    ...DEFAULT_RAILS,
    // Standalone, the card can simply COUNT its pairs — no `metaColumns` to be
    // told, and no guess.
    ...contentRails(metaColumns),
    ...(gutters.disclose ? {} : { disclose: null }),
    ...(gutters.drag ? {} : { drag: null }),
    ...(gutters.select ? {} : { select: null }),
  });
}

/** How many rails the named-slot layout has — the span such a card claims. */
export const RAIL_COUNT = 8;

/**
 * The gutters and the trailing menu that bracket a CONFIGURED row.
 *
 * A cell-configured list still has a head and a tail the config does not
 * describe: the disclosure chevron, the drag grip and the checkbox in front, and
 * the overflow menu behind. The menu is not optional — it is where a row's
 * actions live, and a list that hid it would have nowhere to put them.
 */
const CELL_FIXED_RAILS = 4;

/**
 * Tracks for a cell-configured row: gutters, leading, the cells, then the menu.
 *
 * `gutters` says which of the three head gutters RENDER. The group passes all
 * three and drops, in CSS, any no row fills (`list-card-group-tracks`), so every
 * row spans the same tracks. A standalone row
 * renders a gutter only when it uses it, and a track whose slot renders nothing
 * is not a reserved gap: grid auto-placement fills it with the NEXT slot. So the
 * checkbox landed in the disclosure track, the glyph in the drag track, and
 * every cell two tracks early, in a column sized for something else. The named-
 * slot layout already drops absent gutters ({@link railsTemplateFor}); this is
 * the same rule for configured cells.
 */
export function cellRailsTemplate(
  cells: readonly string[],
  gutters: { disclose: boolean; drag: boolean; select: boolean } = { disclose: true, drag: true, select: true },
): string {
  return joinTracks(cellRailsTracks(cells, gutters));
}

/** {@link cellRailsTemplate} as a list, one entry per slot, `null` where a gutter is dropped. */
export function cellRailsTracks(
  cells: readonly string[],
  gutters: { disclose: boolean; drag: boolean; select: boolean } = { disclose: true, drag: true, select: true },
): (string | null)[] {
  return [
    gutters.disclose ? DEFAULT_RAILS.disclose : null,
    gutters.drag ? DEFAULT_RAILS.drag : null,
    gutters.select ? DEFAULT_RAILS.select : null,
    DEFAULT_RAILS.leading,
    ...cells,
    DEFAULT_RAILS.actions,
  ];
}

/** How many tracks such a row spans — the fixed head/tail plus one per cell. */
export function cellRailCount(cells: number): number {
  return CELL_FIXED_RAILS + cells + 1;
}

/**
 * A `ListCardGroup`'s configuration, as a value a caller can pass around.
 *
 * The same fields the group takes as props, named once so a table can accept
 * "the list's columns" as a single prop and hand them straight over. It is what
 * makes a list line up BY CONSTRUCTION rather than by convention: without it
 * every row resolves its own tracks from its own copy of the config, which
 * agrees with its neighbours right until one row carries an unusually wide value.
 */
export interface ListGroupConfig<T extends Record<string, unknown>> {
  /**
   * The cells every row renders. Supplying these replaces the named-slot layout
   * (title/subtitle/meta/value/status) for the rows inside.
   */
  cells?: readonly ListCardCellConfig<T>[];
  /**
   * How many labelled pairs the rows carry, in the named-slot layout. The group
   * renders its children opaquely and cannot count them.
   */
  metaColumns?: number;
  /** Override individual rails; anything omitted keeps its default. */
  rails?: Partial<ListRails>;
  /**
   * Hold the head gutters open even when nothing uses them. On by default, so a
   * selectable list and a read-only one still line up. Off, a gutter no row in
   * the list uses takes no track (see `list-card-group-tracks`).
   */
  reserveGutters?: boolean;
}
