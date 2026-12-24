import { type AlertPalette, GLASS } from './Alert.metrics';
import { alpha, darken, lighten } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { tintOf } from '../../../tokens/declared-role';
import { type GroundedTheme, holdContrast, pageGrounds } from '../../../tokens/hold-contrast';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { surfaceAround, type Surfaced, type SurfaceKeys } from '../../../tokens/page-around';
import { boxAround } from '../../../tokens/role-shade';

interface MessageTheme extends GroundedTheme, SurfaceKeys {
  palette: GroundedTheme['palette'] & { mode: 'light' | 'dark' };
  pageTheme?: Surfaced;
}

/**
 * How `OnPageTheme` is told the ground of an Alert: `glass` lets through what is behind it, `gradient` calculates its look
 * on what is around it, and every other variant is an opaque paper of its own.
 */
export const alertGround = (theme: GroundedTheme, variant: string | undefined): { paper: boolean; fill: string | null } => ({
  paper: variant !== 'glass' && variant !== 'gradient',
  fill: variant === 'glass' ? alpha(theme.palette.background.paper, GLASS.backgroundAlpha) : null,
});

/** The hue of an Alert's hairline, in the page's `palette`. On a filled Box it is the role as typed: the calculated shade is held for what the page paints. */
export const alertEdge = (around: MessageTheme, palette: AlertPalette): string => (boxAround(around) ? tintOf(palette) : palette.main);

/**
 * The words of a message on its own see-through wash (a Banner, a glass Toast), read inside it: the hue pulled
 * `share` of the way to the mode's absolute, held at the theme's text ratio on the wash as it shows.
 */
export const wordsOnWash = (theme: MessageTheme, hue: string, share: number): string => {
  const mixed = (theme.palette.mode === 'dark' ? lighten : darken)(hue, share);
  return holdContrast(mixed, surfaceAround(theme)?.grounds ?? pageGrounds(theme), resolveContrast(theme.contrast).text, ABSOLUTE_INK);
};
