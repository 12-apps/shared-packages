import type { ReactNode } from "react";

import type { ListCardCellConfig } from "./list-card-cells.core";

/*
 * THE ROW'S DECISIONS THAT DRAW NOTHING, on both renderers: what a stacked row
 * keeps, whether it ends in the "this opens" chevron, what it drags under and
 * what its meta cluster amounts to. The web row (`base-list-card-geometry.tsx`,
 * `base-list-card-layout.tsx`) and the native one (FUT-7933)
 * both read them. No MUI, no react-native (ADR 0497: moved here, never copied).
 */

/**
 * Where a row's facts go when it stacks (below `STACK_BREAK`).
 *
 * For a CONFIGURED row, `firstCell` is the cell that takes the title's place and
 * `valueCell` the one that takes the value's (null for a named-slot row, or for
 * a one-cell row with no value to show). `expandable` decides whether the
 * disclosure button gets a place or, when it is only a reserved empty gutter,
 * none at all.
 */
export interface StackPlacement {
  firstCell: string | null;
  valueCell: string | null;
  /** The cell a config opted in with `keepWhenStacked`, placed beside the value. */
  keptCell?: string | null;
  expandable: boolean;
}

/**
 * The cell that takes the VALUE's place when the row stacks: the one the config
 * marks `strong` ("the figure the row is really about"), else the last — as
 * long as it is not the first cell, which already holds the title's place.
 */
export function valueCellId(cells: readonly ListCardCellConfig<never>[]): string | null {
  const first = cells[0];
  const candidate = cells.find((cell) => cell.strong === true && cell !== first) ?? cells[cells.length - 1];
  return candidate != null && candidate !== first ? candidate.id : null;
}

/**
 * The cell a list opted in to keep when the row stacks (`keepWhenStacked`):
 * the first one that is neither the title's cell nor the value's.
 */
export function keptCellId(cells: readonly ListCardCellConfig<never>[], valueCell: string | null): string | null {
  const first = cells[0];
  return cells.find((cell) => cell.keepWhenStacked === true && cell !== first && cell.id !== valueCell)?.id ?? null;
}

/** Where a configured row's cells go when it stacks; the named-slot row's places are fixed. */
export function stackPlacement(cells: readonly ListCardCellConfig<never>[] | null, expandable: boolean): StackPlacement {
  const valueCell = cells == null ? null : valueCellId(cells);
  return {
    firstCell: cells?.[0]?.id ?? null,
    valueCell,
    keptCell: cells == null ? null : keptCellId(cells, valueCell),
    expandable,
  };
}

/**
 * Whether the row ends in the "this opens" chevron: it is live and leads
 * somewhere it can actually go — a click handler, or a link the row renders.
 * Only a named-slot row with a title renders an anchor for `href` (the caption
 * wraps the title), so an `href` alone does not count elsewhere: a chevron on
 * a row that cannot open is the promise the disclosure chevron's docblock
 * warns about. Not when the row expands either:
 * the disclosure chevron already speaks, and a second arrow meaning something
 * else beside it would contradict it.
 */
export function rowOpens(
  props: { href?: string; title?: ReactNode },
  shell: { acts: boolean; actionable: boolean },
  configured: boolean,
  expandable: boolean,
): boolean {
  if (expandable) return false;
  // The named-slot caption renders its anchor only around a title.
  return shell.acts || (shell.actionable && props.href != null && props.title != null && !configured);
}

/**
 * The id this row drags under, or nothing.
 *
 * `undefined` is the inert answer: `useDragItem` treats a missing id as "no
 * drag", which is how the card's own veto (`draggable={false}`) and an
 * unactionable record both switch dragging off without the card knowing
 * anything about the container above it.
 */
export function dragIdFor(
  props: { draggable?: boolean; dragId?: string | number },
  actionable: boolean,
): string | number | undefined {
  return props.draggable === false || !actionable ? undefined : props.dragId;
}

/**
 * What the meta cluster amounts to — asked once, used three times: to size the
 * rail, to close the cluster with a rule, and to decide whether the value has
 * anything to be divided FROM.
 */
export function metaShape(props: { meta?: readonly unknown[]; metaSlot?: ReactNode }): { columns: number; present: boolean } {
  const columns = props.meta?.length ?? 0;
  return { columns, present: columns > 0 || props.metaSlot != null };
}
