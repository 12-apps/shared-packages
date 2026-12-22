import { useEffect, useRef } from 'react';

import { defaultOpenLink } from './Autocomplete.open-link';
import type { AutocompleteProps } from './Autocomplete.types';
import { useAutocompleteRules, type AutocompleteRules } from './useAutocompleteRules';

/** The full view-model the presentational component renders. */
export interface AutocompleteView<T> extends Omit<AutocompleteRules<T, HTMLInputElement>, 'onKeyDown' | 'onText'> {
  listRef: React.RefObject<HTMLUListElement | null>;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

function useScrollActiveIntoView(
  activeIndex: number,
  optionIdPrefix: string,
  listRef: React.RefObject<HTMLUListElement | null>,
): void {
  useEffect(() => {
    if (activeIndex < 0 || !listRef.current) return;
    document
      .getElementById(`${optionIdPrefix}-${activeIndex}`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, optionIdPrefix, listRef]);
}

/** The rules of `useAutocompleteRules`, answering a browser's events. */
export function useAutocomplete<T>(p: AutocompleteProps<T>): AutocompleteView<T> {
  const { onText, ...rules } = useAutocompleteRules<T, HTMLInputElement>(p, { openLink: defaultOpenLink });
  const listRef = useRef<HTMLUListElement | null>(null);
  useScrollActiveIntoView(rules.state.activeIndex, rules.optionIdPrefix, listRef);
  return { ...rules, listRef, onInputChange: (e) => onText(e.target.value) };
}
