import type { TextStyle, ViewStyle } from 'react-native';

import { holdContrast } from './Button.hover';
import { BUTTON_WASH_ALPHA } from './Button.metrics';
import { alpha, blend } from '../../../tokens/color';
import { pageGrounds, type Wash, washAway } from '../../../tokens/hold-contrast';
import { declaredPair, tintOf, tintStep } from '../../../tokens/declared-role';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { solidRole, stopsOf } from '../../../tokens/palette-role';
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

/** A quiet button's pressed wash: `typed` on the page, and {@link washAway} on grounds that are not (the web's rule). */
export const washOf = (theme: UiTheme, ink: string, typed: string, share = BUTTON_WASH_ALPHA): Wash =>
  theme.heldOn ? washAway(ink, { color: typed, share }, theme, ABSOLUTE_INK) : { color: typed, share };
export const painted = ({ color, share }: Wash): string => alpha(color, share);
/** Each ground with that wash laid on it. */
export const washedOver = (grounds: readonly string[], { color, share }: Wash): string[] => grounds.map((ground) => blend(ground, color, share));

/** `ink` over the pressed wash of `palette`, held on the page and the paper alike (the web's `washedLabel`). */
export const washedInk = (ink: string, palette: UiPaletteColor, theme: UiTheme): string =>
  holdContrast(ink, washedOver(pageGrounds(theme), washOf(theme, ink, tintOf(palette))), theme.contrast.text, ABSOLUTE_INK);

/** As the web's `gradientPair` (FUT-7096): one ink over both stops, each stop held under it. */
export function gradientPaint(stops: readonly [string, string], palette: UiPaletteColor, theme: UiTheme): Paint {
  const typed = stops.map((stop) => (stop === palette.light ? tintStep(palette, 'light') : stop === palette.dark ? tintStep(palette, 'dark') : stop));
  const { ink, fills } = stopsOf(theme, stops, declaredPair(palette).contrastText || ABSOLUTE_INK.white, ABSOLUTE_INK, typed);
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
