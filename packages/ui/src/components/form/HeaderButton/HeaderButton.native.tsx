import * as React from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { Button, paintFor } from '../Button/Button.native';
import type { ButtonVariant } from '../Button/Button.base';
import { BUTTON_FONT_WEIGHT, BUTTON_LINE_HEIGHT, buttonPalette } from '../Button/Button.metrics';
import { OnFill } from '../../layout/Box/on-fill.native';
import { inkedIcon } from '../../../icons/inked-icon.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { tooltipHint, type TooltipHold, type TooltipHoldRuled } from '../../../platform/tooltip-press';
import { useBreakpointDown } from '../../../provider/use-breakpoint.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import type { UiTheme } from '../../../tokens/theme';
import type { ColorValue } from '../../../tokens/vocabulary';
import {
  HEADER_BUTTON_COLLAPSE_BELOW,
  HEADER_BUTTON_DISABLED_ICON_OPACITY,
  HEADER_BUTTON_FONT_SIZE,
  HEADER_BUTTON_GAP_UNITS,
  HEADER_BUTTON_MIN_TAP,
  HEADER_BUTTON_PADDING_UNITS,
} from './HeaderButton.metrics';
import type { HeaderButtonColor, HeaderButtonProps, HeaderButtonVariant } from './HeaderButton.types.native';

const VARIANTS: Record<HeaderButtonVariant, ButtonVariant> = { contained: 'solid', outlined: 'outline', text: 'text' };

/** MUI's names in the house vocabulary; `inherit` takes the neutral paint. */
const COLORS: Record<HeaderButtonColor, ColorValue> = {
  inherit: 'neutral',
  primary: 'primary',
  secondary: 'secondary',
  success: 'success',
  error: 'danger',
  info: 'info',
  warning: 'warning',
};

/** The type of a button's own words, in `color`. */
const typeIn = (theme: UiTheme, color: string): TextStyle => ({
  color,
  fontFamily: theme.typography.fontFamily,
  fontSize: HEADER_BUTTON_FONT_SIZE,
  lineHeight: HEADER_BUTTON_FONT_SIZE * BUTTON_LINE_HEIGHT,
  fontWeight: String(BUTTON_FONT_WEIGHT) as TextStyle['fontWeight'],
});

/**
 * The label of a `text` button that inherits: the page's own ink, which the
 * native `Button` has no colour for (its neutral is a grey).
 */
function InheritedLabel({ theme, disabled, children }: { theme: UiTheme; disabled: boolean | undefined; children: React.ReactNode }): React.JSX.Element {
  const { action, text } = theme.palette;
  return (
    <Text numberOfLines={1} style={typeIn(theme, disabled ? action.disabled : text.primary)}>
      {children}
    </Text>
  );
}

/** The text of a label made only of strings and numbers, for the name. */
const nameOf = (text: React.ReactNode): string | undefined => {
  const parts = React.Children.toArray(text);
  const textual = parts.length > 0 && parts.every((part) => typeof part === 'string' || typeof part === 'number');
  return textual ? parts.join('') : undefined;
};

/**
 * The ink a button draws its icons in: React Native has no `currentColor` for a
 * glyph to take. A disabled button draws them in the page's ink, and fades them.
 */
export function headerButtonInk(
  theme: UiTheme,
  { variant = 'contained', color = 'primary', disabled }: Pick<HeaderButtonProps, 'variant' | 'color' | 'disabled'>,
): string {
  if (disabled || (color === 'inherit' && variant === 'text')) return theme.palette.text.primary;
  const house = COLORS[color];
  return String(paintFor(theme, VARIANTS[variant], house, buttonPalette(theme, house), false).label.color);
}

/** What a contained button paints, at rest or `pressed`: a word its host puts in it (a glyph in `Text`) is calculated on it. */
function fillOf(theme: UiTheme, { variant, color, disabled }: Pick<HeaderButtonProps, 'variant' | 'disabled'> & { color: keyof typeof COLORS }, pressed: boolean): string | undefined {
  if (variant !== 'contained' || disabled) return undefined;
  return String(paintFor(theme, 'solid', COLORS[color], buttonPalette(theme, COLORS[color]), false)[pressed ? 'pressed' : 'container'].backgroundColor);
}

