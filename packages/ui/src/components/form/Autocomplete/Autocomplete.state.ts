import type React from 'react';
import { useRef, useState } from 'react';

export type Setter<V> = React.Dispatch<React.SetStateAction<V>>;

/** The text field, for all these rules ask of it. */
export interface Focusable {
  focus: () => void;
}

export type Timer = ReturnType<typeof setTimeout>;

/** All mutable state + refs for one Autocomplete instance. */
export interface AutocompleteState<T, F extends Focusable> {
  open: boolean;
  setOpen: Setter<boolean>;
  activeIndex: number;
  setActiveIndex: Setter<number>;
  ghost: string;
  setGhost: Setter<string>;
  inputValue: string;
  setInputValue: Setter<string>;
  composition: boolean;
  setComposition: Setter<boolean>;
  filteredSuggestions: T[];
  setFilteredSuggestions: Setter<T[]>;
  isInputFocused: boolean;
  setIsInputFocused: Setter<boolean>;
  justCompletedGhost: boolean;
  setJustCompletedGhost: Setter<boolean>;
  userClosedDropdown: boolean;
  setUserClosedDropdown: Setter<boolean>;
  /**
   * Mirrors `userClosedDropdown`, set synchronously wherever the state is
   * (see {@link setDeliberateClose}). An effect scheduled by one render and
   * flushed after a LATER render has already changed this flag reads a
   * stale, closed-over `userClosedDropdown` — but `.current` on a ref is
   * dereferenced live, so it always reflects the latest write regardless of
   * which render's closure is doing the reading (FUT-2780).
   */
  userClosedDropdownRef: React.RefObject<boolean>;
  inputRef: React.RefObject<F | null>;
  debounceRef: React.RefObject<Timer | undefined>;
  /** What a blur started and the next focus cancels. */
  blurRef: React.RefObject<Timer | undefined>;
}

export function useAutocompleteState<T, F extends Focusable>(value: string, suggestions: T[]): AutocompleteState<T, F> {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [ghost, setGhost] = useState('');
  const [inputValue, setInputValue] = useState(value);
  const [composition, setComposition] = useState(false);
  const [filteredSuggestions, setFilteredSuggestions] = useState<T[]>(suggestions);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [justCompletedGhost, setJustCompletedGhost] = useState(false);
  const [userClosedDropdown, setUserClosedDropdown] = useState(false);
  const userClosedDropdownRef = useRef(false);
  const inputRef = useRef<F>(null);
  const debounceRef = useRef<Timer | undefined>(undefined);
  const blurRef = useRef<Timer | undefined>(undefined);
  return {
    open, setOpen, activeIndex, setActiveIndex, ghost, setGhost, inputValue, setInputValue,
    composition, setComposition, filteredSuggestions, setFilteredSuggestions, isInputFocused,
    setIsInputFocused, justCompletedGhost, setJustCompletedGhost, userClosedDropdown,
    setUserClosedDropdown, userClosedDropdownRef, inputRef, debounceRef, blurRef,
  };
}

/**
 * Set the "this close was deliberate" flag in both the ref effects read
 * synchronously (live, even from a stale closure) and the state the rest of
 * the component reads for render — every call site that touches
 * `userClosedDropdown` goes through this so the two never drift (FUT-2780).
 */
export function setDeliberateClose(
  s: Pick<AutocompleteState<unknown, Focusable>, 'userClosedDropdownRef' | 'setUserClosedDropdown'>,
  closed: boolean,
): void {
  s.userClosedDropdownRef.current = closed;
  s.setUserClosedDropdown(closed);
}
