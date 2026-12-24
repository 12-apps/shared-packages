import { edgeOnSurfaces } from './Button.hover';
import { BUTTON_WASH_ALPHA } from './Button.metrics';
import { groundInk, painted, washedInk, washedOver, washOf, type Paint } from './Button.native.paint';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { controlEdge } from '../../../tokens/field-edge.core';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { inkOn, pageGrounds } from '../../../tokens/hold-contrast';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';

/** A coloured outline: its colour for the border, its label held at `text`, washed when pressed. */
export function outlineOf(palette: UiPaletteColor, theme: UiTheme): Paint {
  const { nonText } = theme.contrast;
  const wash = washOf(theme, groundInk(palette, theme), tintOf(palette));
  const under = theme.heldOn ?? [theme.palette.background.paper];
  return {
    container: { backgroundColor: 'transparent', borderWidth: FIELD_BORDER_WIDTH, borderColor: edgeOnSurfaces(palette.main, pageGrounds(theme), ABSOLUTE_INK, nonText) },
    pressed: {
      backgroundColor: painted(wash),
      borderColor: edgeOnSurfaces(palette.dark, [...under, ...washedOver(under, wash)], ABSOLUTE_INK, nonText),
    },
    label: { color: groundInk(palette, theme) },
    pressedInk: washedInk(groundInk(palette, theme), palette, theme),
  };
}

/**
 * A neutral outline, as on the web: it rests on the one field border and
 * writes in the theme's text ink, a role that turns with the mode — grey 700
 * was dark on a dark ground.
 */
export function neutralOutline(theme: UiTheme): Paint {
  if (theme.heldOn) return neutralOutlineOn(theme, theme.heldOn);
  const ink = theme.palette.text.primary;
  return {
    container: {
      backgroundColor: 'transparent',
      borderWidth: FIELD_BORDER_WIDTH,
      borderColor: controlEdge(theme, theme.contrast.nonText),
    },
    pressed: { backgroundColor: alpha(ink, BUTTON_WASH_ALPHA), borderColor: theme.palette.text.secondary },
    label: { color: ink },
  };
}

/** The same outline on grounds that are not the page: its line is held on them, washed when pressed. */
function neutralOutlineOn(theme: UiTheme, grounds: readonly string[]): Paint {
  const { primary: ink, secondary } = theme.palette.text;
  const wash = washOf(theme, ink, ink);
  const line = (on: readonly string[]): string => edgeOnSurfaces(inkOn(secondary, theme.palette.background.paper), on, ABSOLUTE_INK, theme.contrast.nonText);
  return {
    container: { backgroundColor: 'transparent', borderWidth: FIELD_BORDER_WIDTH, borderColor: line(grounds) },
    pressed: { backgroundColor: painted(wash), borderColor: line([...grounds, ...washedOver(grounds, wash)]) },
    label: { color: ink },
  };
}
