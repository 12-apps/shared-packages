import type { StyleProp, ViewStyle } from 'react-native';

import type { AutocompleteBaseProps, AutocompleteOption } from './Autocomplete.base';

export type { AutocompleteOption, SuggestionItemState, SuggestionType } from './Autocomplete.base';

/** The native `Autocomplete`: the shared contract. The web's `*ClassName` props and `portal` have no meaning here. */
export interface AutocompleteProps<T = AutocompleteOption> extends AutocompleteBaseProps<T> {
  /** Reaches the view that holds the chips and the field. */
  style?: StyleProp<ViewStyle>;
  /**
   * What a screen reader is told of how many suggestions there are, before the
   * one under the cursor: `(n) => `${n} opções``. The number alone when not passed.
   */
  countLabel?: (count: number) => string;
  /** What a screen reader calls a chip's remove button, from the chip's label: `(label) => `Remover ${label}``. */
  removeLabel?: (label: string) => string;
}
