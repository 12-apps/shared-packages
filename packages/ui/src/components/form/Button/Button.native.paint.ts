import type { TextStyle, ViewStyle } from 'react-native';

import { edgeOnSurfaces, fillUnderInk, holdContrast, solidAtRest } from './Button.hover';
import {
  BUTTON_WASH_ALPHA,
  GLASS_BACKGROUND_ALPHA,
  GLASS_BACKGROUND_ALPHA_PRESSED,
  GLASS_BORDER_ALPHA,
  gradientStops,
  quietInk,
} from './Button.metrics';
import type { ButtonVariant } from './Button.types.native';
import { alpha, blend } from '../../../tokens/color';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { pageGrounds, paintedOver } from '../../../tokens/hold-contrast';
import { solidHover } from '../../../tokens/hover-fill';
import { inkOver, type UiPaletteColor, type UiTheme } from '../../../tokens/theme';
import type { ColorValue } from '../../../tokens/vocabulary';

/**
 * What the native Button paints, per variant. Split from `Button.native.tsx`
 * to keep that file under the line ceiling.
 */
export interface Paint {
  container: ViewStyle;
  pressed: ViewStyle;
  label: TextStyle;
  /** The label's ink while the wash is under it, where the resting one would lose the ratio (the web's `:hover` ink). */
  pressedInk?: string;
}

/** What a pressed fill is stepped toward when the label would lose AA: the two absolutes. */
const ABSOLUTES = { white: '#fff', black: '#000' };

/** A coloured label held at AA on the page and the paper (outline and glass, as on the web). */
const groundInk = (palette: UiPaletteColor, theme: UiTheme): string =>
  holdContrast(palette.main, [theme.palette.background.default, theme.palette.background.paper], theme.contrast.text, ABSOLUTES);

/** `ink` over the pressed wash of `palette`, held on the page and the paper alike (the web's `washedLabel`). */
const washedInk = (ink: string, palette: UiPaletteColor, theme: UiTheme): string => {
  const { default: page, paper } = theme.palette.background;
  const washed = [page, paper].map((ground) => blend(ground, palette.main, BUTTON_WASH_ALPHA));
  return holdContrast(ink, washed, theme.contrast.text, ABSOLUTES);
};

/** As the web's `gradientInk` + `heldStops` (FUT-7096): ink by inkOver over both stops, each stop held under it. */
function gradientPaint([from, to]: readonly [string, string], palette: UiPaletteColor, theme: UiTheme): Paint {
  const min = theme.contrast.text;
  const ink = inkOver(paintedOver([from, to], pageGrounds(theme)), palette.contrastText || ABSOLUTES.white);
  return {
    container: { backgroundColor: fillUnderInk(from, ink, ABSOLUTES, min) },
    pressed: { backgroundColor: fillUnderInk(to, ink, ABSOLUTES, min) },
    label: { color: ink },
  };
}

/** A solid fill: its rest pair held at AA too, not only the pressed one (FUT-4894). */
function solidPaint(palette: UiPaletteColor, min: number): Paint {
  const { ink, fill } = solidAtRest(palette.main, palette.contrastText || '#fff', ABSOLUTES, undefined, min);
  return {
    container: { backgroundColor: fill },
    pressed: { backgroundColor: solidHover(palette, { ink, fill }, min) },
    label: { color: ink },
  };
}

/** A coloured outline: its colour for the border, its label held at AA, washed when pressed. */
function outlineOf(palette: UiPaletteColor, wash: string, theme: UiTheme): Paint {
  const paper = theme.palette.background.paper;
  const ink = groundInk(palette, theme);
  return {
    container: { backgroundColor: 'transparent', borderWidth: FIELD_BORDER_WIDTH, borderColor: palette.main },
    pressed: {
      backgroundColor: wash,
      borderColor: edgeOnSurfaces(palette.dark, [paper, blend(paper, palette.main, BUTTON_WASH_ALPHA)], ABSOLUTES, theme.contrast.nonText),
    },
    label: { color: ink },
    pressedInk: washedInk(ink, palette, theme),
  };
}

/** `ghost` and `text`: no ground at rest unless `active`, the wash while pressed. */
function quietPaint(palette: UiPaletteColor, wash: string, theme: UiTheme, active: boolean): Paint {
  const ink = quietInk(theme, palette);
  return {
    container: { backgroundColor: active ? wash : 'transparent' },
    pressed: { backgroundColor: wash },
    label: { color: ink },
    pressedInk: washedInk(ink, palette, theme),
  };
}

/**
 * A neutral outline, as on the web: it rests on the one field border and
 * writes in the theme's text ink, a role that turns with the mode — grey 700
 * was dark on a dark ground.
 */
function neutralOutline(theme: UiTheme): Paint {
  const ink = theme.palette.text.primary;
  return {
    container: {
      backgroundColor: 'transparent',
      borderWidth: FIELD_BORDER_WIDTH,
      borderColor: resolveFieldEdge(theme.palette.divider, theme.palette.background.paper),
    },
    pressed: { backgroundColor: alpha(ink, BUTTON_WASH_ALPHA), borderColor: theme.palette.text.secondary },
    label: { color: ink },
  };
}

/**
 * What the web's `VARIANT_STYLES` paint, as three React Native styles: at rest,
 * while pressed (the web's `:hover`, which touch has no equivalent of), and the
 * label. Same palette arithmetic, same alphas.
 *
 * `gradient` is the one honest gap: React Native core has no gradient fill, so
 * it paints the gradient's first stop. A host wanting the real thing adds a
 * gradient library; the parity ledger records this.
 */
export function paintFor(
  theme: UiTheme,
  variant: ButtonVariant,
  color: ColorValue,
  palette: UiPaletteColor,
  active: boolean,
): Paint {
  const wash = alpha(palette.main, BUTTON_WASH_ALPHA);
  switch (variant) {
    case 'outline':
      return color === 'neutral' ? neutralOutline(theme) : outlineOf(palette, wash, theme);
    case 'ghost':
      return quietPaint(palette, wash, theme, false);
    case 'text':
      return quietPaint(palette, wash, theme, active);
    case 'glass':
      return {
        container: {
          backgroundColor: alpha(theme.palette.background.paper, GLASS_BACKGROUND_ALPHA),
          borderWidth: 1,
          borderColor: alpha(theme.palette.divider, GLASS_BORDER_ALPHA),
        },
        pressed: { backgroundColor: alpha(theme.palette.background.paper, GLASS_BACKGROUND_ALPHA_PRESSED) },
        // Held at AA as an outline's label is (FUT-4894).
        label: { color: groundInk(palette, theme) },
      };
    case 'gradient':
      return gradientPaint(gradientStops(theme, color, palette), palette, theme);
    default:
      return solidPaint(palette, theme.contrast.text);
  }
}

/** MUI's disabled treatment per variant family, so a disabled button reads as one on both sides. */
export function disabledPaint(theme: UiTheme, variant: ButtonVariant): Paint {
  const filled = variant === 'solid' || variant === 'gradient' || variant === 'glass';
  return {
    container: filled
      ? { backgroundColor: theme.palette.action.disabledBackground, borderWidth: 0 }
      : variant === 'outline'
        ? { backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.palette.action.disabledBackground }
        : { backgroundColor: 'transparent' },
    pressed: {},
    label: { color: theme.palette.action.disabled },
  };
}
