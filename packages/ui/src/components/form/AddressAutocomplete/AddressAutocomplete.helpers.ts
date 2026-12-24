import { resolveAddressBaseProps, type ResolvedAddressProps as ResolvedProps } from './AddressAutocomplete.rules';
import type { AddressAutocompleteProps } from './AddressAutocomplete.types';

export { addressOptionLabel, isSameAddressOption, MIN_QUERY_LENGTH } from './AddressAutocomplete.rules';

export type ResolvedAddressProps = ResolvedProps<AddressAutocompleteProps>;

export const resolveAddressProps = (props: AddressAutocompleteProps): ResolvedAddressProps => resolveAddressBaseProps(props);
