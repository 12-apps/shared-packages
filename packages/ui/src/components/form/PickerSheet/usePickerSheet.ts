'use client';

import { useCallback, useEffect, useRef } from 'react';

import { usePickerSheetState, type PickerSheetListState, type PickerSheetStateProps } from './PickerSheet.state';

/** Everything the sheet's parts read: the neutral state, and the DOM's refs and keys. */
interface PickerSheetState extends PickerSheetListState {
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  listRef: React.RefObject<HTMLUListElement | null>;
  onSearchKeyDown: (event: React.KeyboardEvent) => void;
}

/**
 * Keep the keyboard cursor in view.
 *
 * Nothing inside is focused on open — the modal focuses its own paper. Focusing
 * the search box raised a phone's keyboard over the list it was opened to show.
 * The list opens at its top, the selected row wherever it falls (the design's
 * picker does not jump to it).
 */
function useCursorScroll(activeIndex: number, listRef: React.RefObject<HTMLUListElement | null>): void {
  useEffect(() => {
    if (activeIndex < 0) return;
    const rows = listRef.current?.querySelectorAll('[role="option"]');
    rows?.[activeIndex]?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, listRef]);
}

/** The web sheet's state: `usePickerSheetState`, driven by the search field's keys. */
export function usePickerSheet(props: PickerSheetStateProps): PickerSheetState {
  const state = usePickerSheetState(props);
  const { activeIndex, moveCursor, choose } = state;
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  useCursorScroll(activeIndex, listRef);

  const onSearchKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        moveCursor(event.key === 'ArrowDown' ? 1 : -1);
        return;
      }
      if (event.key === 'Enter' && activeIndex >= 0) {
        event.preventDefault();
        choose(activeIndex);
      }
      // Escape is the modal's: it closes through `onClose`, once.
    },
    [activeIndex, moveCursor, choose],
  );

  return { ...state, searchInputRef, listRef, onSearchKeyDown };
}
