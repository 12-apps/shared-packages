import type { TextStyle, ViewStyle } from 'react-native';

import type { NavigationMenuBaseProps } from './NavigationMenu.base';
import { RAIL_WIDTH } from './NavigationMenu.metrics';
import { alpha, blend } from '../../../tokens/color';
import { ATTENTION_INK } from '../../../tokens/ink.core';
import { inkOver } from '../../../tokens/ink-over';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { BLACK, WHITE, drop } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { focusRing } from '../../layout/SettingsLayout/SettingsLayout.shell.native';
import { openInk } from '../../layout/SettingsLayout/SettingsLayout.look.native';

type Variant = NonNullable<NavigationMenuBaseProps['variant']>;
type Size = NonNullable<NavigationMenuBaseProps['size']>;
export type Accent = NonNullable<NavigationMenuBaseProps['color']>;

/** How the rows of one list are drawn. */
export interface RowLook {
  readonly variant: Variant;
  readonly size: Size;
  /** The row is its icon alone. */
  readonly collapsed: boolean;
  readonly minimal: boolean;
  /** The colour of the accents: the washes, the open ink and the strips. */
  readonly color: Accent;
}

/** What one row is drawn for. */
export interface RowState {
  readonly active: boolean;
  readonly disabled: boolean;
  readonly pressed: boolean;
  readonly focused: boolean;
  /** Its submenu is open: in place, or in a flyout. */
  readonly open?: boolean;
}

interface SizeStep {
  /** In spacing units. */
  readonly paddingY: number;
  readonly paddingX: number;
  readonly iconScale: number;
  readonly type: 'body1' | 'body2' | 'h6';
}

const MEDIUM: SizeStep = { paddingY: 1, paddingX: 2, iconScale: 1, type: 'body1' };
const SIZES: Partial<Record<Size, SizeStep>> = {
  sm: { paddingY: 1, paddingX: 1.5, iconScale: 0.85, type: 'body2' },
  lg: { paddingY: 2, paddingX: 2.5, iconScale: 1.15, type: 'h6' },
};
/** As on the web, `xs` and `xl` are drawn as `md`. */
const sizeStep = (size: Size): SizeStep => SIZES[size] ?? MEDIUM;

/** The width an icon is centred in, so that labels line up under one another. */
const ICON_SLOT = 40;
/** The smallest side of anything a finger presses. */
const TOUCH_TARGET = 44;
const COLLAPSED_ROW_HEIGHT = 56;
const BADGE_SIZE = 20;
export const BADGE_RADIUS = BADGE_SIZE / 2;

/** The accent's three uses: the washes and strips, the ink of what is open, and the thin lines. */
interface AccentInk {
  readonly main: string;
  readonly ink: string;
  readonly line: string;
}

/**
 * `primary` is the look the menu always had. `secondary` draws it in the theme's
 * secondary, its ink the shade that reads on the paper of the mode; `neutral` in
 * the text and divider colours.
 */
export function accentOf(theme: UiTheme, color: Accent): AccentInk {
  const { palette } = theme;
  if (color === 'neutral') return { main: palette.text.primary, ink: palette.text.primary, line: palette.divider };
  if (color === 'secondary') {
    const { secondary, mode } = palette;
    return { main: secondary.main, ink: secondary[mode === 'dark' ? 'light' : 'dark'], line: secondary.main };
  }
  return { main: palette.primary.main, ink: openInk(theme), line: palette.primary.main };
}

/** The web's gradients as one flat tint each: their middle. */
const WASH = { active: 0.125, pressed: 0.115, activePressed: 0.2, bar: 0.06 } as const;

const fill: ViewStyle = { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 };

const SHADOWS: Record<Variant, readonly [offsetY: number, blur: number, opacity: number]> = {
  horizontal: [8, 32, 0.08],
  vertical: [12, 40, 0.1],
  mega: [20, 60, 0.12],
};

/** The corners of the opaque sheet: `mega` alone clips it to its own. */
const cornerRadius = (theme: UiTheme, variant: Variant): number =>
  variant === 'mega' ? theme.spacing(3) : theme.radius.md;

/** The menu's box: its width, its height and its shadow. */
export function shellStyle(theme: UiTheme, { variant, collapsed, minimal }: RowLook): ViewStyle {
  const [offsetY, blur, opacity] = SHADOWS[variant];
  return {
    maxWidth: '100%',
    ...(variant === 'vertical'
      ? { width: collapsed ? RAIL_WIDTH.collapsed : RAIL_WIDTH.open, height: '100%' }
      : { width: '100%' }),
    ...(minimal
      ? {}
      : { borderRadius: cornerRadius(theme, variant), boxShadow: drop(offsetY, blur, alpha(BLACK, opacity)) }),
  };
}