/** {@link fillOf} now, and the handlers that tell it of a finger on the button. */
function useFill(props: Parameters<typeof fillOf>[1], onPressIn: TooltipHold['onPressIn']): { fill: string | undefined } & Required<Pick<React.ComponentProps<typeof Button>, 'onPressIn' | 'onPressOut'>> {
  const theme = useUiTheme();
  const [pressed, setPressed] = React.useState(false);
  // A button switched off under the finger never hears it leave.
  if (props.disabled && pressed) setPressed(false);
  return {
    fill: fillOf(theme, props, pressed),
    onPressIn: (event) => {
      setPressed(true);
      onPressIn?.(event);
    },
    onPressOut: () => setPressed(false),
  };
}

/**
 * An icon in the button's ink, faded on a disabled button: a house `Icon` with no
 * colour of its own takes it, words in it (`▾`) get the `Text` React Native needs,
 * and any other element is drawn as given. An empty one draws no cell.
 */
function iconOf(icon: React.ReactNode, type: TextStyle, ink: string, disabled: boolean | undefined): React.JSX.Element | undefined {
  if (plainText(icon) === '') return undefined;
  return (
    <View style={[styles.icon, disabled ? { opacity: HEADER_BUTTON_DISABLED_ICON_OPACITY } : null]}>
      {React.Children.map(renderTextChildren(icon, type, 1), (piece) => inkedIcon(piece, ink))}
    </View>
  );
}

/**
 * The native page-header action: icon and label from the `collapseBelow`
 * breakpoint up, the icon alone below it, named `text` either way. `endIcon`
 * stays in both.
 */
export const HeaderButton = React.forwardRef<View, HeaderButtonProps>(function HeaderButton(props, ref) {
  const {
    text,
    icon,
    endIcon,
    variant = 'contained',
    color = 'primary',
    disabled,
    collapseBelow = HEADER_BUTTON_COLLAPSE_BELOW,
    onClick,
    dataTestId,
    'aria-haspopup': hasPopup,
    'aria-expanded': expanded,
  } = props;
  const { onPressIn, onLongPress } = props as TooltipHold;
  // The id a `Tooltip` gives its trigger.
  const { testID } = props as { testID?: string };
  const theme = useUiTheme();
  const collapsed = useBreakpointDown(collapseBelow);
  const tap = Math.max(HEADER_BUTTON_MIN_TAP, fieldHeightPx(theme.fieldHeight, 'md'));
  const padding = theme.spacing(HEADER_BUTTON_PADDING_UNITS[collapsed ? 'collapsed' : 'expanded']);
  const inherited = color === 'inherit' && variant === 'text';
  const label = inherited ? (
    <InheritedLabel theme={theme} disabled={disabled}>
      {text}
    </InheritedLabel>
  ) : (
    text
  );
  const shown = collapsed ? undefined : label;
  const ink = headerButtonInk(theme, { variant, color, disabled });
  const { fill, ...press } = useFill({ variant, color, disabled }, onPressIn);
  const drawIcon = (given: React.ReactNode): React.JSX.Element | undefined => {
    const drawn = iconOf(given, typeIn(theme, ink), ink, disabled);
    return drawn && <OnFill fill={fill}>{drawn}</OnFill>;
  };
  const end = drawIcon(endIcon);
  return (
    <Button
      ref={ref}
      variant={VARIANTS[variant]}
      color={COLORS[color]}
      icon={drawIcon(icon)}
      disabled={disabled}
      onClick={onClick}
      {...press}
      onLongPress={onLongPress}
      accessibilityHint={tooltipHint(props)}
      dataTestId={dataTestId}
      {...(testID !== undefined && { testID })}
      aria-label={nameOf(text)}
      aria-haspopup={hasPopup}
      aria-expanded={expanded}
      minTapHeight={HEADER_BUTTON_MIN_TAP}
      style={{ minWidth: tap, paddingHorizontal: padding, gap: theme.spacing(HEADER_BUTTON_GAP_UNITS) }}
    >
      {end === undefined ? (
        shown
      ) : (
        <>
          {shown}
          {end}
        </>
      )}
    </Button>
  );
});

HeaderButton.displayName = 'HeaderButton';
(HeaderButton as InlineLevel).inlineLevel = true;
(HeaderButton as TooltipHoldRuled).takesTooltipHold = true;

const styles = StyleSheet.create({
  icon: { flexDirection: 'row', alignItems: 'center' },
});
