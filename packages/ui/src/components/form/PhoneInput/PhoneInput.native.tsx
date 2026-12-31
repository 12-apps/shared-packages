import * as React from 'react';
import { View } from 'react-native';

import { countryDisplayName } from './countries';
import { CountrySelector } from './PhoneInput.country.native';
import { resolvePhoneInputProps, resolveValidation, usePhoneNumber } from './PhoneInput.logic';
import { PHONE_INPUT_TEXT } from './PhoneInput.metrics';
import type { PhoneInputProps } from './PhoneInput.types.native';
import { Icon } from '../../../icons/Icon.native';
import Phone from '../../../icons/glyphs/Phone';
import { inkedIcon } from '../../../icons/inked-icon.native';
import { useAnnouncement } from '../../../platform/announce.native';
import { webAria } from '../../../platform/aria';
import type { KeepsTouch } from '../../../platform/control-press';
import type { InlineLevel } from '../../../platform/inline-level';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { markOnPaint, wordOnPaint } from '../../../tokens/painted-ground';
import { fieldPaints, helperStyle } from '../Input/Input.look.native';
import { Input, Line, fieldCovered } from '../Input/Input.native';

type FieldVariant = NonNullable<PhoneInputProps['variant']>;

/** The trailing icon, which turns green once the number validates; none for a caller that passes `null`. */
function ValidityIcon({ icon, isValid, variant }: { icon: React.ReactNode; isValid: boolean; variant: FieldVariant }): React.JSX.Element {
  const theme = useUiTheme();
  const { success, text } = theme.palette;
  const paints = fieldPaints(theme, variant);
  const ink = isValid ? markOnPaint(theme, success, paints) : wordOnPaint(theme, text.secondary, paints);
  return <View testID="phone-input-icon">{renderTextChildren(inkedIcon(icon, ink), { color: ink })}</View>;
}

/**
 * The line under the field. An error is a live region, for it comes as the
 * person leaves the field; the helper text is only drawn, and read with the field.
 */
function HelpLine({
  id,
  text,
  hasError,
  variant,
  disabled,
}: {
  id: string;
  text: string | undefined;
  hasError: boolean;
  variant: FieldVariant;
  disabled: boolean;
}): React.JSX.Element {
  const theme = useUiTheme();
  const words = text || undefined;
  const line = <Line text={words} style={helperStyle(theme, variant, 'md', { focused: false, error: hasError, warning: false, disabled })} />;
  useAnnouncement(hasError ? (words ?? '') : '', 'polite');
  return (
    <View id={id}>
      <View aria-live="polite">{hasError ? line : null}</View>
      {hasError ? null : line}
    </View>
  );
}

/**
 * The native `PhoneInput`: the web's rules (`PhoneInput.logic.ts`) on the native
 * `Input`, with the native `DropdownMenu` as its list of countries.
 *
 * The line under the field is drawn here and not by the `Input`, so that an
 * error is said when it appears and a browser finds it by `aria-describedby`.
 */
export function PhoneInput(props: PhoneInputProps): React.JSX.Element {
  const { copy, accessibilityHint } = props;
  const { variant, label, placeholder, icon, defaultValue, countryCode, floating, onChange, helper, error, errorMessage, disabled, required, fullWidth } = {
    icon: <Icon glyph={Phone} />,
    ...resolvePhoneInputProps(props),
  };
  const { value, selectedCountry, isValid, isFocused, setIsFocused, selectCountry, changeText, leaveField } = usePhoneNumber({
    defaultValue,
    initialCountryCode: countryCode,
    onChange,
  });
  const { hasError, helperText } = resolveValidation({
    error,
    errorMessage,
    isValid,
    value,
    isFocused,
    helper,
    countryName: selectedCountry && countryDisplayName(selectedCountry, copy.countryName),
    copy,
  });
  const helpId = React.useId();

  return (
    <View testID="phone-input-container">
      <Input
        testID="phone-input-field"
        type="tel"
        variant={variant}
        label={floating ? undefined : label || undefined}
        aria-label={label || undefined}
        placeholder={placeholder}
        value={value}
        error={hasError}
        disabled={disabled}
        required={required}
        fullWidth={fullWidth}
        inputStyle={{ letterSpacing: PHONE_INPUT_TEXT.letterSpacing }}
        onChangeText={changeText}
        onFocus={() => setIsFocused(true)}
        onBlur={leaveField}
        // A device has no `aria-describedby`: it reads the same words as the field's hint.
        accessibilityHint={[helperText, accessibilityHint].filter(Boolean).join(' ') || undefined}
        {...webAria({ 'aria-describedby': helpId })}
        startAdornment={<CountrySelector copy={copy} country={selectedCountry} disabled={disabled} variant={variant} onSelect={selectCountry} />}
        endAdornment={icon ? <ValidityIcon icon={icon} isValid={isValid} variant={variant} /> : undefined}
      />
      <HelpLine id={helpId} text={helperText} hasError={hasError} variant={variant} disabled={disabled} />
    </View>
  );
}

// Off, its country list is off too: only an `icon` of the caller's with a press of its own still works.
(PhoneInput as NoPressRuled<PhoneInputProps>).coveredWhenOffWith = ({ icon }) => fieldCovered({ endAdornment: icon });
(PhoneInput as NoPressRuled<PhoneInputProps>).holdsOwnControlWith = ({ icon }) => !fieldCovered({ endAdornment: icon });
(PhoneInput as KeepsTouch).keepsItsTouch = true;
(PhoneInput as InlineLevel).inlineLevel = false;
PhoneInput.displayName = 'PhoneInput';
