import * as React from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  View,
  type GestureResponderEvent,
  type InputModeOptions,
  type StyleProp,
  type TextInputProps as RNTextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { resolveInputProps } from './Input.helpers';
import { FieldPulse } from '../field-pulse.native';
import { fieldOff, InputInternalsContext } from './Input.internal.native';
import { fieldLook, helperStyle, labelStyle, valueTypeStyle, type FieldState } from './Input.look.native';
import { ADORNMENT_GAP, INPUT_GLOW, INPUT_LOADING } from './Input.metrics';
import type { InputProps } from './Input.types.native';
import { holdsControl, nodeHolds } from '../../../platform/node-holds.native';
import { webAria, webClick, webDisabled } from '../../../platform/aria';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import type { KeepsTouch } from '../../../platform/control-press';
import type { HintRuled } from '../../../platform/own-hint';
import { readsValue, type NoPressRuled, type ReadWhenOff } from '../../../platform/takes-no-press';
import { useLabelledBy } from '../../../platform/field-focus.native';
import { useSaidOff } from '../../../platform/kept-focus.native';
import { useTextInputFocusOnMount } from '../../../platform/text-input-focus-on-mount.native';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { textChangeHandler } from '../../../platform/text-change.native';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { InlineLevel } from '../../../platform/inline-level';

/**
 * The keyboard an HTML input `type` asks for.
 *
 * `password` is the only one that is not a keyboard at all — it is React
 * Native's `secureTextEntry`, which react-native-web turns back into
 * `type="password"`. Everything the map does not name (`date`, `file`, `color`)
 * has no React Native equivalent and falls through to a plain text field.
 */
const INPUT_MODE_FOR: Record<string, InputModeOptions> = {
  text: 'text',
  search: 'search',
  email: 'email',
  tel: 'tel',
  url: 'url',
  number: 'numeric',
};

export function typeProps(type: string | undefined): {
  inputMode?: InputModeOptions;
  secureTextEntry?: boolean;
} {
  if (type === 'password') return { secureTextEntry: true };
  const mode = type === undefined ? undefined : INPUT_MODE_FOR[type];
  return mode === undefined ? {} : { inputMode: mode };
}

type SubmitEditing = RNTextInputProps['onSubmitEditing'];

/**
 * A field that takes no typing submits nothing: off (disabled or loading),
 * read-only, or not editable. A device gives such a field no return key, but
 * react-native-web would still hand its Enter to `onSubmitEditing`.
 */
const takesNoSubmit = (off: boolean, own: Pick<RNTextInputProps, 'readOnly' | 'editable'>): boolean =>
  off || own.readOnly === true || own.editable === false;

const MODIFIERS = ['ctrlKey', 'altKey', 'metaKey'] as const;

/**
 * react-native-web hands `onSubmitEditing` the Enter keydown itself; only a
 * bare Enter is a submit (Shift+Enter it already keeps). A device's return
 * key carries no modifier.
 */
function heldModifier(event: Parameters<NonNullable<SubmitEditing>>[0]): boolean {
  const keys: object = event.nativeEvent;
  return MODIFIERS.some((key) => Reflect.get(keys, key) === true);
}

/**
 * What the person types (`onChange`, as the web's event) and the keyboard's
 * return key: the caller's own `onSubmitEditing` first, then its `onSubmit`.
 */
function typedAndSubmitted(
  onChange: InputProps['onChange'],
  onSubmit: (() => void) | undefined,
  own: SubmitEditing,
): Pick<RNTextInputProps, 'onChange' | 'onSubmitEditing'> {
  const typed = textChangeHandler(onChange);
  if (onSubmit === undefined) return { onChange: typed, onSubmitEditing: own };
  return {
    onChange: typed,
    onSubmitEditing: (event) => {
      own?.(event);
      if (!heldModifier(event)) onSubmit();
    },
  };
}

/** MUI's `0 0 15px` halo, 20px and stronger once the field is focused. */
function glowStyle(color: string, focused: boolean): ViewStyle {
  const glow = focused ? INPUT_GLOW.focused : INPUT_GLOW.rest;
  return Platform.select<ViewStyle>({
    android: { elevation: glow.blur / 2 },
    default: {
      shadowColor: color,
      shadowOpacity: glow.alpha,
      shadowRadius: glow.blur,
      shadowOffset: { width: 0, height: 0 },
    },
  });
}

