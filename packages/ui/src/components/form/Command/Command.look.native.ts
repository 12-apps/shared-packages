import * as React from 'react';
import type { TextStyle, ViewStyle } from 'react-native';

import type { CommandBaseProps } from './Command.base';
import { COMMAND_GLASS, COMMAND_GLOW, COMMAND_SIZE } from './Command.metrics';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { absoluteAway } from '../../../tokens/hold-contrast';
import { heldLine } from '../../../tokens/held-line';
import { ABSOLUTE_INK, ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { solidRole } from '../../../tokens/palette-role';
import { halo } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { DIALOG_PAPER_SHADOW } from '../../feedback/Dialog/Dialog.metrics';

/** What a native `Command` paints: the web's numbers in the theme's ink. */

/** The inks a part draws with, which the surface it stands on decides. */
export interface CommandInks {
  text: string;
  quiet: string;
  /** Icons, the spinner and the focus ring. */
  accent: string;
  icon: string;
  hairline: string;
  chipHairline: string;
  /** The colour a selected or pressed row is washed with. */
  wash: string;
}

type Surface = Pick<CommandBaseProps, 'variant' | 'color' | 'size' | 'glow'>;

const accentOf = (theme: UiTheme, color: CommandBaseProps['color'] = 'primary') => theme.palette[color];

/** The inks on the theme's paper, which a part on its own stands on. */
export const paperInks = (theme: UiTheme): CommandInks => ({
  text: theme.palette.text.primary,
  quiet: theme.palette.text.secondary,
  accent: theme.palette.primary.main,
  icon: theme.palette.action.active,
  hairline: theme.palette.divider,
  chipHairline: heldLine(theme, theme.palette.grey[theme.mode === 'dark' ? 700 : 400]),
  wash: tintOf(theme.palette.primary),
});

/** The inks for a surface: on `gradient` every one is the ink of its fill, over a wash that only adds contrast. */
export function inksFor(theme: UiTheme, { variant, color }: Surface): CommandInks {
  if (variant !== 'gradient') return paperInks(theme);
  const ink = solidRole(theme, accentOf(theme, color)).contrastText;
  const hairline = alpha(ink, 0.4);
  return { text: ink, quiet: ink, accent: ink, icon: ink, hairline, chipHairline: hairline, wash: absoluteAway(ink, ABSOLUTE_INK) };
}

/** `null` stands for the theme's own paper. */
export const CommandInkContext = React.createContext<CommandInks | null>(null);

const surfaceStyle = (theme: UiTheme, { variant, color }: Surface): ViewStyle => {
  const accent = accentOf(theme, color);
  switch (variant) {
    case 'glass':
      return { borderWidth: 1, borderColor: alpha(accent.main, COMMAND_GLASS.borderAlpha) };
    case 'gradient':
      return { backgroundColor: solidRole(theme, accent).main };
    case 'elevated':
      return { boxShadow: ELEVATION_SHADOWS[8] };
    case 'minimal':
      return { boxShadow: [] };
    default:
      return {};
  }
};

/** The paper. It clips nothing, so the glow and the pulse show past its edge. */
export const paperStyle = (theme: UiTheme, surface: Surface): ViewStyle => ({
  width: COMMAND_SIZE[surface.size ?? 'md'].widthPx,
  maxWidth: '100%',
  maxHeight: '100%',
  borderRadius: theme.radius.md,
  backgroundColor: theme.palette.background.paper,
  boxShadow: surface.glow
    ? halo(COMMAND_GLOW.blurRadius, alpha(accentOf(theme, surface.color).main, COMMAND_GLOW.alpha))
    : DIALOG_PAPER_SHADOW,
  ...surfaceStyle(theme, surface),
});

/** What the paper holds, cut to its corners. */
export const contentStyle = (theme: UiTheme, { variant }: Surface): ViewStyle => ({
  flexShrink: 1,
  overflow: 'hidden',
  borderRadius: theme.radius.md - (variant === 'glass' ? 1 : 0),
});

/** A colour under the paper, for the ring that grows out of it. */
export const pulseColor = (theme: UiTheme, { color }: Surface): string => accentOf(theme, color).main;

export const childrenStyle = (theme: UiTheme, inks: CommandInks, size: CommandBaseProps['size']): TextStyle => ({
  ...muiTypeStyle(theme, 'body1', COMMAND_SIZE[size ?? 'md'].fontPx),
  color: inks.text,
});

export const inputRowStyle = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: theme.spacing(1),
  paddingHorizontal: theme.spacing(2),
});

