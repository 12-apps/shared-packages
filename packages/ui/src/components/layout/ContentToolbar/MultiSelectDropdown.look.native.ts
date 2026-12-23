import { alpha } from '../../../tokens/color';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { worstRatio } from '../../../tokens/hold-contrast';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { onGrounds } from '../../../tokens/palette-role';
import type { UiTheme } from '../../../tokens/theme';
import { holdContrast, inkOn } from '../../form/Button/Button.hover';
import { BUTTON_WASH_ALPHA } from '../../form/Button/Button.metrics';

/**
 * `ink` as a label on every one of `grounds`, at the ratio the theme declares.
 * One that misses it is stepped from its colour as seen: black at 60% has no
 * darker step of its own.
 */
const label = (theme: UiTheme, ink: string, grounds: readonly string[]): string => {
  const min = theme.contrast.text;
  if (worstRatio(ink, grounds, min) >= min) return ink;
  return holdContrast(inkOn(ink, grounds[0] ?? ink), grounds, min, ABSOLUTE_INK);
};

/** `ground` as a pressed neutral ghost button paints it: the inline trigger and the clear action. */
const ghostPressed = (theme: UiTheme, ground: string): string =>
  inkOn(alpha(theme.palette.neutral.main, BUTTON_WASH_ALPHA), ground);

/** What is written beside and inside a trigger, on the page or on a card: on a gradient Card, on its own stops. */
export function triggerInks(theme: UiTheme): { text: string; muted: string; fieldText: string; fieldMuted: string } {
  const { text, background } = theme.palette;
  const grounds = onGrounds(theme).heldOn ?? [background.paper, background.default];
  return {
    text: label(theme, text.primary, [...grounds, ...grounds.map((ground) => ghostPressed(theme, ground))]),
    muted: label(theme, text.secondary, grounds),
    fieldText: label(theme, text.primary, [background.paper, ghostPressed(theme, background.paper)]),
    fieldMuted: label(theme, text.secondary, [background.paper]),
  };
}

/** The pill's paint: tinted and outlined in the primary hue while something is selected. */
export function pillLook(theme: UiTheme, active: boolean): { ground: string; edge: string; text: string; cross: string } {
  const { text, background, action, primary, divider } = theme.palette;
  const grounds = active
    ? [inkOn(action.selected, background.paper), inkOn(action.selected, background.default)]
    : [background.paper];
  return {
    ground: active ? action.selected : background.paper,
    edge: active ? primary.main : resolveFieldEdge(divider, background.paper, theme.contrast.nonText),
    text: label(theme, text.primary, grounds),
    cross: holdContrast(primary.main, grounds, theme.contrast.nonText, ABSOLUTE_INK),
  };
}

/** The menu's inks, held on its paper and on a row while it is pressed. */
export function menuInks(
  theme: UiTheme,
  surface: string,
): { text: string; muted: string; clear: string; pressed: string } {
  const { text, action } = theme.palette;
  const pressed = inkOn(action.hover, surface);
  return {
    text: label(theme, text.primary, [surface, pressed]),
    muted: label(theme, text.secondary, [surface, pressed]),
    clear: label(theme, text.secondary, [surface, ghostPressed(theme, surface)]),
    pressed,
  };
}
