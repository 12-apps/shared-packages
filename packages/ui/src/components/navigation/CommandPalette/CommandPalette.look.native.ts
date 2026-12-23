import type { TextStyle, ViewStyle } from 'react-native';

import type { CommandPaletteProps } from './CommandPalette.types.native';
import { monoFamily } from '../../../platform/mono-family.native';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { alpha } from '../../../tokens/color';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { BLACK } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { DIALOG_PAPER_SHADOW } from '../../feedback/Dialog/Dialog.metrics';

/** What a native `CommandPalette` paints: the web's numbers in the theme's ink. */

const MAX_WIDTH = 640;
const MAX_HEIGHT = 400;
/** Where the paper's top edge sits, as a share of the window. */
const TOP_SHARE = 0.2;

/** A caller's dp or share of `whole`, in dp. */
const inDp = (size: number | `${number}%`, whole: number): number =>
  typeof size === 'number' ? size : (whole * parseFloat(size)) / 100;

const marginOf = (theme: UiTheme): number => theme.spacing(2);

export const backdropStyle: ViewStyle = { backgroundColor: alpha(BLACK, 0.6) };

export const layerStyle = (theme: UiTheme): ViewStyle => ({
  flex: 1,
  alignItems: 'center',
  padding: marginOf(theme),
});

/** The room above the paper. It gives way first when the keyboard takes the paper's. */
export const spacerStyle = (theme: UiTheme, windowHeight: number): ViewStyle => ({
  height: Math.max(0, windowHeight * TOP_SHARE - marginOf(theme)),
  flexShrink: 10000,
  pointerEvents: 'none',
});

export const paperStyle = (
  theme: UiTheme,
  { width = MAX_WIDTH, maxHeight = MAX_HEIGHT }: Pick<CommandPaletteProps, 'width' | 'maxHeight'>,
  screen: { width: number; height: number },
): ViewStyle => ({
  width: Math.min(inDp(width, screen.width - 2 * marginOf(theme)), MAX_WIDTH),
  maxWidth: '100%',
  maxHeight: inDp(maxHeight, screen.height),
  flexShrink: 1,
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: alpha(theme.palette.divider, 0.18),
  borderRadius: theme.radius.lg,
  backgroundColor: theme.palette.background.paper,
  boxShadow: DIALOG_PAPER_SHADOW,
});

/** What the paper holds, cut to its corners; the paper itself clips nothing, for its shadow. */
export const contentStyle = (theme: UiTheme): ViewStyle => ({
  flexShrink: 1,
  overflow: 'hidden',
  borderRadius: theme.radius.lg - 1,
});

const barStyle = (theme: UiTheme): ViewStyle => ({
  flexShrink: 0,
  borderStyle: 'solid',
  borderColor: alpha(theme.palette.divider, 0.12),
  backgroundColor: alpha(theme.palette.background.default, 0.4),
});

export const searchRowStyle = (theme: UiTheme): ViewStyle => ({
  ...barStyle(theme),
  flexDirection: 'row',
  alignItems: 'center',
  gap: theme.spacing(1),
  paddingHorizontal: theme.spacing(2),
  borderBottomWidth: 1,
});

/** The field carries the row's vertical inset itself, so the whole row takes the tap. */
export function fieldStyle(theme: UiTheme): TextStyle {
  // No line height: with one, Android and iOS set the words at different heights.
  const { fontFamily, letterSpacing } = muiTypeStyle(theme, 'body1');
  return {
    fontFamily,
    letterSpacing,
    fontSize: 18,
    fontWeight: '400',
    color: theme.palette.text.primary,
    flex: 1,
    minWidth: 0,
    // A floor, not a height, so a larger text scale grows the row.
    minHeight: 64,
    paddingVertical: theme.spacing(1),
    paddingHorizontal: theme.spacing(1),
    borderWidth: 0,
    // Naming a style is what turns off a browser's own focus ring, `outline-style: auto`.
    outlineStyle: 'solid',
    outlineWidth: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
  };
}

export const headingStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body1', 12),
  flexShrink: 1,
  fontWeight: '600',
  letterSpacing: 1.2,
  textTransform: 'uppercase',
  color: theme.palette.text.secondary,
});

export const headingRowStyle = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: theme.spacing(0.5),
  marginTop: theme.spacing(1),
  paddingTop: theme.spacing(1),
  paddingHorizontal: theme.spacing(2),
  paddingBottom: theme.spacing(0.5),
});

export const dividerStyle = (theme: UiTheme): ViewStyle => ({
  height: 1,
  marginVertical: theme.spacing(1),
  backgroundColor: theme.palette.divider,
});

/** `focused` draws the ring inside the row, where the scroll view cannot cut it. */
export const rowStyle = (theme: UiTheme, on: { pressed: boolean; focused: boolean }): ViewStyle => ({
  flexDirection: 'row',
  alignItems: 'center',
  minHeight: TAP_FLOOR_PX,
  marginBottom: theme.spacing(0.5),
  paddingHorizontal: theme.spacing(2),
  paddingVertical: theme.spacing(1),
  borderRadius: theme.radius.md,
  backgroundColor: on.pressed ? alpha(theme.palette.primary.main, 0.08) : undefined,
  outlineStyle: 'solid',
  outlineWidth: on.focused ? 2 : 0,
  outlineOffset: -2,
  outlineColor: theme.palette.primary.main,
});

export const labelStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body1', 14.4),
  color: theme.palette.text.primary,
});

export const descriptionStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body2', 12),
  color: theme.palette.text.secondary,
});

export const shortcutBoxStyle = (theme: UiTheme): ViewStyle => ({
  minHeight: 20,
  justifyContent: 'center',
  marginLeft: theme.spacing(1),
  borderRadius: theme.radius.full,
  paddingHorizontal: 8,
  backgroundColor: theme.palette.action.selected,
});

export const shortcutTextStyle = (theme: UiTheme): TextStyle => ({
  fontFamily: monoFamily(theme),
  fontSize: 11.2,
  color: theme.palette.text.primary,
});

export const emptyBoxStyle = (theme: UiTheme): ViewStyle => ({
  paddingVertical: theme.spacing(4),
  paddingHorizontal: theme.spacing(2),
});

export const emptyTextStyle = (theme: UiTheme, variant: 'body2' | 'caption'): TextStyle => ({
  ...muiTypeStyle(theme, variant),
  textAlign: 'center',
  color: theme.palette.text.secondary,
});

export const footerStyle = (theme: UiTheme): ViewStyle => ({
  ...barStyle(theme),
  alignItems: 'flex-end',
  padding: theme.spacing(1),
  borderTopWidth: 1,
});

export const countStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'caption'),
  color: theme.palette.text.secondary,
});
