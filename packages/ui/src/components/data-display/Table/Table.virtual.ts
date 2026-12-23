/**
 * When a table virtualises its rows, for both renderers (`Table.helpers.ts`
 * on the web, `TableVirtual.native.tsx` on native). Heights are design px.
 */
import type { TableBaseProps } from './Table.base';

/** A virtual row's height when the caller gives none. */
export const TABLE_VIRTUAL_ROW_HEIGHT = 52;
/** The scroller's height when `virtualScrolling` is on and `containerHeight` is not set. */
export const TABLE_VIRTUAL_HEIGHT = 400;
/** The rows drawn past each edge of the window when the caller gives no `overscan`. */
export const TABLE_OVERSCAN = 5;

/** A virtualised row's height: the caller's `rowHeight`, else 52. */
export const tableRowHeight = (rowHeight: number | undefined): number => rowHeight ?? TABLE_VIRTUAL_ROW_HEIGHT;

/**
 * The window's height when the body is virtualised: only a numeric
 * `containerHeight` above 0, with a row height above 0, virtualises; a string
 * sizes the scroller alone.
 */
export const virtualHeight = (
  p: Pick<TableBaseProps, 'virtualScrolling' | 'containerHeight' | 'rowHeight'>,
): number | undefined =>
  p.virtualScrolling && typeof p.containerHeight === 'number' && p.containerHeight > 0 && tableRowHeight(p.rowHeight) > 0
    ? p.containerHeight
    : undefined;
