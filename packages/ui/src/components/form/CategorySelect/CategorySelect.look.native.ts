import type { TextStyle, ViewStyle } from 'react-native';

import { ACCENT_ALPHA, ROW, TRIGGER } from './CategorySelect.metrics';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { inkOn } from '../../../tokens/hold-contrast';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { onGrounds } from '../../../tokens/palette-role';
import type { UiTheme } from '../../../tokens/theme';
import { inkOnWashes } from '../../../tokens/wash-ink.core';

/** What the pieces of a native `CategorySelect` share: the web's numbers in the theme's ink. */

/** The side of what a finger presses, however small its picture is. */
export const TOUCH = 44;

/** How far past a side of `size` a press reaches, so that a finger has {@link TOUCH}. */
export const reachPast = (size: number): number => Math.max(0, Math.ceil((TOUCH - size) / 2));

/** One of the design's px at the theme's density, as the web's `rem()` scales it. */
export const px = (theme: UiTheme, design: number): number => design * theme.density.factor;

export const accent = (theme: UiTheme, share: number): string => alpha(theme.palette.primary.main, share);

/** A wash words are read on, from the brand as the host typed it, as the web's. */
export const wash = (theme: UiTheme, share: number): string => alpha(tintOf(theme.palette.primary), share);

const heldOnWash = (theme: UiTheme, ink: string, washes: readonly (readonly number[])[]): string =>
  inkOnWashes(
    { page: onGrounds(theme), paper: theme.palette.background.paper, text: theme.contrast.text, ends: ABSOLUTE_INK },
    ink,
    washes,
    tintOf(theme.palette.primary),
  );

/** The accent ink held on the grounds it is read on: `washes`, each the alphas painted one over the other. */
export const accentInk = (theme: UiTheme, washes: readonly (readonly number[])[]): string =>
  heldOnWash(theme, theme.palette.primary.dark, washes);

/** The muted ink held on the pinned tray, solid as it shows there: only a solid ink can be held. */
export const mutedOnTray = (theme: UiTheme): string => {
  const tray = inkOn(wash(theme, ACCENT_ALPHA.pinnedTray), theme.palette.background.paper);
  return heldOnWash(theme, inkOn(theme.palette.text.secondary, tray), [[ACCENT_ALPHA.pinnedTray]]);
};

export const type = (theme: UiTheme, size: number, color: string): TextStyle => ({
  fontFamily: theme.typography.fontFamily,
  fontSize: px(theme, size),
  color,
});

/**
 * A line the web sets at `line-height: 1`. A device cuts the accents off a line
 * that tight, so the line has their room and takes the same out of its margins.
 */
export const tightLine = (size: number): TextStyle => ({ lineHeight: size * 1.4, marginVertical: size * -0.2 });

export const ring = (theme: UiTheme, share: number): ViewStyle => ({
  boxShadow: [
    { offsetX: 0, offsetY: 0, blurRadius: 0, spreadDistance: px(theme, TRIGGER.ringWidth), color: accent(theme, share) },
  ],
});

/** The keyboard's ring round a small control. */
export const focusOutline = (theme: UiTheme, focused: boolean): ViewStyle => ({
  outlineStyle: 'solid',
  outlineWidth: focused ? px(theme, ROW.focusOutlineWidth) : 0,
  outlineColor: theme.palette.primary.main,
});

export interface PressState {
  pressed: boolean;
  /** The keyboard's focus, as a browser rings it. */
  focused: boolean;
}

/** Small spaced capitals, over a group and over the picked chips. */
export const capsStyle = (theme: UiTheme, size: number, spacingEm: number): TextStyle => ({
  ...type(theme, size, theme.palette.text.secondary),
  ...tightLine(px(theme, size)),
  fontWeight: '600',
  letterSpacing: px(theme, size) * spacingEm,
  textTransform: 'uppercase',
});
