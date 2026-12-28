/**
 * THE LIST OWNS THE COLUMNS, native. The web declares the rails once on the
 * group's grid and every row is subgrid over them (`list-card-rails.tsx`).
 * React Native has no grid, so the group keeps the same track strings
 * (`list-card-rails.core.ts`), each row reports how wide each slot's content
 * is, and every row resolves the same widths from the widest content per slot
 * (`list-card-tracks.ts`): one set of edges for the whole list, and a longer
 * value in one row moves the column in all of them.
 *
 * The group is also the rows' query container: the breaks (`list-card-breaks`)
 * answer ITS width, measured, never the window's. A standalone row is its own
 * group of one (`BaseListCard`).
 */
import * as React from "react";
import type { LayoutChangeEvent } from "react-native";

import type { InlineLevel } from "../../../platform/inline-level";
import { Box } from "../../layout/Box/index.native";

import { DENSITY_ROW_PADDING, type DataViewsDensity } from "./data-views-layout.core";
import { COMPACT_BREAK, META_BREAK, STACK_BREAK } from "./list-card-breaks";
import { cellTracks, compactCellTracks, type ListCardCellConfig } from "./list-card-cells.core";
import {
  DEFAULT_RAILS,
  RAIL_GAP_PX,
  cellRailsTracks,
  contentRails,
  railsTracks,
  type ListRails,
} from "./list-card-rails.core";

/** The bands a row answers, from its query container's width; all off until it is measured. */
export interface ListBand {
  compact: boolean;
  metaHidden: boolean;
  stack: boolean;
}

export function listBand(width: number | null): ListBand {
  if (width == null) return { compact: false, metaHidden: false, stack: false };
  return { compact: width <= COMPACT_BREAK, metaHidden: width <= META_BREAK, stack: width <= STACK_BREAK };
}

/** The gap between rails, halved in the compact band as the web's is. */
export const railGapFor = (band: ListBand): number => (band.compact ? RAIL_GAP_PX / 2 : RAIL_GAP_PX);

/** Each row's measured slot widths, and their maximum per slot across the rows. */
export interface TrackRegistry {
  measures: number[];
  report: (row: string, slot: number, width: number) => void;
  forget: (row: string) => void;
}

const sameWidths = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index]);

/**
 * The widest content per slot over every row that reported. A row that leaves
 * takes its widths with it, so the column narrows back; a report that changes
 * nothing sets no state.
 */
export function useTrackRegistry(): TrackRegistry {
  const rows = React.useRef(new Map<string, number[]>());
  const [measures, setMeasures] = React.useState<number[]>([]);
  const recompute = React.useCallback(() => {
    const widest: number[] = [];
    rows.current.forEach((widths) =>
      widths.forEach((width, slot) => {
        widest[slot] = Math.max(widest[slot] ?? 0, width);
      }),
    );
    const next = Array.from(widest, (width) => width ?? 0);
    setMeasures((previous) => (sameWidths(previous, next) ? previous : next));
  }, []);
  const report = React.useCallback(
    (row: string, slot: number, width: number) => {
      const widths = rows.current.get(row) ?? [];
      if (widths[slot] === width) return;
      widths[slot] = width;
      rows.current.set(row, widths);
      recompute();
    },
    [recompute],
  );
  const forget = React.useCallback(
    (row: string) => {
      if (rows.current.delete(row)) recompute();
    },
    [recompute],
  );
  return React.useMemo(() => ({ measures, report, forget }), [measures, report, forget]);
}

/** What a row inside a group reads: the list's width, tracks and measures. */
export interface ListScope extends TrackRegistry {
  /** The query container's width, `null` until measured. */
  width: number | null;
  band: ListBand;
  density: DataViewsDensity;
  /** The list's cell config, which wins over a row's own. */
  cells: readonly ListCardCellConfig<never>[] | null;
  /** One track string per slot for the current band, `null` for none. */
  tracks: (string | null)[];
  /** The gutters a row may leave out when no row fills them (`list-card-group-tracks`). */
  droppable: boolean[];
}

const ListScopeContext = React.createContext<ListScope | null>(null);

/** The group this row sits in, if any. */
export function useListScope(): ListScope | null {
  return React.useContext(ListScopeContext);
}

/** The query container's width, from its own layout. */
export function useMeasuredWidth(): [number | null, (event: LayoutChangeEvent) => void] {
  const [width, setWidth] = React.useState<number | null>(null);
  const onLayout = React.useCallback((event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width), []);
  return [width, onLayout];
}

/**
 * Which head gutters (the first three slots) may leave the row: every one when
 * the list does not reserve them, only the drag track in the compact band when
 * it does, as the web group's `:has()` rules drop them.
 */
export function droppableGutters(count: number, reserveGutters: boolean, compact: boolean): boolean[] {
  return Array.from({ length: count }, (_, slot) => slot < 3 && (!reserveGutters || (compact && slot === 1)));
}

/** The group's tracks for a band: from its cells when it has them, from its rails otherwise. */
export function groupTracks(
  cells: readonly ListCardCellConfig<never>[] | null,
  rails: ListRails,
  compact: boolean,
): (string | null)[] {
  if (cells != null) return cellRailsTracks(compact ? compactCellTracks(cells) : cellTracks(cells));
  return railsTracks(rails);
}

/** Props of the native {@link ListCardGroup}: the web's, with `testID` for `dataTestId`. */
export interface ListCardGroupProps {
  children: React.ReactNode;
  density?: DataViewsDensity;
  /** The list's cell config, declared once here and obeyed by every row. */
  cells?: readonly ListCardCellConfig<never>[];
  /** How many labelled pairs the rows carry, in the named-slot layout. */
  metaColumns?: number;
  /** Override individual rails; anything omitted keeps its default. */
  rails?: Partial<ListRails>;
  /** Hold the head gutters open even when nothing uses them. On by default. */
  reserveGutters?: boolean;
  /** Row gap, in spacing units. Defaults to the density's own spacing. */
  gap?: number;
  testID?: string;
}

/**
 * A list of native `BaseListCard`s that share one set of columns. The rows are
 * stacked with the density's gap; each sizes its slots from the scope this
 * provides.
 */
export function ListCardGroup({
  children,
  density = "cozy",
  cells,
  metaColumns,
  rails,
  reserveGutters = true,
  gap,
  testID,
}: ListCardGroupProps): React.JSX.Element {
  const [width, onLayout] = useMeasuredWidth();
  const registry = useTrackRegistry();
  const band = React.useMemo(() => listBand(width), [width]);
  const configured = cells != null && cells.length > 0 ? cells : null;
  const scope = React.useMemo<ListScope>(() => {
    const resolved = { ...DEFAULT_RAILS, ...(metaColumns == null ? {} : contentRails(metaColumns)), ...rails };
    const tracks = groupTracks(configured, resolved, band.compact);
    return {
      ...registry,
      width,
      band,
      density,
      cells: configured,
      tracks,
      droppable: droppableGutters(tracks.length, reserveGutters, band.compact),
    };
  }, [registry, width, band, density, configured, metaColumns, rails, reserveGutters]);
  return (
    <ListScopeContext.Provider value={scope}>
      <Box direction="column" gap={gap ?? DENSITY_ROW_PADDING[density]} width="100%" minWidth={0} onLayout={onLayout} testID={testID}>
        {children}
      </Box>
    </ListScopeContext.Provider>
  );
}
(ListCardGroup as InlineLevel).inlineLevel = false;