/**
 * An adornment in its own slot, 8px from the value as `InputAdornment` puts it.
 *
 * No `testID`: the web field names ONE element, the `<input>` itself, so the
 * native one names the same element and nothing else. A shared story that
 * counts fields by a test-id prefix (`getAllByTestId(/perf-input-/)`) counts
 * the same number on both renderers only if this holds — the two decorations
 * below keep an id because they exist only while asked for.
 */
function Slot({
  children,
  side,
  ink,
}: {
  children: React.ReactNode;
  side: 'start' | 'end';
  ink: TextStyle;
}): React.JSX.Element | null {
  if (children == null || typeof children === 'boolean') return null;
  // A bare string inside a View throws on a device ("Text strings must be
  // rendered within a <Text>"), which react-native-web forgives (sp#1277 B2):
  // a word or a number goes in the field's own secondary ink, as MUI's
  // `InputAdornment` paints it.
  const content = typeof children === 'string' || typeof children === 'number' ? <RNText style={ink}>{children}</RNText> : children;
  return (
    <View style={[styles.slot, side === 'start' ? { marginRight: ADORNMENT_GAP } : { marginLeft: ADORNMENT_GAP }]}>
      {content}
    </View>
  );
}

/** One line of text under or over the field, or nothing at all. */
export function Line({
  text,
  style,
  onPress,
}: {
  text: string | undefined;
  style: StyleProp<TextStyle>;
  onPress?: () => void;
}): React.JSX.Element | null {
  if (text === undefined) return null;
  return (
    <RNText style={style} onPress={onPress} suppressHighlighting>
      {text}
    </RNText>
  );
}

/** MUI's 20px `CircularProgress` in the end slot; the platform's own arc on a device. */
export function Spinner({
  color,
  testID,
  label,
}: {
  color: string;
  testID: string;
  label: string;
}): React.JSX.Element {
  return (
    <ActivityIndicator
      testID={testID}
      size={Platform.OS === 'ios' ? 'small' : INPUT_LOADING.spinnerSize}
      color={color}
      accessibilityLabel={label}
    />
  );
}

/** MUI's `FormLabel` appends an asterisk to a required field's label. */
function labelText(label: string | undefined, required: boolean): string | undefined {
  if (label === undefined) return undefined;
  return required ? `${label} *` : label;
}

/** The focus flag the border and the label are drawn from, and the handlers that keep it. */
export function useFocusState(
  onFocus: RNTextInputProps['onFocus'],
  onBlur: RNTextInputProps['onBlur'],
): {
  focused: boolean;
  handleFocus: NonNullable<RNTextInputProps['onFocus']>;
  handleBlur: NonNullable<RNTextInputProps['onBlur']>;
} {
  const [focused, setFocused] = React.useState(false);
  return {
    focused,
    handleFocus: (event) => {
      setFocused(true);
      onFocus?.(event);
    },
    handleBlur: (event) => {
      setFocused(false);
      onBlur?.(event);
    },
  };
}

/** What a field says of its own name, hint and handle; an `Input`'s and a `Textarea`'s props both fit. */
type LabelledFieldProps = Pick<
  InputProps,
  'id' | 'aria-label' | 'aria-describedby' | 'label' | 'accessibilityLabel' | 'accessibilityHint' | 'inputRef'
>;

/** A name that says something, or none: `''` is none. */
const nonEmpty = (name: string | undefined): string | undefined => (name ? name : undefined);

/**
 * The field's own ref, handed on to the caller's, and the label's press: the web
 * label is an `htmlFor`, so pressing it focuses the field, unless the field is inert.
 * A `FormLabel` or a `FormMessage` that points at the field by id reaches it the
 * same way; the field's own `label`, name and hint win over theirs.
 * `inputRef` is a second handle on the same field, for a caller that also takes `ref`.
 */
