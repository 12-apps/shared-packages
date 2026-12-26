import * as React from 'react';
import {
  Text as RNText,
  View,
  type AccessibilityActionEvent,
  type NativeSyntheticEvent,
  type TextInput as RNTextInput,
  type TextInputKeyPressEventData,
} from 'react-native';

import { Input, fieldCovered, fieldDescribingText, fieldOnlyWords, fieldValueRead } from '../Input/Input.native';
import { clamp, formatValue, parseDigits, stepValue } from './NumberField.helpers';
import type { NumberFieldProps } from './NumberField.types.native';
import { webAria } from '../../../platform/aria';
import type { KeepsTouch } from '../../../platform/control-press';
import type { HintRuled } from '../../../platform/own-hint';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { plainText } from '../../../platform/text-children';

const STEP_ACTIONS = [{ name: 'increment' }, { name: 'decrement' }] as const;
const FLUSH = { paddingLeft: 0, paddingRight: 0 } as const;

/** The field's own `hint`, else the one it was handed, as by a `Tooltip` around it. */
const hintOf = (own: string | undefined, handed: string | undefined): string | undefined => own ?? handed;

/**
 * The native `NumberField`: the web's digits-only field on the native `Input`.
 *
 * - The number pad (`inputMode="numeric"`), and a change keeps only its digits,
 *   so a pasted `"1.500 min"` reads `1500`, as on the web.
 * - ArrowUp / ArrowDown move by `step` where a keyboard has them
 *   (react-native-web, a hardware keyboard); a screen reader's increment and
 *   decrement do the same everywhere.
 * - The blur brings a value back inside `min` / `max`; clearing reports `null`.
 */
export const NumberField = React.forwardRef<RNTextInput, NumberFieldProps>(function NumberField(props, ref) {
  const { value, onChange, min, max, step = 1, suffix, hint, flush = false, onBlur, onKeyPress, inputStyle, ...rest } = props;
  const theme = useUiTheme();
  const suffixId = `number-field-${React.useId().replace(/:/g, '')}-suffix`;
  const describedBy = [rest['aria-describedby'], suffix == null ? undefined : suffixId].filter(Boolean).join(' ');

  const commit = React.useCallback(
    (next: number | null) => {
      if (next !== value) onChange(next);
    },
    [value, onChange],
  );
  const stepBy = (direction: 1 | -1): void => commit(stepValue(value, direction, step, { min, max }));

  const handleKeyPress = (event: NativeSyntheticEvent<TextInputKeyPressEventData>): void => {
    onKeyPress?.(event);
    if (event.nativeEvent.key === 'ArrowUp') stepBy(1);
    else if (event.nativeEvent.key === 'ArrowDown') stepBy(-1);
  };
  const handleAction = (event: AccessibilityActionEvent): void => {
    if (event.nativeEvent.actionName === 'increment') stepBy(1);
    else if (event.nativeEvent.actionName === 'decrement') stepBy(-1);
  };

  return (
    <Input
      ref={ref}
      {...rest}
      type="number"
      inputMode="numeric"
      autoComplete="off"
      value={formatValue(value)}
      onChangeText={(text) => commit(parseDigits(text))}
      onBlur={(event) => {
        if (value !== null) commit(clamp(value, { min, max }));
        onBlur?.(event);
      }}
      onKeyPress={handleKeyPress}
      accessibilityHint={hintOf(hint, rest.accessibilityHint)}
      accessibilityActions={STEP_ACTIONS}
      onAccessibilityAction={handleAction}
      role="spinbutton"
      aria-valuenow={value ?? undefined}
      aria-valuemin={min}
      aria-valuemax={max}
      {...(describedBy === '' ? {} : webAria({ 'aria-describedby': describedBy }))}
      inputStyle={flush ? [FLUSH, inputStyle] : inputStyle}
      endAdornment={
        suffix == null ? undefined : plainText(suffix) !== null ? (
          <RNText nativeID={suffixId} style={{ color: theme.palette.text.secondary, fontFamily: theme.typography.fontFamily }}>
            {plainText(suffix)}
          </RNText>
        ) : (
          <View nativeID={suffixId}>{suffix}</View>
        )
      }
    />
  );
});

/** Its `Input` turns off while loading, and a rule on `Input` is not inherited. */
(NumberField as NoPressRuled<NumberFieldProps>).takesNoPressWith = ({ loading }) => loading === true;
(NumberField as NoPressRuled<NumberFieldProps>).readsWhenOffAs = ({ value, placeholder, secureTextEntry }) =>
  fieldValueRead({ value: formatValue(value), placeholder, secureTextEntry });
/** Its `suffix` is drawn as the `Input`'s end adornment, and the rules read it as one. */
const adorned = ({ suffix, startAdornment, loading, helperText }: NumberFieldProps) => ({
  startAdornment,
  endAdornment: suffix,
  loading,
  helperText,
});
(NumberField as HintRuled<NumberFieldProps>).describingTextWith = (props) => fieldDescribingText(adorned(props));
(NumberField as HintRuled<NumberFieldProps>).ownHintWith = ({ hint, accessibilityHint }) => hintOf(hint, accessibilityHint);
(NumberField as KeepsTouch).keepsItsTouch = true;
(NumberField as NoPressRuled<NumberFieldProps>).coveredWhenOffWith = (props) => fieldCovered(adorned(props));
(NumberField as NoPressRuled<NumberFieldProps>).visibleTextWith = (props) =>
  fieldOnlyWords(adorned(props)) ? props.label : undefined;
(NumberField as NoPressRuled<NumberFieldProps>).holdsOwnControlWith = (props) => !fieldCovered(adorned(props));
NumberField.displayName = 'NumberField';
(NumberField as InlineLevel).inlineLevel = ({ fullWidth }) => fullWidth === false;
