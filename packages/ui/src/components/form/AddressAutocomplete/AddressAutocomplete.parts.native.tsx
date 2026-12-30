import * as React from 'react';
import {
  Platform,
  Pressable,
  Text,
  type TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputKeyPressEventData,
} from 'react-native';

import {
  alertStyle,
  LOCATE_SIZE,
  PIN_SIZE,
  pinStyle,
  primaryStyle,
  secondaryStyle,
  suggestionStyle,
  suggestionTextStyle,
} from './AddressAutocomplete.look.native';
import { addressOptionLines, type ResolvedAddressProps } from './AddressAutocomplete.rules';
import type { AddressAutocompleteProps, AddressPrediction } from './AddressAutocomplete.types.native';
import type { AddressFieldState } from './useAddressField.native';
import { Icon } from '../../../icons/Icon.native';
import LocationOn from '../../../icons/glyphs/LocationOn';
import MyLocation from '../../../icons/glyphs/MyLocation';
import { inkedIcon } from '../../../icons/inked-icon.native';
import { useAnnouncement } from '../../../platform/announce.native';
import { webAria, webKeepsFocus } from '../../../platform/aria';
import { tapReach } from '../../../platform/tap-reach';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Alert } from '../../data-display/Alert/Alert.native';
import { adornmentInk, disabledMark, helperStyle } from '../Input/Input.look.native';
import { Input, Line, Spinner } from '../Input/Input.native';

type KeyPress = NativeSyntheticEvent<TextInputKeyPressEventData>;
type FieldProps = ResolvedAddressProps<AddressAutocompleteProps>;

/** A suggestion: the pin, the street line and the rest of the address, each on as many lines as it needs. */
export function Suggestion({ prediction }: { prediction: AddressPrediction }): React.JSX.Element {
  const theme = useUiTheme();
  const { primary, secondary } = addressOptionLines(prediction);
  return (
    <View style={suggestionStyle(theme)}>
      <View style={pinStyle(theme)}>
        <Icon glyph={LocationOn} size={PIN_SIZE} color={theme.palette.text.secondary} />
      </View>
      <View testID="address-prediction-text" style={suggestionTextStyle}>
        <Text style={primaryStyle(theme)}>{primary}</Text>
        {secondary ? <Text style={secondaryStyle(theme)}>{secondary}</Text> : null}
      </View>
    </View>
  );
}

type FieldVariant = NonNullable<FieldProps['variant']>;

/** The caller's icon in the ink the field gives the words beside its value. */
function StartIcon({ icon, variant, disabled }: { icon: React.ReactNode; variant: FieldVariant; disabled: boolean }): React.JSX.Element {
  const ink = adornmentInk(useUiTheme(), variant, disabled);
  return <>{renderTextChildren(inkedIcon(icon, ink), { color: ink })}</>;
}

interface LocateButtonProps {
  label: string;
  variant: FieldVariant;
  disabled: boolean;
  onPress: () => void;
  focusField: () => void;
}

/**
 * The spinner takes this button's place, so a focus it held goes to the field
 * first, as on the web, or it would fall to the page. A touch gives the button
 * no focus, so it moves none and brings no keyboard up.
 */
function LocateButton({ label, variant, disabled, onPress, focusField }: LocateButtonProps): React.JSX.Element {
  const theme = useUiTheme();
  const ink = disabled ? disabledMark(theme, variant, theme.palette.action.disabled) : adornmentInk(theme, variant, false);
  const focused = React.useRef(false);
  return (
    <Pressable
      role="button"
      aria-label={label}
      aria-disabled={disabled}
      disabled={disabled}
      onFocus={() => void (focused.current = true)}
      onBlur={() => void (focused.current = false)}
      onPress={() => {
        if (focused.current) focusField();
        onPress();
      }}
      hitSlop={tapReach(LOCATE_SIZE)}
      testID="address-current-location-button"
      {...webKeepsFocus()}
    >
      <Icon glyph={MyLocation} size={LOCATE_SIZE} color={ink} />
    </Pressable>
  );
}

interface EndMarkProps {
  props: FieldProps;
  state: AddressFieldState;
  loadingLabel: string;
  focusField: () => void;
}

/** The spinner while anything is on its way, else the location button of a field that has one. */
function EndMark({ props, state, loadingLabel, focusField }: EndMarkProps): React.JSX.Element | null {
  const theme = useUiTheme();
  if (state.pending !== null) {
    return <Spinner color={theme.palette.text.secondary} testID="address-loading" label={loadingLabel} />;
  }
  if (!props.getCurrentLocation) return null;
  return (
    <LocateButton
      label={props.copy.useCurrentLocation}
      variant={props.variant ?? 'outlined'}
      disabled={props.disabled}
      onPress={state.locate}
      focusField={focusField}
    />
  );
}

