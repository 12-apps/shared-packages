import type { TextStyle, ViewStyle } from 'react-native';

import { holdContrast } from './Button.hover';
import { BUTTON_WASH_ALPHA } from './Button.metrics';
import { blend } from '../../../tokens/color';
import { absoluteAway, inkOn, pageGrounds } from '../../../tokens/hold-contrast';
import { declaredPair, tintOf } from '../../../tokens/declared-role';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { heldStops } from '../../../tokens/pair';
import { solidRole } from '../../../tokens/palette-role';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';

/**
 * What the web's `VARIANT_STYLES` paint, as three React Native styles: at rest,
 * while pressed (the web's `:hover`, which touch has no equivalent of), and the
 * label. Same palette arithmetic, same alphas.
 *
 * `gradient` is the one honest gap: React Native core has no gradient fill, so
 * it paints the gradient's first stop. A host wanting the real thing adds a
 * gradient library; the parity ledger records this.
 */
export interface Paint {
  container: ViewStyle;
  pressed: ViewStyle;
  label: TextStyle;
  /** The label's ink while the wash is under it, where the resting one would lose the ratio (the web's `:hover` ink). */
  pressedInk?: string;
}

/** A coloured label held at AA on the page and the paper (outline and glass, as on the web). */
export const groundInk = (palette: UiPaletteColor, theme: UiTheme): string =>
  holdContrast(palette.main, pageGrounds(theme), theme.contrast.text, ABSOLUTE_INK);

/** The colour of a quiet button's pressed wash: `typed` on the page, else the absolute away from the label (the web's rule). */
export const washUnder = (theme: UiTheme, ink: string, typed: string): string => (theme.grounds ? absoluteAway(ink, ABSOLUTE_INK) : typed);

/** `ink` over the pressed wash of `palette`, held on the page and the paper alike (the web's `washedLabel`). */
export const washedInk = (ink: string, palette: UiPaletteColor, theme: UiTheme): string =>
  holdContrast(ink, pageGrounds(theme).map((ground) => blend(ground, washUnder(theme, ink, tintOf(palette)), BUTTON_WASH_ALPHA)), theme.contrast.text, ABSOLUTE_INK);

/** As the web's `gradientPair` (FUT-7096): one ink over both stops, each stop held under it. */
export function gradientPaint(stops: readonly [string, string], palette: UiPaletteColor, theme: UiTheme): Paint {
  const shown = stops.map((stop) => inkOn(stop, theme.palette.background.paper));
  const { ink, fills } = heldStops(shown, declaredPair(palette).contrastText || ABSOLUTE_INK.white, pageGrounds(theme), theme.contrast);
  return {
    container: { backgroundColor: fills[0] },
    pressed: { backgroundColor: fills[1] },
    label: { color: ink },
  };
}

/** A solid fill: {@link solidRole}'s rest, press and one ink. */
export function solidPaint(palette: UiPaletteColor, theme: UiTheme): Paint {
  const { main, contrastText, hover } = solidRole(theme, palette);
  return {
    container: { backgroundColor: main },
    pressed: { backgroundColor: hover },
    label: { color: contrastText },
  };
}
