import * as React from 'react';

import { fitsSideBySide, type ChoiceLayout } from './ChoiceRow.metrics';

/** Equal columns, whatever is in them. */
export const equalColumns = (columns: number): string => `repeat(${columns}, minmax(0, 1fr))`;

/** The two of a pair. */
export const EQUAL_COLUMNS = equalColumns(2);

// A server render has no layout to measure, and React warns about `useLayoutEffect` there.
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect;

/** The px of a computed list (`120px 98.5px`), or `null` when any part is no px: nothing laid it out. */
function pxList(value: string): number[] | null {
  const parts = value.trim().split(/\s+/);
  return parts.every((part) => /^\d*\.?\d+(e-?\d+)?px$/.test(part)) ? parts.map((part) => Number.parseFloat(part)) : null;
}

/**
 * Measures the options themselves, with no copy of them. Their `columns` become
 * `max-content` for the length of one read, so the browser reports what each
 * option needs on one line (its icon, padding and border counted), whatever
 * the row looks like now. Computed styles, not boxes, so a page zoomed or
 * scaled in by an animation measures the same. The row keeps its height
 * meanwhile, so a page scrolled to its end does not jump.
 */
function measureRow(row: HTMLElement, columns: number): ChoiceLayout {
  const { style } = row;
  const held = { columns: style.gridTemplateColumns, minHeight: style.minHeight };
  const computed = getComputedStyle(row);
  style.minHeight = computed.height;
  style.gridTemplateColumns = equalColumns(columns);
  const room = pxList(computed.width)?.[0];
  style.gridTemplateColumns = `repeat(${columns}, max-content)`;
  const tracks = pxList(computed.gridTemplateColumns);
  const gap = pxList(computed.columnGap)?.[0] ?? 0;
  style.gridTemplateColumns = held.columns;
  style.minHeight = held.minHeight;
  if (!room || tracks?.length !== columns) return null;
  return fitsSideBySide(Math.max(...tracks), gap, room, columns) ? 'columns' : 'stacked';
}

/** Runs `measure` when anything but a render can have changed the answer; returns the clean-up. */
function watch(row: HTMLElement, measure: () => void): () => void {
  const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
  size?.observe(row);
  // An option that changed its own label (a counter, a translation) without the row rendering.
  const content = typeof MutationObserver === 'undefined' ? null : new MutationObserver(measure);
  content?.observe(row, { childList: true, characterData: true, subtree: true });
  const fonts = row.ownerDocument.fonts as FontFaceSet | undefined;
  fonts?.addEventListener?.('loadingdone', measure);
  return () => {
    size?.disconnect();
    content?.disconnect();
    fonts?.removeEventListener?.('loadingdone', measure);
  };
}

/**
 * Whether a row sits in `columns` or stacks; 1 is a row that only stacks, and is
 * never measured (`null`). Read in a layout effect of
 * every render, so the first paint, and the paint of a new label, are already
 * right; then again when the row's size, its text or the page's fonts change.
 */
export function useChoiceLayout(row: React.RefObject<HTMLElement | null>, columns: number): ChoiceLayout {
  const [layout, setLayout] = React.useState<ChoiceLayout>(null);

  useIsomorphicLayoutEffect(() => {
    if (columns > 1 && row.current) setLayout(measureRow(row.current, columns));
  });

  useIsomorphicLayoutEffect(() => {
    const node = row.current;
    if (columns === 1 || !node) return undefined;
    return watch(node, () => setLayout(measureRow(node, columns)));
  }, [columns, row]);

  return layout;
}
