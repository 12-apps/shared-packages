import * as React from 'react';
import { View } from 'react-native';

import { alertStyle } from './AddressAutocomplete.look.native';
import { AddressField, FailureAlert, HelpLine, sharedFieldProps, Suggestion } from './AddressAutocomplete.parts.native';
import { addressOptionLabel, resolveAddressBaseProps, type ResolvedAddressProps } from './AddressAutocomplete.rules';
import type { AddressAutocompleteProps, AddressServices } from './AddressAutocomplete.types.native';
import { useAddressServices } from './address-services.native';
import { needsMoreText, useAddressField, type AddressFieldState } from './useAddressField.native';
import type { AddressAutocompleteCopy } from '../../../copy';
import { EN_US_ADDRESS_AUTOCOMPLETE_COPY } from '../../../en-US.form';
import type { KeepsTouch } from '../../../platform/control-press';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { resolveLabels } from '../../../utils/resolve-labels';
import { Alert } from '../../data-display/Alert/Alert.native';
import { FieldWithList } from '../field-list/FieldWithList.native';
import type { FieldListMessage, FieldListRow } from '../field-list/FieldWithList.types.native';
import { Input } from '../Input/Input.native';

type Messages = Required<AddressAutocompleteCopy>;
type FieldProps = ResolvedAddressProps<AddressAutocompleteProps>;

const EMPTY_LIST = 'address-suggestions-empty';

/** What the list says in place of suggestions. A failed search is not an empty answer: the field says what went wrong. */
function messageOf(state: AddressFieldState, messages: Messages): FieldListMessage | undefined {
  if (state.rows.length > 0 || state.failure !== null) return undefined;
  if (state.pending === 'suggestions') return { text: messages.loadingSuggestions, busy: true };
  if (needsMoreText(state.text)) return { text: messages.typeToSearch, testID: EMPTY_LIST };
  return state.answered ? { text: messages.noAddressesFound, testID: EMPTY_LIST } : undefined;
}

function rowsOf(state: AddressFieldState, optionId: (index: number) => string): FieldListRow[] {
  return state.rows.map((prediction, index) => ({
    // A provider may give one place twice.
    key: `${prediction.place_id}-${index}`,
    id: optionId(index),
    content: <Suggestion prediction={prediction} />,
    selected: index === state.activeIndex,
    onPick: () => state.pick(prediction),
    testID: `address-suggestion-${index}`,
  }));
}

/** How many there are, then the one under the cursor. */
function spokenOf(state: AddressFieldState): string {
  const count = String(state.rows.length);
  const active = state.rows[state.activeIndex];
  return active === undefined ? count : `${count}, ${addressOptionLabel(active)}`;
}

/** The field with its list, over the services the app bound. */
function BoundField({ props, services, messages }: { props: FieldProps; services: AddressServices; messages: Messages }): React.JSX.Element {
  const { defaultValue, restrictions, onSelect, disabled } = props;
  const state = useAddressField({ services, messages, defaultValue, restrictions, onSelect, disabled });
  const id = React.useId();
  const listId = `${id}-list`;
  const helpId = `${id}-help`;
  const optionId = (index: number): string => `${id}-option-${index}`;
  const message = messageOf(state, messages);
  const listed = state.open && !disabled && (state.rows.length > 0 || message !== undefined);
  return (
    <>
      <FieldWithList
        open={listed}
        onDismiss={state.closeList}
        listId={listId}
        label={props.label || undefined}
        rows={rowsOf(state, optionId)}
        activeIndex={state.activeIndex}
        onHover={state.setActiveIndex}
        message={message}
        spoken={message?.text ?? spokenOf(state)}
        paperTestID="address-suggestions-dropdown"
      >
        <AddressField
          props={props}
          state={state}
          listed={listed}
          listId={listId}
          activeId={state.activeIndex === -1 ? undefined : optionId(state.activeIndex)}
          helpId={helpId}
          loadingLabel={messages.loadingSuggestions}
        />
      </FieldWithList>
      <HelpLine id={helpId} failure={state.failure} props={props} />
      {state.failure === null ? null : <FailureAlert text={state.failure} />}
    </>
  );
}

/** The app bound no services: the field stands off and says so, as the web's does when Google Maps never came. */
function UnboundField({ props, messages }: { props: FieldProps; messages: Messages }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <>
      <Input
        {...sharedFieldProps(props)}
        value={props.defaultValue}
        error
        disabled
        helperText={messages.mapsApiLoadFailed}
        accessibilityHint={messages.mapsApiLoadFailed}
      />
      <Alert testID="address-alert" variant="danger" animate={false} style={alertStyle(theme)}>
        {messages.mapsLoadFailed}
      </Alert>
    </>
  );
}

/**
 * The native `AddressAutocomplete`: the web's field over whatever finds the
 * app's addresses, which the app binds once with `AddressServicesProvider`.
 */
export function AddressAutocomplete(rawProps: AddressAutocompleteProps): React.JSX.Element {
  const props = resolveAddressBaseProps(rawProps);
  const messages = resolveLabels(EN_US_ADDRESS_AUTOCOMPLETE_COPY, props.copy);
  const services = useAddressServices();
  return (
    <View testID="address-autocomplete-container">
      {services === null ? (
        <UnboundField props={props} messages={messages} />
      ) : (
        <BoundField props={props} services={services} messages={messages} />
      )}
    </View>
  );
}

(AddressAutocomplete as KeepsTouch).keepsItsTouch = true;
(AddressAutocomplete as InlineLevel).inlineLevel = false;
AddressAutocomplete.displayName = 'AddressAutocomplete';
