import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { CommandItem } from './Command.base';
import { useCommandState, type ResolvedCommandProps } from './Command.state';

/**
 * Kept as it was: the ref is never attached to an element, so this focus call has
 * always been a no-op. The input does get focus — CommandInput passes `autoFocus`
 * straight to its TextField — so removing it is a behaviour question, not a
 * cleanup, and is left alone here.
 */
const useAutoFocus = (open: boolean, autoFocus: boolean) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open && autoFocus) {
      window.setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [open, autoFocus]);
};

interface NavigationArgs {
  items: CommandItem[];
  selectedIndex: number;
  setSelectedIndex: React.Dispatch<React.SetStateAction<number>>;
  onSelect: (item: CommandItem) => void;
  onClose: () => void;
}

/** Arrows wrap around the list; Enter takes the highlighted item, Escape closes. */
const useKeyboardNavigation = ({
  items,
  selectedIndex,
  setSelectedIndex,
  onSelect,
  onClose,
}: NavigationArgs) =>
  useCallback(
    (e: React.KeyboardEvent) => {
      const step = (delta: number) => {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + delta + items.length) % items.length);
      };

      switch (e.key) {
        case 'ArrowDown':
          return step(1);
        case 'ArrowUp':
          return step(-1);
        case 'Enter':
          e.preventDefault();
          if (items[selectedIndex]) {
            onSelect(items[selectedIndex]);
          }
          return;
        case 'Escape':
          e.preventDefault();
          onClose();
          return;
        default:
          return;
      }
    },
    [items, selectedIndex, setSelectedIndex, onSelect, onClose],
  );

export const useCommandPalette = (props: ResolvedCommandProps) => {
  const { open, autoFocus, onOpenChange } = props;
  const state = useCommandState(props);
  const { filteredItems, handleSelect, handleValueChange: changeValue } = state;

  const [selectedIndex, setSelectedIndex] = useState(0);
  useAutoFocus(open, autoFocus);

  const handleValueChange = useCallback(
    (newValue: string) => {
      changeValue(newValue);
      setSelectedIndex(0);
    },
    [changeValue],
  );

  // Arrow keys and Enter address the enabled items only, so a disabled row never
  // becomes the highlighted one.
  const selectableItems = useMemo(
    () => filteredItems.filter((item) => !item.disabled),
    [filteredItems],
  );

  const handleKeyDown = useKeyboardNavigation({
    items: selectableItems,
    selectedIndex,
    setSelectedIndex,
    onSelect: handleSelect,
    onClose: () => onOpenChange?.(false),
  });

  return {
    ...state,
    highlightedId: selectableItems[selectedIndex]?.id,
    handleValueChange,
    handleKeyDown,
  };
};