/** The ground inside the box, which clips what it holds. */
export function sheetStyle(theme: UiTheme, { variant, minimal }: RowLook): ViewStyle {
  return {
    ...(variant === 'vertical' ? { flexGrow: 1, flexShrink: 1, minHeight: 0 } : {}),
    ...(minimal
      ? {}
      : {
          borderRadius: cornerRadius(theme, variant),
          overflow: 'hidden',
          backgroundColor: theme.palette.background.paper,
        }),
  };
}

function rowGround(theme: UiTheme, look: RowLook, { active, pressed, open }: RowState): ViewStyle {
  const { main } = accentOf(theme, look.color);
  const wash = (opacity: number): ViewStyle => ({ backgroundColor: alpha(main, opacity) });
  if (active) return wash(pressed && !look.minimal ? WASH.activePressed : WASH.active);
  // An open parent keeps the pressed wash, so a row whose children stand elsewhere still says it is open.
  if (open === true || (pressed && !look.minimal)) return wash(WASH.pressed);
  return look.variant === 'horizontal' ? { backgroundColor: alpha(theme.palette.background.paper, 0.6) } : {};
}

function pressedStyle({ minimal }: RowLook, { disabled, pressed }: RowState): ViewStyle {
  if (disabled) return { opacity: 0.38 };
  if (!pressed) return {};
  return minimal ? { opacity: 0.7 } : { transform: [{ scale: 0.98 }] };
}

export function rowStyle(theme: UiTheme, look: RowLook, state: RowState): ViewStyle {
  const { spacing } = theme;
  const { paddingX, paddingY } = sizeStep(look.size);
  return {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: look.collapsed ? 'center' : 'flex-start',
    minHeight: look.collapsed ? COLLAPSED_ROW_HEIGHT : TOUCH_TARGET,
    margin: spacing(0.5),
    padding: spacing(paddingY),
    paddingHorizontal: spacing(paddingX),
    borderRadius: spacing(1.5),
    ...rowGround(theme, look, state),
    ...pressedStyle(look, state),
    ...(state.focused ? focusRing(theme) : {}),
  };
}

export const rowInk = (theme: UiTheme, active: boolean, color: Accent = 'primary'): string =>
  active ? accentOf(theme, color).ink : theme.palette.text.primary;

export const iconInk = (theme: UiTheme, active: boolean, color: Accent = 'primary'): string =>
  active ? accentOf(theme, color).ink : theme.palette.action.active;

export const iconSlotStyle = ({ size, collapsed }: RowLook): ViewStyle => ({
  minWidth: collapsed ? 0 : ICON_SLOT,
  alignItems: 'center',
  flexShrink: 0,
  transform: [{ scale: sizeStep(size).iconScale }],
});

/** Label, badge and chevron. A bar's row is as wide as its words; elsewhere they fill it. */
export const contentStyle = (theme: UiTheme, { variant }: RowLook): ViewStyle => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: theme.spacing(1),
  ...(variant === 'horizontal' ? { flexShrink: 1, minWidth: 0 } : fill),
});

export const wordsStyle = ({ variant }: RowLook, described: boolean): ViewStyle => ({
  ...(variant === 'horizontal' ? { flexShrink: 1, minWidth: 0 } : fill),
  // MUI's `ListItemText` margins.
  marginVertical: described ? 6 : 4,
});

export const labelStyle = (theme: UiTheme, { size, color }: RowLook, active: boolean): TextStyle => ({
  ...muiTypeStyle(theme, sizeStep(size).type),
  fontWeight: active ? '600' : '400',
  color: rowInk(theme, active, color),
});

/** What a collapsed row with no icon shows: the first letter of its label, upper case. */
export const initialOf = (label: string): string => (Array.from(label.trim())[0] ?? '').toLocaleUpperCase();

/** The letter in the icon's place, as wide as an icon and in the row's ink. */
export const initialStyle = (theme: UiTheme, look: RowLook, active: boolean): TextStyle => ({
  ...labelStyle(theme, look, active),
  fontWeight: '600',
  minWidth: 24,
  textAlign: 'center',
});

export const descriptionStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body2'),
  color: theme.palette.text.secondary,
});

