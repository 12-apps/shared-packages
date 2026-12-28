import { alpha } from '../../../tokens/color';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { BLACK, WHITE } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import {
  BOUNDARY_MIN_CONTRAST,
  holdContrast,
  inkOn,
  LABEL_MIN_CONTRAST,
} from '../../form/Button/Button.hover';
import { BUTTON_WASH_ALPHA } from '../../form/Button/Button.metrics';

const ABSOLUTES = { white: WHITE, black: BLACK };

/** `ink` as a label on every one of `grounds`. */
const label = (ink: string, grounds: readonly string[]): string =>
  holdContrast(ink, grounds, LABEL_MIN_CONTRAST, ABSOLUTES);

/** `ground` as a pressed neutral ghost button paints it: the inline trigger and the clear action. */
const ghostPressed = (theme: UiTheme, ground: string): string =>
  inkOn(alpha(theme.palette.neutral.main, BUTTON_WASH_ALPHA), ground);

/** What is written beside and inside a trigger, on the page or on a card. */
export function triggerInks(theme: UiTheme): { text: string; muted: string; fieldMuted: string } {
  const { text, background } = theme.palette;
  const grounds = [background.paper, background.default];
  return {
    text: label(text.primary, [...grounds, ...grounds.map((ground) => ghostPressed(theme, ground))]),
    muted: label(text.secondary, grounds),
    fieldMuted: label(text.secondary, [background.paper]),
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
    edge: active ? primary.main : resolveFieldEdge(divider, background.paper),
    text: label(text.primary, grounds),
    cross: holdContrast(primary.main, grounds, BOUNDARY_MIN_CONTRAST, ABSOLUTES),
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
    text: label(text.primary, [surface, pressed]),
    muted: label(text.secondary, [surface, pressed]),
    clear: label(text.secondary, [surface, ghostPressed(theme, surface)]),
    pressed,
  };
}
