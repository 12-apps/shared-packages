/**
 * When a table virtualises its rows, for both renderers (`Table.helpers.ts`
 * on the web, `TableVirtual.native.tsx` on native). Heights are design px.
 */
import type { TableBaseProps } from './Table.base';
import { TABLE_VIRTUAL_ROW_HEIGHT } from './Table.metrics';
/** The rows drawn past each edge of the window when the caller gives no `overscan`. */
export const TABLE_OVERSCAN = 5;

/** A virtualised row's height: the caller's `rowHeight`, else 52. */
export const tableRowHeight = (rowHeight: number | undefined): number => rowHeight ?? TABLE_VIRTUAL_ROW_HEIGHT;

/**
 * The window's height when the body is virtualised: only a numeric
 * `containerHeight` above 0, with a row height above 0, virtualises; a string
 * sizes the scroller alone, and so does a table of `sections`, whose headings
 * do not share the rows' one height.
 */
export const virtualHeight = (
  p: Pick<TableBaseProps, 'virtualScrolling' | 'containerHeight' | 'rowHeight' | 'sections'>,
): number | undefined =>
  p.virtualScrolling && !p.sections && typeof p.containerHeight === 'number' && p.containerHeight > 0 && tableRowHeight(p.rowHeight) > 0
    ? p.containerHeight
    : undefined;
