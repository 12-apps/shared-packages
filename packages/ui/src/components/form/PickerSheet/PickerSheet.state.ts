'use client';

import { useCallback, useMemo, useState } from 'react';

import { pickerSheetView, stepActiveIndex, type PickerSheetView } from './picker-sheet-model';
import type { PickerSheetProps } from './PickerSheet.types';

/**
 * THE SHEET'S STATE, WITH NO RENDERER BEHIND IT: the query, the list it leaves,
 * and the keyboard cursor. The web's `usePickerSheet` adds the DOM's keys and
 * scrolling to it; the native renderer adds its own.
 */
export interface PickerSheetListState {
  query: string;
  view: PickerSheetView;
  /** The keyboard cursor, an index into `view` (items, then the create row); -1 for none. Always a row that exists. */
  activeIndex: number;
  /** Draw the cursor: only once an arrow key has moved it, never from typing alone. */
  cursorShown: boolean;
  setQuery: (next: string) => void;
  /** An arrow key: the cursor goes one row down or up, and is drawn from then on. */
  moveCursor: (delta: 1 | -1) => void;
  /** Pick the row at `index` — an item, or the create row when it is the last one. */
  choose: (index: number) => void;
}

export type PickerSheetStateProps = Pick<PickerSheetProps, 'open' | 'items' | 'onPick' | 'onCreate' | 'createLabel'>;

/**
 * The query resets every time the sheet opens; typing puts the cursor on the
 * first match, so "type, then Enter" picks it (or creates, when the create row
 * is all there is).
 */
export function usePickerSheetState({
  open,
  items,
  onPick,
  onCreate,
  createLabel,
}: PickerSheetStateProps): PickerSheetListState {
  const [query, setRawQuery] = useState('');
  const [rawActiveIndex, setActiveIndex] = useState(-1);
  const [cursorShown, setCursorShown] = useState(false);

  // Reset while rendering the frame that opens the sheet, not in an effect
  // after it — an effect would paint the last session's query for one frame.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setRawQuery('');
      setActiveIndex(-1);
      setCursorShown(false);
    }
  }

  const creatable = Boolean(onCreate && createLabel);
  const view = useMemo(() => pickerSheetView(items, query, creatable), [items, query, creatable]);
  // Clamped on read: the rows can shrink under the cursor (a query, new items),
  // and `aria-activedescendant` must never name a row that is not there.
  const activeIndex = rawActiveIndex < view.rowCount ? rawActiveIndex : -1;

  const setQuery = useCallback((next: string) => {
    setRawQuery(next);
    setActiveIndex(next.trim() ? 0 : -1);
  }, []);

  const moveCursor = useCallback(
    (delta: 1 | -1) => {
      setActiveIndex(stepActiveIndex(activeIndex, delta, view.rowCount));
      setCursorShown(true);
    },
    [activeIndex, view.rowCount],
  );

  const choose = useCallback(
    (index: number) => {
      const item = view.items[index];
      if (item) {
        onPick(item.id);
        return;
      }
      if (view.canCreate && index === view.items.length) onCreate?.(view.query);
    },
    [view, onPick, onCreate],
  );

  return { query, view, activeIndex, cursorShown, setQuery, moveCursor, choose };
}