/** The field carries the row's vertical inset itself, so the whole row takes the tap. */
export function fieldStyle(theme: UiTheme, inks: CommandInks, disabled: boolean): TextStyle {
  // No line height: with one, Android and iOS set the words at different heights.
  const { fontFamily, fontSize, letterSpacing } = muiTypeStyle(theme, 'body1');
  return {
    fontFamily,
    fontSize,
    letterSpacing,
    color: inks.text,
    opacity: disabled ? DISABLED_OPACITY : 1,
    flex: 1,
    minWidth: 0,
    // A floor, not a height, so a larger text scale grows the row.
    minHeight: 64,
    paddingVertical: theme.spacing(1),
    paddingHorizontal: 0,
    borderWidth: 0,
    // A browser's own focus ring is `outline-style: auto`, which ignores a
    // width of 0: naming a style is what turns it off, as the web's field does.
    outlineStyle: 'solid',
    outlineWidth: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
  };
}

export const DISABLED_OPACITY = 0.38;

export const hairlineStyle = (inks: CommandInks): ViewStyle => ({
  height: 1,
  backgroundColor: inks.hairline,
});

export const headingStyle = (theme: UiTheme, inks: CommandInks): TextStyle => ({
  ...muiTypeStyle(theme, 'caption'),
  fontWeight: '600',
  textTransform: 'uppercase',
  color: inks.quiet,
  paddingHorizontal: theme.spacing(2),
  paddingVertical: theme.spacing(1),
});

/** `focused` draws the ring inside the row, where the scroll view cannot cut it. */
export function rowStyle(
  theme: UiTheme,
  inks: CommandInks,
  on: { selected: boolean; pressed: boolean; focused: boolean; disabled: boolean },
): ViewStyle {
  const washAlpha = (on.selected ? 0.12 : 0) + (on.pressed ? (on.selected ? 0.04 : 0.08) : 0);
  return {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TAP_FLOOR_PX,
    paddingHorizontal: theme.spacing(2),
    paddingVertical: theme.spacing(1.5),
    backgroundColor: washAlpha > 0 ? alpha(inks.wash, washAlpha) : undefined,
    opacity: on.disabled ? DISABLED_OPACITY : 1,
    outlineStyle: 'solid',
    outlineWidth: on.focused ? 2 : 0,
    outlineOffset: -2,
    outlineColor: inks.accent,
  };
}

export const labelStyle = (theme: UiTheme, inks: CommandInks, selected: boolean): TextStyle => ({
  ...muiTypeStyle(theme, 'body1', 14),
  fontWeight: selected ? '600' : '400',
  color: inks.text,
});

export const descriptionStyle = (theme: UiTheme, inks: CommandInks): TextStyle => ({
  ...muiTypeStyle(theme, 'body2', 12),
  color: inks.quiet,
});

export const shortcutBoxStyle = (theme: UiTheme, inks: CommandInks): ViewStyle => ({
  minHeight: 20,
  justifyContent: 'center',
  borderWidth: 1,
  borderColor: inks.chipHairline,
  borderRadius: theme.radius.full,
  paddingHorizontal: 7,
});

export const shortcutTextStyle = (theme: UiTheme, inks: CommandInks): TextStyle => ({
  fontFamily: theme.typography.fontFamily,
  fontSize: 11.2,
  color: inks.text,
});

export const messageStyle = (theme: UiTheme, inks: CommandInks): TextStyle => ({
  ...muiTypeStyle(theme, 'body2'),
  textAlign: 'center',
  color: inks.quiet,
});

export const messageBoxStyle = (theme: UiTheme): ViewStyle => ({
  alignItems: 'center',
  gap: theme.spacing(2),
  padding: theme.spacing(4),
});
