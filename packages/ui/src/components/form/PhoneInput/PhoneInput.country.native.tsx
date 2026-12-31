import * as React from 'react';
import { Keyboard, Pressable, Text as RNText } from 'react-native';

import { countriesByDisplayName, countryDisplayName } from './countries';
import { PHONE_INPUT_MENU, PHONE_INPUT_OPTION, PHONE_INPUT_SELECTOR as SELECTOR } from './PhoneInput.metrics';
import type { CountryData, PhoneInputProps } from './PhoneInput.types.native';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import { tapReach } from '../../../platform/tap-reach';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { iconOnPaint, type Paints, washOnPaint, wordOnPaint } from '../../../tokens/painted-ground';
import { maybeOver, roleWash } from '../../../tokens/role-paint';
import { DropdownMenu } from '../../navigation/DropdownMenu/DropdownMenu.native';
import type { DropdownMenuItem } from '../../navigation/DropdownMenu/DropdownMenu.types.native';
import type { UiTheme } from '../../../tokens/theme';
import { disabledMark, disabledWord, fieldPaints } from '../Input/Input.look.native';
import { selectedWashAlpha } from '../Select/Select.metrics';

/**
 * The list over the page: the keyboard is put away before it is drawn, which it
 * would cover, and the field that moves as the keyboard goes is measured again.
 */
function useCountryList(): { open: boolean; onOpen: () => void; onClose: () => void } {
  const [open, setOpen] = React.useState(false);
  const [, again] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => {
    if (!open) return undefined;
    const hidden = Keyboard.addListener('keyboardDidHide', again);
    return () => hidden.remove();
  }, [open]);
  return {
    open,
    onOpen: () => {
      Keyboard.dismiss();
      setOpen(true);
    },
    onClose: () => setOpen(false),
  };
}

/** The countries as menu items: the flag, the name, and the dial code at the end of the row. */
function useCountryItems(
  countryName: PhoneInputProps['copy']['countryName'],
  chosen: CountryData | undefined,
  onSelect: (country: CountryData) => void,
): DropdownMenuItem[] {
  const listed = React.useMemo(() => countriesByDisplayName(countryName), [countryName]);
  return listed.map(({ displayName, ...country }) => ({
    id: country.code,
    label: displayName,
    accessibilityLabel: `${displayName} ${country.dial}`,
    icon: <RNText style={{ fontSize: PHONE_INPUT_OPTION.flagSize }}>{country.flag}</RNText>,
    shortcut: country.dial,
    selected: country.code === chosen?.code,
    dataTestId: `country-option-${country.code}`,
    onClick: () => onSelect(country),
  }));
}

/** The wash of a press on the country, which keeps its words their number: inside a filled `Box` the role's own may lie too far from the field for one ink on both. */
const pressWash = (theme: UiTheme, field: Paints): string => {
  const share = selectedWashAlpha(theme);
  return washOnPaint(theme, {
    own: roleWash(theme.palette.primary, share),
    share,
    paints: (wash) => [...field, maybeOver(wash)],
    ink: (paints) => wordOnPaint(theme, theme.palette.text.primary, paints),
  });
};

/** The flag and the dial code before the number, and the list they open. */
export function CountrySelector({
  copy,
  country,
  disabled,
  variant,
  onSelect,
}: {
  copy: PhoneInputProps['copy'];
  country: CountryData | undefined;
  disabled: boolean;
  variant: NonNullable<PhoneInputProps['variant']>;
  onSelect: (country: CountryData) => void;
}): React.JSX.Element {
  const theme = useUiTheme();
  const { open, onOpen, onClose } = useCountryList();
  const items = useCountryItems(copy.countryName, country, onSelect);
  const { palette, typography } = theme;
  const field = fieldPaints(theme, variant);
  const wash = pressWash(theme, field);
  // The flag and the code keep one ink on the field and on the wash of a press over it.
  const paints = [...field, maybeOver(wash)];
  const gap = theme.spacing(SELECTOR.gap);
  const reach = tapReach(SELECTOR.flagSize + 2 * theme.spacing(SELECTOR.paddingY));

  return (
    <DropdownMenu
      testID="country-menu"
      items={items}
      maxHeight={PHONE_INPUT_MENU.maxHeight}
      onOpen={onOpen}
      onClose={onClose}
      trigger={
        <Pressable
          testID="country-selector"
          role="button"
          disabled={disabled}
          aria-disabled={disabled}
          aria-expanded={open}
          {...webAria({ 'aria-haspopup': 'menu' })}
          aria-label={copy.selectCountry}
          // The name says what the button does; the country it stands on is its value.
          accessibilityValue={country && { text: `${countryDisplayName(country, copy.countryName)} ${country.dial}` }}
          hitSlop={{ top: reach, bottom: reach }}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: theme.spacing(SELECTOR.paddingX),
            paddingVertical: theme.spacing(SELECTOR.paddingY),
            borderRadius: theme.radius.field,
            backgroundColor: pressed ? wash : undefined,
          })}
        >
          <RNText testID="country-flag" style={{ fontSize: SELECTOR.flagSize, marginRight: gap, color: wordOnPaint(theme, palette.text.primary, paints) }}>
            {country?.flag}
          </RNText>
          <RNText
            testID="country-dial-code"
            style={{
              fontFamily: typography.fontFamily,
              fontSize: SELECTOR.dialSize,
              marginRight: gap,
              color: disabled ? disabledWord(theme, variant, palette.text.disabled) : wordOnPaint(theme, palette.text.secondary, paints),
            }}
          >
            {country?.dial}
          </RNText>
          <Icon
            name="ArrowDropDown"
            size={SELECTOR.arrowSize}
            color={disabled ? disabledMark(theme, variant, palette.action.disabled) : iconOnPaint(theme, palette.action.active, paints)}
            testID="country-dropdown-icon"
          />
        </Pressable>
      }
    />
  );
}