/** A key that belongs to an input method still composing a character, which only a browser says. */
const isComposing = (event: KeyPress): boolean => (event.nativeEvent as { isComposing?: boolean }).isComposing === true;

/** The arrows and Escape of a keyboard. The return key is heard in `onSubmitEditing` alone, once on each platform. */
function onFieldKey(event: KeyPress, state: AddressFieldState): void {
  if (isComposing(event)) return;
  const answers: Record<string, (() => void) | undefined> = {
    ArrowDown: () => state.step(1),
    ArrowUp: () => state.step(-1),
    Escape: state.open ? state.closeList : undefined,
  };
  const answer = answers[event.nativeEvent.key];
  if (answer === undefined) return;
  event.preventDefault();
  answer();
}

/** What the field takes from the caller's props, whether it works or stands off. */
export function sharedFieldProps(props: FieldProps): Partial<React.ComponentProps<typeof Input>> {
  const { variant, floating, placeholder, required, fullWidth, icon = <Icon glyph={LocationOn} /> } = props;
  const label = props.label || undefined;
  return {
    testID: 'address-input',
    type: 'text',
    variant,
    label: floating ? undefined : label,
    'aria-label': label,
    placeholder,
    required,
    fullWidth,
    startAdornment: icon ? <StartIcon icon={icon} variant={variant ?? 'outlined'} disabled={props.disabled} /> : undefined,
  };
}

interface AddressFieldProps extends Omit<EndMarkProps, 'focusField'> {
  /** The list is on the screen, so its ids exist. */
  listed: boolean;
  listId: string;
  /** The element id of the row under the cursor. */
  activeId: string | undefined;
  helpId: string;
}

/** The combobox: the native `Input`, with the web field's two adornments. */
export function AddressField({ props, state, listed, listId, activeId, helpId, loadingLabel }: AddressFieldProps): React.JSX.Element {
  const { disabled, helperText, accessibilityHint } = props;
  const input = React.useRef<TextInput>(null);
  return (
    <Input
      ref={input}
      {...sharedFieldProps(props)}
      value={state.text}
      error={props.error || state.failure !== null}
      disabled={disabled}
      onChangeText={state.changeText}
      // The focus the location button hands over opens nothing, also when a device tells of it late.
      onFocus={state.pending === 'address' ? undefined : state.openList}
      // A press on a field that kept the focus opens a list that was closed.
      onPress={disabled ? undefined : state.openList}
      onBlur={state.closeList}
      onKeyPress={(event) => onFieldKey(event, state)}
      onSubmitEditing={state.submit}
      // Its own suggestions, never the platform's over them.
      autoComplete="off"
      autoCorrect={false}
      role="combobox"
      aria-expanded={listed}
      // A device has no `aria-describedby`: it reads the same words as the field's hint.
      accessibilityHint={[state.failure ?? helperText, accessibilityHint].filter(Boolean).join(' ') || undefined}
      {...webAria({
        'aria-autocomplete': 'list',
        'aria-controls': listed ? listId : undefined,
        'aria-activedescendant': listed ? activeId : undefined,
        'aria-describedby': helpId,
      })}
      endAdornment={
        <EndMark props={props} state={state} loadingLabel={loadingLabel} focusField={() => input.current?.focus()} />
      }
    />
  );
}

interface HelpLineProps {
  id: string;
  /** The field's own error, which wins over the caller's words. */
  failure: string | null;
  props: FieldProps;
}

/**
 * The line under the field. The field's own error is said as it comes: Android
 * has a live region here, iOS is told outright, and a browser has the alert below.
 */
export function HelpLine({ id, failure, props }: HelpLineProps): React.JSX.Element {
  const theme = useUiTheme();
  const { variant, disabled, error, helperText } = props;
  const style = helperStyle(theme, variant, 'md', { focused: false, error: error || failure !== null, warning: false, disabled });
  useAnnouncement(failure ?? '', 'polite');
  return (
    <View id={id}>
      <View aria-live={Platform.OS === 'web' ? undefined : 'polite'}>
        <Line text={failure ?? undefined} style={style} />
      </View>
      {failure === null ? <Line text={helperText || undefined} style={style} /> : null}
    </View>
  );
}

/** The same error in a wash of its own. On a device the line above it says it, and this one stays quiet. */
export function FailureAlert({ text }: { text: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Alert
      testID="address-alert"
      variant="warning"
      animate={false}
      style={alertStyle(theme)}
      {...(Platform.OS === 'web' ? {} : { 'aria-live': 'off' as const })}
    >
      {text}
    </Alert>
  );
}
