import { EN_US_ADDRESS_AUTOCOMPLETE_COPY } from '../../../en-US.form';
import { resolveLabels } from '../../../utils/resolve-labels';
import type { AddressAutocompleteBaseProps, AddressPrediction } from './AddressAutocomplete.base';

/** What an option may be, of either renderer: a suggestion, or the raw text. */
type AddressOptionLike = string | AddressPrediction;

// Below this the field clears its options rather than querying Places.
export const MIN_QUERY_LENGTH = 2;

type DefaultedKeys =
  | 'variant'
  | 'floating'
  | 'error'
  | 'disabled'
  | 'required'
  | 'fullWidth'
  | 'defaultValue'
  | 'getCurrentLocation';

export type ResolvedAddressProps<P extends AddressAutocompleteBaseProps> = P &
  Required<Pick<AddressAutocompleteBaseProps, DefaultedKeys>>;

const ADDRESS_AUTOCOMPLETE_DEFAULTS: Pick<AddressAutocompleteBaseProps, DefaultedKeys> = {
  variant: 'outlined',
  floating: false,
  error: false,
  disabled: false,
  required: false,
  fullWidth: true,
  defaultValue: '',
  getCurrentLocation: false,
};

// Strips explicitly-undefined props before the merge, so `prop={undefined}` still
// falls back to the default exactly as a destructuring default would.
const definedProps = <P extends AddressAutocompleteBaseProps>(props: P): Partial<P> =>
  Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined),
  ) as Partial<P>;

// Applied as a merge rather than destructuring defaults, which would otherwise
// put ten branches into the component's own complexity budget. Generic over the
// renderer's own props, which come back out untouched.
export const resolveAddressBaseProps = <P extends AddressAutocompleteBaseProps>(props: P): ResolvedAddressProps<P> => {
  // The label and placeholder come from the host's pack, then the English one.
  const text = resolveLabels(EN_US_ADDRESS_AUTOCOMPLETE_COPY, props.copy);
  return {
    ...ADDRESS_AUTOCOMPLETE_DEFAULTS,
    label: text.label,
    placeholder: text.placeholder,
    ...definedProps(props),
  } as ResolvedAddressProps<P>;
};

export const addressOptionLabel = (option: AddressOptionLike): string => {
  if (typeof option === 'string') return option;
  return option.description || '';
};

// A string only ever equals the same string, so a mixed pair is never a match.
export const isSameAddressOption = (
  option: AddressOptionLike,
  value: AddressOptionLike,
): boolean => {
  if (typeof option === 'string' || typeof value === 'string') return option === value;
  return option.place_id === value.place_id;
};

/**
 * The two lines of an option. Predictions carry the street line and the rest
 * already split; free text has to be split on the first comma to get the same two.
 */
export const addressOptionLines = (option: AddressOptionLike): { primary: string | undefined; secondary: string | undefined } => {
  const text = typeof option === 'string' ? option : option.description;
  const given = typeof option === 'string' ? undefined : option.structured_formatting;
  return {
    primary: given?.main_text || text?.split(',')[0],
    secondary: given?.secondary_text || text?.split(',').slice(1).join(','),
  };
};
