import * as React from 'react';
import {
  Platform,
  StyleSheet,
  TextInput,
  View,
  type LayoutChangeEvent,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { separatorCount, startsGroup } from './InputOTP.core';
import { useNativeOtpDigits } from './InputOTP.hooks.native';
import {
  OTP_BORDER,
  OTP_FIT_GAP_PX,
  OTP_FIT_GROUP_GAP_PX,
  OTP_FIT_MIN_HEIGHT_PX,
  OTP_FIT_MIN_WIDTH_PX,
  OTP_FONT_PX,
  OTP_GAP_PX,
  OTP_GROUP_GAP_PX,
  otpFitBox,
} from './InputOTP.metrics';
import type { InputOTPProps } from './InputOTP.types.native';
import { NO_BROWSER_OUTLINE } from '../Input/Input.look.native';
import { asPage } from '../../../platform/as-page.native';
import { webAria, webDisabled } from '../../../platform/aria';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import type { UiPaletteKey, UiTheme } from '../../../tokens/theme';
import type { SizeValue } from '../../../tokens/vocabulary';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { KeepsTouch } from '../../../platform/control-press';
import type { InlineLevel } from '../../../platform/inline-level';
import { readsValue, type NoPressRuled } from '../../../platform/takes-no-press';

const PALETTE_KEYS: readonly UiPaletteKey[] = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'];

/** The palette slot a `color` names; anything else is `primary`, as on the web. */
function accentOf(theme: UiTheme, color: string): string {
  const key = PALETTE_KEYS.find((candidate) => candidate === color) ?? 'primary';
  return theme.palette[key].main;
}

/**
 * The keypad and the one-time-code fill, the web's `keypadProps` in React
 * Native's words: digits only for `numeric`, and on the FIRST box the hint that
 * lets the phone offer the code from an SMS — `oneTimeCode` on iOS,
 * `sms-otp` on Android.
 */
function keypadProps(variant: string, index: number): Partial<TextInputProps> {
  // A code is not prose: no capital on the first letter, no autocorrect.
  if (variant !== 'numeric') return { autoCapitalize: 'none', autoCorrect: false, spellCheck: false };
  const fill: Partial<TextInputProps> =
    index === 0
      ? Platform.select<Partial<TextInputProps>>({
          ios: { textContentType: 'oneTimeCode', autoComplete: 'one-time-code' },
          android: { autoComplete: 'sms-otp' },
          default: { autoComplete: 'one-time-code' },
        })
      : {};
  return { keyboardType: 'number-pad', inputMode: 'numeric', ...fill };
}

/** The first box takes a whole code in one change (see the web's `slotMaxLength`), except `masked`'s. */
const boxMaxLength = (variant: string, index: number, length: number): number =>
  variant !== 'masked' && index === 0 ? length + 1 : 1;

interface BoxState {
  focused: boolean;
  error: boolean;
  disabled: boolean;
}

/**
 * A box's footprint under `fit="width"`: the measured share of the row once
 * the row has been laid out, and until then a flex share bounded by the same
 * limits, so the first frame already fits the row.
 */
function fitFootprint(side: number, length: number, separators: number, rowWidth: number | null): TextStyle {
  if (rowWidth !== null) return otpFitBox(rowWidth, side, length, separators);
  const height = Math.max(side, OTP_FIT_MIN_HEIGHT_PX);
  return { height, flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: OTP_FIT_MIN_WIDTH_PX, maxWidth: height };
}

/**
 * `fit="width"`'s state: the row's width once laid out (the row takes its
 * parent's whole width), the boxes' footprint from it, and what the row adds —
 * its `onLayout` and the fit style. Without the option, nothing: the boxes keep
 * their square and the row's props are exactly the default's.
 *
 * The share is of the row's OUTER width, so under `fit` the row's `style`
 * should set no horizontal padding and no gap: pad the parent instead.
 */
function useFitWidth(fit: InputOTPProps['fit'], side: number, length: number, separators: number) {
  const [rowWidth, setRowWidth] = React.useState<number | null>(null);
  if (fit !== 'width') return { footprint: undefined, rowLayout: {}, rowStyles: [] };
  return {
    footprint: fitFootprint(side, length, separators, rowWidth),
    rowLayout: { onLayout: (event: LayoutChangeEvent) => setRowWidth(event.nativeEvent.layout.width) },
    rowStyles: [styles.fitRow],
  };
}

/** One box's paint: the web slot's square, border and type, from the same numbers. */
function boxStyle(theme: UiTheme, size: SizeValue, accent: string, state: BoxState, footprint?: TextStyle): TextStyle {
  const side = fieldHeightPx(theme.fieldHeight, size);
  const edge = resolveFieldEdge(theme.palette.divider, theme.palette.background.paper);
  // Error and disabled outrank focus, as in MUI's outlined input (and the native `Input`).
  const borderColor = state.error
    ? theme.palette.danger.main
    : state.disabled
      ? theme.palette.action.disabled
      : state.focused
        ? accent
        : edge;
  return {
    ...(footprint ?? { width: side, height: side }),
    borderRadius: theme.radius.field,
    borderWidth: state.focused ? OTP_BORDER.focused : OTP_BORDER.rest,
    borderColor,
    backgroundColor: theme.palette.background.paper,
    color: state.disabled ? theme.palette.text.disabled : theme.palette.text.primary,
    fontFamily: theme.typography.fontFamily,
    fontSize: OTP_FONT_PX[size],
    fontWeight: '600',
    textAlign: 'center',
    padding: 0,
    // The box's own border marks focus; without this react-native-web adds the
    // browser's `auto` ring inside it as well (FUT-8116).
    ...NO_BROWSER_OUTLINE,
  };
}

/**
 * The native `InputOTP`: one row of boxes, one character each, that moves
 * forward as it is typed, steps back on Backspace in an empty box, and spreads
 * a code the phone fills (or a paste) across every box from the first.
 *
 * The same props as the web one; the row is a `group` named by `aria-label`,
 * each box is `${dataTestId}-slot-${index}`. With `groupSize`, a hidden spacer
 * (`${dataTestId}-separator-${index}`, before box `index`) splits the groups.
 * Gaps against the web:
 * `NATIVE-NOTES.md`.
 */
const Boxes = React.forwardRef<View, InputOTPProps>((props, ref) => {
  const {
    variant = 'numeric',
    color = 'primary',
    size = 'md',
    length = 6,
    value = '',
    onChange,
    onComplete,
    autoFocus = false,
    error = false,
    disabled = false,
    dataTestId,
    fit,
    groupSize,
    style,
    'aria-label': ariaLabel,
  } = props;

  const theme = useUiTheme();
  const accent = accentOf(theme, color);
  const [focusedIndex, setFocusedIndex] = React.useState<number | null>(null);
  const separators = separatorCount(length, groupSize);
  const { footprint, rowLayout, rowStyles } = useFitWidth(fit, fieldHeightPx(theme.fieldHeight, size), length, separators);
  const separatorStyle = fit === 'width' ? styles.fitSeparator : styles.separator;
  const { digits, boxRefs, handleChangeText, handleKey } = useNativeOtpDigits({
    variant,
    length,
    value,
    onChange,
    onComplete,
  });

  return (
    <View
      ref={ref}
      testID={dataTestId}
      role="group"
      aria-label={ariaLabel}
      {...rowLayout}
      style={[styles.row, ...rowStyles, style]}
    >
      {digits.map((digit, index) => (
        <React.Fragment key={index}>
          {startsGroup(index, length, groupSize) && (
            <View
              aria-hidden
              testID={dataTestId ? `${dataTestId}-separator-${index}` : undefined}
              style={separatorStyle}
            />
          )}
          <TextInput
            ref={(element) => {
              boxRefs.current[index] = element;
            }}
            testID={dataTestId ? `${dataTestId}-slot-${index}` : undefined}
            value={variant === 'masked' ? (digit ? '•' : '') : digit}
            onChangeText={(text) => handleChangeText(index, text)}
            onKeyPress={(event) => handleKey(index, event.nativeEvent.key)}
            onFocus={() => setFocusedIndex(index)}
            onBlur={() => setFocusedIndex((current) => (current === index ? null : current))}
            autoFocus={autoFocus && index === 0}
            editable={!disabled}
            aria-disabled={disabled}
            {...webAria({ 'aria-invalid': error })}
            maxLength={boxMaxLength(variant, index, length)}
            style={boxStyle(theme, size, accent, { focused: focusedIndex === index && !disabled, error, disabled }, footprint)}
            {...webDisabled(disabled)}
            {...keypadProps(variant, index)}
          />
        </React.Fragment>
      ))}
    </View>
  );
});

/** A `masked` code is never read. */
(Boxes as NoPressRuled<InputOTPProps>).readsWhenOffAs = ({ variant, value }) => (variant === 'masked' ? {} : readsValue(value));
(Boxes as KeepsTouch).keepsItsTouch = true;
(Boxes as NoPressRuled<InputOTPProps>).coveredWhenOffWith = () => true;
Boxes.displayName = 'InputOTP';
(Boxes as InlineLevel).inlineLevel = false;

/** Its paper is the page's, wherever it is put. */
export const InputOTP = asPage(Boxes);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: OTP_GAP_PX,
  },
  /** `fit="width"`: the parent's whole width, in a column or a row parent, shared at the prototype's gap. */
  fitRow: {
    // Both: `stretch` alone spans a column parent but not a row parent, where
    // the row would shrink to its boxes and collapse them to their minimum.
    alignSelf: 'stretch',
    width: '100%',
    gap: OTP_FIT_GAP_PX,
  } satisfies ViewStyle,
  /** `groupSize`'s spacer between two groups (FUT-6875), on top of the gaps either side. */
  separator: { width: OTP_GROUP_GAP_PX, alignSelf: 'stretch' },
  /** The same under `fit="width"`: the prototype's narrow spacer, taken off the boxes' share. */
  fitSeparator: { width: OTP_FIT_GROUP_GAP_PX, alignSelf: 'stretch' },
});
