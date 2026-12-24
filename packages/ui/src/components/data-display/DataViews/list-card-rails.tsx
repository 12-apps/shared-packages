"use client";

import { createContext, useContext, type ReactNode } from "react";

import { DENSITY_ROW_PADDING, type DataViewsDensity } from "./data-views-layout-context";
import { CellConfigProvider, cellTracks, compactCellTracks, type ListCardCellConfig } from "./list-card-cells";
import { GroupGrid, type GroupTemplate } from "./list-card-group-tracks";
import {
  DEFAULT_RAILS,
  RAIL_COUNT,
  cellRailCount,
  cellRailsTemplate,
  contentRails,
  railsTemplate,
  type ListRails,
  type ListRailsValue,
} from "./list-card-rails.core";

export {
  DEFAULT_RAILS,
  RAIL_COUNT,
  RAIL_GAP,
  RAIL_GAP_PX,
  cellRailCount,
  cellRailsTemplate,
  contentRails,
  metaRail,
  railsTemplate,
  railsTemplateFor,
  type ListRails,
  type ListRailsValue,
} from "./list-card-rails.core";

/**
 * THE LIST OWNS THE COLUMNS, NOT THE ROW.
 *
 * Every row laying itself out with flex produces a list where nothing lines up.
 * The caption takes `flex: 1` and shoves the rest right; the value sits after
 * the meta cluster with the same gap as any other pair, so `MÉTODO PIX
 * R$ 13,90` reads as one continuous run and the only unlabelled thing in the
 * row is the number that matters most; and because the status chip's width
 * varies with its text (`Pago` vs `Em aberto` vs `Cancelado`), the money jitters
 * left and right on every row down the page.
 *
 * So the rails are declared ONCE, here, and each card is `grid-template-columns:
 * subgrid` spanning them. One set of edges for the whole list, the value on its
 * own rail, the status in a slot wide enough for the longest label it will ever
 * hold. Adding a row cannot move the column.
 *
 * Subgrid needs the card to be a DIRECT child of this grid — no wrapper element
 * between them, which is why the group renders its children bare.
 */
const ListRailsContext = createContext<ListRailsValue | null>(null);

/** Is this card inside a group that owns the rails? */
export function useListRails(): ListRailsValue | null {
  return useContext(ListRailsContext);
}

/**
 * A {@link ListCardGroup}'s configuration, as a value a caller can pass around.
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

/**
 * The group's template for a given set of dropped gutters, plain or compact —
 * from its cells when it has them, from its named-slot rails otherwise.
 */
function groupTemplate(cells: readonly ListCardCellConfig<never>[] | null, resolved: ListRails): GroupTemplate {
  return (dropped, compact) => {
    const gutters = { disclose: !dropped.has("disclose"), drag: !dropped.has("drag"), select: !dropped.has("select") };
    if (cells != null) return cellRailsTemplate(compact ? compactCellTracks(cells) : cellTracks(cells), gutters);
    return railsTemplate({
      ...resolved,
      ...(gutters.disclose ? {} : { disclose: null }),
      ...(gutters.drag ? {} : { drag: null }),
      ...(gutters.select ? {} : { select: null }),
    });
  };
}

/**
 * A list of {@link BaseListCard}s that share one set of columns.
 *
 * Also the natural home for the things a review pointed out belong to the list
 * rather than the card: the density every row answers, and — when it lands —
 * shift-click range selection and the single `aria-live` region a list needs
 * (fifty polite live regions is a screen-reader nightmare, which is why the
 * card no longer takes one).
 */
export function ListCardGroup({
  children,
  density = "cozy",
  cells,
  metaColumns,
  rails,
  reserveGutters = true,
  gap,
  dataTestId,
}: {
  children: ReactNode;
  density?: DataViewsDensity;
  /**
   * The list's CELL CONFIG — declared once here, obeyed by every row.
   *
   * This is what makes the columns line up by construction rather than by
   * convention: the group resolves the tracks and hands the same config to every
   * card, so two rows cannot disagree about the shape of the list because
   * neither of them decides it.
   *
   * Supplying this replaces the named-slot layout (title/subtitle/meta/value/
   * status) for the rows inside — they render `row` through these cells instead.
   * The gutters and the overflow menu are unaffected; they bracket the cells and
   * are not the config's to describe.
   */
  cells?: readonly ListCardCellConfig<never>[];
  /**
   * How many labelled pairs the rows in this list carry.
   *
   * The rail claims one share of the spare width per pair, so the title and
   * every pair land on even intervals. A list is homogeneous — its rows show
   * the same fields — but the group renders its children opaquely and cannot
   * count them, so this is the one thing it has to be told.
   */
  metaColumns?: number;
  /** Override individual rails; anything omitted keeps its default. */
  rails?: Partial<ListRails>;
  /**
   * Hold the head gutters (disclosure, drag, select) open even when nothing
   * uses them.
   *
   * On by default: a selectable list and a read-only one should line up, and
   * turning drag mode on should not shift every row sideways. The one
   * exception is the compact band, where an empty drag track leaves.
   *
   * Off, a gutter that NO row in the list uses takes no track, and one that any
   * row uses is a track for every row — the list still lines up, it just stops
   * paying for columns nobody needs. (It used to keep all three tracks while
   * the rows rendered nothing in the empty ones, so every cell auto-flowed into
   * the track before its own.)
   */
  reserveGutters?: boolean;
  /** Row gap. Defaults to the density's own spacing. */
  gap?: number;
  dataTestId?: string;
}): React.JSX.Element {
  const resolved = {
    ...DEFAULT_RAILS,
    ...(metaColumns == null ? {} : contentRails(metaColumns)),
    ...rails,
  };
  const configured = cells != null && cells.length > 0;
  const template = groupTemplate(configured ? cells : null, resolved);
  const railCount = configured ? cellRailCount(cells.length) : RAIL_COUNT;
  return (
    <ListRailsContext.Provider value={{ density, reserveGutters, railCount }}>
     <CellConfigProvider cells={cells}>
      <GroupGrid
        dataTestId={dataTestId}
        tracks={{ template, railCount, reserveGutters }}
        rowGap={gap ?? DENSITY_ROW_PADDING[density]}
      >
        {children}
      </GroupGrid>
     </CellConfigProvider>
    </ListRailsContext.Provider>
  );
}