export const badgeStyle = (theme: UiTheme): ViewStyle => ({
  flexShrink: 0,
  maxWidth: '50%',
  minWidth: BADGE_SIZE,
  minHeight: BADGE_SIZE,
  alignItems: 'center',
  justifyContent: 'center',
  paddingHorizontal: theme.spacing(0.75),
  borderRadius: BADGE_RADIUS,
  backgroundColor: blend(ATTENTION_INK.from, ATTENTION_INK.to, 0.5),
  boxShadow: drop(2, 8, alpha(ATTENTION_INK.glow, 0.4)),
});

export const badgeTextStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'caption', 12),
  letterSpacing: 0,
  fontWeight: '600',
  textAlign: 'center',
  maxWidth: '100%',
  color: inkOver([ATTENTION_INK.from, ATTENTION_INK.to], WHITE),
});

/** The rule between two items: across a column, upright in a bar. */
export function dividerStyle(theme: UiTheme, variant: Variant): ViewStyle {
  const line: ViewStyle = { backgroundColor: theme.palette.divider, opacity: 0.5 };
  return variant === 'horizontal'
    ? { ...line, width: 1, alignSelf: 'stretch', margin: theme.spacing(1) }
    : { ...line, height: 1, marginVertical: theme.spacing(1) };
}

const barGround = (theme: UiTheme, color: Accent): ViewStyle => {
  const { main } = accentOf(theme, color);
  return { backgroundColor: alpha(main, WASH.bar), borderColor: alpha(main, 0.2) };
};

export const logoBarStyle = (theme: UiTheme, centred: boolean, color: Accent = 'primary'): ViewStyle => ({
  ...barGround(theme, color),
  padding: theme.spacing(2.5),
  marginBottom: theme.spacing(2),
  borderBottomWidth: 2,
  alignItems: centred ? 'center' : 'stretch',
});

export const collapseControlStyle = (
  theme: UiTheme,
  { collapsed, pressed, focused, color }: { collapsed: boolean; pressed: boolean; focused: boolean; color: Accent },
): ViewStyle => ({
  ...barGround(theme, color),
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: collapsed ? 'center' : 'flex-start',
  minHeight: TOUCH_TARGET,
  margin: theme.spacing(1),
  paddingVertical: theme.spacing(1),
  paddingHorizontal: theme.spacing(2),
  borderWidth: 1,
  borderRadius: theme.spacing(1.5),
  ...(pressed
    ? { backgroundColor: alpha(accentOf(theme, color).main, WASH.pressed), transform: [{ scale: 0.98 }] }
    : {}),
  ...(focused ? focusRing(theme) : {}),
});

export const endPanelStyle = (theme: UiTheme): ViewStyle => ({
  marginTop: 'auto',
  padding: theme.spacing(2),
  borderTopWidth: 1,
  borderTopColor: alpha(theme.palette.divider, 0.1),
  backgroundColor: alpha(theme.palette.background.default, 0.25),
});

/** Each cell carries half of the gap on either side, so whole shares of the width fit a line. */
export const megaCellStyle = (theme: UiTheme, columns: number): ViewStyle => ({
  // Rounded down: three thirds that round up would not fit one line.
  width: `${Math.floor(10000 / columns) / 100}%`,
  paddingHorizontal: megaGap(theme) / 2,
});

export const megaGap = (theme: UiTheme): number => theme.spacing(3);

export const megaGridStyle = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'row',
  flexWrap: 'wrap',
  rowGap: megaGap(theme),
  marginHorizontal: -megaGap(theme) / 2,
});

export const megaSectionStyle = (theme: UiTheme): ViewStyle => ({
  flexGrow: 1,
  padding: theme.spacing(3),
  borderRadius: theme.spacing(2),
  borderWidth: 1,
  borderColor: alpha(theme.palette.divider, 0.08),
  overflow: 'hidden',
  backgroundColor: theme.palette.background.paper,
  boxShadow: drop(10, 30, alpha(BLACK, 0.08)),
});

/** The accent along the top of a section. */
export const megaStripStyle = (theme: UiTheme, color: Accent): ViewStyle => ({
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  height: 3,
  backgroundColor: accentOf(theme, color).line,
});

export const megaTitleStyle = (theme: UiTheme, color: Accent): TextStyle => ({
  ...muiTypeStyle(theme, 'h6'),
  fontWeight: '600',
  color: accentOf(theme, color).ink,
});

/** The short rule under a section's title. */
export const megaRuleStyle = (theme: UiTheme, color: Accent): ViewStyle => ({
  width: 40,
  height: 3,
  borderRadius: 2,
  marginTop: theme.spacing(1) - 3,
  marginBottom: theme.spacing(2.5),
  backgroundColor: accentOf(theme, color).line,
});
