import type { AutocompleteBaseProps, AutocompleteOption } from './Autocomplete.base';

export type { AutocompleteOption, SuggestionItemState, SuggestionType } from './Autocomplete.base';

export interface AutocompleteProps<T = AutocompleteOption> extends AutocompleteBaseProps<T> {
  /** Styling hooks */
  className?: string;
  inputClassName?: string;
  listClassName?: string;
  itemClassName?: string;
  activeItemClassName?: string;
  chipClassName?: string;

  /** Portal the popup if desired */
  portal?: boolean | { container?: HTMLElement };
}

export interface AutocompleteState {
  open: boolean;
  activeIndex: number;
  ghost: string;
  inputValue: string;
  composition: boolean;
}
