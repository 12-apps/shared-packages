import { Platform, type TextStyle, type ViewStyle } from 'react-native';

import type { ButtonVariant } from './Button.base';
import { PRESS_RING_WIDTH, pressMark } from './Button.metrics';
import { controlWord } from '../../../tokens/control-ink';
import type { UiTheme } from '../../../tokens/theme';
import { type PaintedRole, roleWord } from '../../../tokens/role-paint';

/** What a press reads of a button's paint. */
interface PressablePaint {
  pressed: ViewStyle;
  label: TextStyle;
}

/** The first Android that paints an inset shadow (version 10). */
const INSET_SHADOW_API = 29;

/** Whether this device paints the press mark. */
export const paintsMark = (): boolean => Platform.OS !== 'android' || Number(Platform.Version) >= INSET_SHADOW_API;

/**
 * A held `outline`, `ghost`, `text` or `glass` button on a ground it was not
 * told: its rest fill, and a ring inside its edge in its label's ink, as on the
 * web (FUT-8231). The wash alone took an outline's label from 4.56:1 to 4.04:1,
 * and the label cannot change while a finger is down. The ring is a shadow: it
 * takes no room, and the browser's own outline stays free for the keyboard focus.
 * With no room beside the label (`line`) it is a line under it.
 * A disabled button (`paint` is not `own`) keeps its own look, and one told its
 * `ground` keeps the wash, which its label was held on. So does an Android too
 * old to paint the ring: a press has to be seen.
 */
export function pressedLook(paint: PressablePaint, own: PressablePaint, variant: ButtonVariant, line = false): ViewStyle {
  if (paint !== own || variant === 'solid' || variant === 'gradient' || !paintsMark()) return paint.pressed;
  const { backgroundColor: _wash, ...pressed } = own.pressed;
  return { ...pressed, boxShadow: pressMark(line, `${PRESS_RING_WIDTH}px`, String(own.label.color)) };
}

/**
 * The label of a variant with no fill of its own, read on whatever lies under it at the theme's number: at rest, as on the web,
 * and on the pressed wash too where the device paints that ({@link pressedLook}). It keeps the ink `paintFor` chose where that reads.
 */
export function heldHere<P extends PressablePaint & { container: ViewStyle }>(theme: UiTheme, variant: ButtonVariant, palette: PaintedRole, paint: P): P {
  if (variant === 'solid' || variant === 'gradient') return paint;
  const [ink, rest, lit] = [paint.label.color, paint.container.backgroundColor, paint.pressed.backgroundColor] as [string, string, string];
  return { ...paint, label: { color: controlWord(theme, [ink, roleWord(palette)], paintsMark() ? rest : [rest, lit]) } };
}