export function useLabelledField(
  ref: React.ForwardedRef<RNTextInput>,
  inactive: boolean,
  props: LabelledFieldProps = {},
): {
  field: React.RefObject<RNTextInput | null>;
  pressLabel: (() => void) | undefined;
  name: string | undefined;
  hint: string | undefined;
} {
  const field = React.useRef<RNTextInput>(null);
  React.useImperativeHandle(ref, () => field.current as RNTextInput, []);
  React.useImperativeHandle(props.inputRef, () => field.current as RNTextInput, []);
  const focus = React.useCallback(() => field.current?.focus(), []);
  const pressLabel = inactive ? undefined : focus;
  const around = useLabelledBy({ id: props.id, describedBy: props['aria-describedby'], focus: pressLabel });
  return {
    field,
    pressLabel,
    // `aria-label` beats `accessibilityLabel` on both renderers, so a caller's must not meet a second name.
    // An empty one names nothing, so it leaves the name to a `FormLabel` pointing here (FUT-8116).
    name: nonEmpty(props['aria-label']) ?? nonEmpty(props.label) ?? (props.accessibilityLabel === undefined ? around.label : undefined),
    hint: props.accessibilityHint ?? around.hint,
  };
}


/** The props that turn the field off. */
const inputTakesNoPress = ({ loading, disabled }: Pick<InputProps, 'loading' | 'disabled'>): boolean =>
  Boolean(loading || disabled);

/**
 * The value a field that is off is read with: the one it is held at, or its
 * placeholder while that is empty. A field that keeps its own says none, since
 * `defaultValue` says where it started and not where it is. A password or a
 * masked field never says what is typed in it.
 */
export function fieldValueRead({ value, placeholder, type, secureTextEntry }: Pick<InputProps, 'value' | 'placeholder' | 'type' | 'secureTextEntry'>): ReadWhenOff {
  if (value === undefined) return {};
  if (value === '') return readsValue(placeholder);
  return type === 'password' || secureTextEntry === true ? {} : readsValue(value);
}

type Adorned = Pick<InputProps, 'startAdornment' | 'endAdornment' | 'loading'>;

/** The adornments drawn: the spinner of a loading field stands where its end adornment would. */
const drawn = ({ startAdornment, endAdornment, loading }: Adorned): React.ReactNode[] => [
  startAdornment,
  loading ? undefined : endAdornment,
];

/** The text drawn around the value: the adornments that are words, then the helper text. */
export const fieldDescribingText = ({ helperText, ...props }: Adorned & Pick<InputProps, 'helperText'>): string | undefined =>
  [...drawn(props).map((node) => nodeHolds(node).words), helperText].filter(Boolean).join(' ') || undefined;

/** Whether no adornment of the field may still work while the field is off. */
export const fieldCovered = (props: Adorned): boolean => !drawn(props).some(holdsControl);

/** Whether the adornments' props tell all they show, so the field's name may stand for them. */
export const fieldOnlyWords = (props: Adorned): boolean => drawn(props).every((node) => nodeHolds(node).words !== null);

/**
 * The native `Input`.
 *
 * The label sits ABOVE the field rather than floating into a notch in its
 * border, because React Native cannot cut a notch in a border — see
 * `NATIVE-NOTES.md`. Everything else is the web field's arithmetic:
 * `Input.look.native.ts` decides the paint, `Input.metrics.ts` holds the
 * numbers, and both renderers read the same table.
 */
