"use client";

import { type ReactNode } from "react";

import { Box } from "../../../mui/Box";
import type { BaseListCardProps } from "./base-list-card";
import { rowGutters, type useRowShell } from "./base-list-card-geometry";
import { rowOpens, stackPlacement, type StackPlacement } from "./base-list-card.base";
import { cellRailsTemplate } from "./list-card-rails";
import { cellTracks, compactCellTracks, useCellConfig, type ListCardCellConfig } from "./list-card-cells";

/**
 * WHAT SHAPE A ROW TAKES, resolved once: its cells and their template, whether
 * it ends in the "this opens" chevron, and what its two-line form keeps.
 *
 * Split from the card at the file-size gate. Everything here decides; nothing
 * here renders but the standalone container.
 */

/**
 * Which cell config applies, and whether this row resolves its own tracks.
 *
 * The list's config wins over the card's: one declaration of the list's shape is
 * the point, so a row inside a group cannot introduce a column of its own. And
 * the template is standalone-only — inside a group the GROUP owns it and the row
 * is subgrid over it, because a row resolving its own tracks is exactly what
 * stops a list from lining up.
 */
function useResolvedCells(
  props: BaseListCardProps,
  inGroup: boolean,
  gutters: { disclose: boolean; drag: boolean; select: boolean },
): {
  cells: readonly ListCardCellConfig<never>[] | null;
  configured: boolean;
  cellTemplate: string | null;
  compactTemplate: string | null;
} {
  const groupCells = useCellConfig();
  const cells = groupCells ?? props.cells ?? null;
  const configured = cells != null && cells.length > 0 && props.row != null;
  const own = configured && !inGroup;
  const cellTemplate = own ? cellRailsTemplate(cellTracks(cells), gutters) : null;
  const compactTemplate = own ? cellRailsTemplate(compactCellTracks(cells), gutters) : null;
  return { cells, configured, cellTemplate, compactTemplate };
}

/** Everything the row's shape depends on, resolved once. */
export function useRowLayout(
  props: BaseListCardProps,
  shell: ReturnType<typeof useRowShell>,
  expandable: boolean,
): ReturnType<typeof useResolvedCells> & { opens: boolean; stack: StackPlacement } {
  const resolved = useResolvedCells(props, shell.group != null, rowGutters(props, shell));
  return {
    ...resolved,
    opens: rowOpens(props, shell, resolved.configured, expandable),
    stack: stackPlacement(resolved.configured ? resolved.cells : null, expandable),
  };
}

/**
 * A standalone row's QUERY CONTAINER. A container query matches an ancestor,
 * never the element itself, so the row cannot be the container its own
 * two-line template asks about. In a group the group is the container, and the
 * row must stay its direct child for subgrid, so no wrapper there.
 */
export function StandaloneContainer({ inGroup, children }: { inGroup: boolean; children: ReactNode }): React.JSX.Element {
  if (inGroup) return <>{children}</>;
  return <Box sx={{ containerType: "inline-size", width: "100%", minWidth: 0 }}>{children}</Box>;
}