export const Input = React.forwardRef<RNTextInput, InputProps>((rawProps, ref) => {
  const {
    variant, size, type, label, error, tone, helperText, startAdornment, endAdornment,
    align, weight, tabularNums, fullWidth, floating: _floating, glow, pulse, loading, loadingLabel = EN_US_UI_LABELS.common.loading, disabled, required,
    style, inputStyle, inputRef: _inputRef, focusOnMount, onSubmit, onSubmitEditing, onClick, onPress, onFocus, onBlur, onChange, ...others
  } = resolveInputProps(rawProps);

  const theme = useUiTheme();
  const { focused, handleFocus, handleBlur } = useFocusState(onFocus, onBlur);
  const inactive = inputTakesNoPress({ loading, disabled });
  const { off, kept, editable } = fieldOff(inactive, React.useContext(InputInternalsContext));
  const { field, pressLabel, name, hint } = useLabelledField(ref, off, rawProps);
  const saidOff = useSaidOff(field, kept);
  useTextInputFocusOnMount(focusOnMount === true, field);
  const state: FieldState = { focused: focused && !off, error, warning: tone === 'warning' && !error, disabled: inactive };
  const look = fieldLook(theme, variant, size, state);

  const idFor = (suffix: string): string => childTestId(others, suffix, 'input');
  const adornmentInk: TextStyle = { color: theme.palette.text.secondary, fontFamily: theme.typography.fontFamily };
  const handlePress = (event: GestureResponderEvent): void => {
    onClick?.(event);
    onPress?.(event);
  };

  return (
    <View
      style={[
        styles.root,
        fullWidth ? styles.fullWidth : styles.auto,
        loading ? styles.loading : null,
        style,
      ]}
    >
      {pulse ? (
        <FieldPulse
          color={theme.palette.primary.main}
          radius={theme.radius.field}
          height={fieldHeightPx(theme.fieldHeight, size)}
          testID={idFor('pulse')}
        />
      ) : null}
      <Line
        text={labelText(label, required)}
        style={labelStyle(theme, variant, size, state)}
        onPress={pressLabel}
      />
      <View style={[look.box, glow ? glowStyle(theme.palette.primary.main, state.focused) : null]}>
        <Slot side="start" ink={adornmentInk}>{startAdornment}</Slot>
        <RNTextInput
          ref={field}
          testID={resolveTestId(others, 'input')}
          style={[look.value, valueTypeStyle({ align, weight, tabularNums }), inputStyle]}
          placeholderTextColor={look.placeholder}
          editable={editable}
          // The web input keeps focus on Enter (a form submits, the caret stays);
          // React Native dismisses the keyboard for a single-line field. A
          // caller wanting the platform behaviour passes its own.
          blurOnSubmit={false}
          aria-disabled={saidOff ?? off}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onPressIn={handlePress}
          {...webClick(handlePress)}
          {...webDisabled(off)}
          {...webAria({ 'aria-invalid': error, 'aria-required': required })}
          {...typeProps(type)}
          {...withoutTestIdProps(others)}
          // After the caller's props: an `aria-label` of `undefined` among them must not erase the name.
          aria-label={name}
          accessibilityHint={hint}
          {...typedAndSubmitted(onChange, takesNoSubmit(off, others) ? undefined : onSubmit, onSubmitEditing)}
        />
        <Slot side="end" ink={adornmentInk}>
          {loading ? <Spinner color={theme.palette.primary.main} testID={idFor('loading')} label={loadingLabel} /> : endAdornment}
        </Slot>
      </View>
      <Line text={helperText} style={helperStyle(theme, variant, size, state)} />
    </View>
  );
});

(Input as NoPressRuled<InputProps>).takesNoPressWith = inputTakesNoPress;
(Input as NoPressRuled<InputProps>).readsWhenOffAs = fieldValueRead;
(Input as HintRuled<InputProps>).describingTextWith = fieldDescribingText;
(Input as KeepsTouch).keepsItsTouch = true;
(Input as NoPressRuled<InputProps>).coveredWhenOffWith = fieldCovered;
// A field that keeps its own value is read from inside: nothing else says what was typed.
(Input as NoPressRuled<InputProps>).visibleTextWith = (props) =>
  // With no `value` of the caller's, what the field shows is its own.
  props.value !== undefined && fieldOnlyWords(props) ? labelText(props.label, props.required === true) : undefined;
(Input as NoPressRuled<InputProps>).holdsOwnControlWith = (props) => !fieldCovered(props);
Input.displayName = 'Input';
(Input as InlineLevel).inlineLevel = ({ fullWidth }) => fullWidth === false;

const styles = StyleSheet.create({
  root: {
    position: 'relative',
  },
  fullWidth: {
    alignSelf: 'stretch',
    width: '100%',
  },
  auto: {
    alignSelf: 'flex-start',
  },
  loading: {
    opacity: INPUT_LOADING.opacity,
  },
  slot: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
