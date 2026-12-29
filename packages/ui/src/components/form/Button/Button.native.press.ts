import type { TextStyle, ViewStyle } from 'react-native';

import type { ButtonVariant } from './Button.base';
import { PRESS_RING_WIDTH } from './Button.metrics';

/** What a press reads of a button's paint. */
interface PressablePaint {
  pressed: ViewStyle;
  label: TextStyle;
}

/**
 * A held `outline`, `ghost`, `text` or `glass` button on a ground it was not
 * told: its rest fill, and a ring inside its edge in its label's ink, as on the
 * web (FUT-8231). The wash alone took an outline's label from 4.56:1 to 4.04:1,
 * and the label cannot change while a finger is down. An outline takes no room.
 * A disabled button (`paint` is not `own`) keeps its own look, and one told its
 * `ground` keeps the wash, which its label was held on.
 */
export function pressedLook(paint: PressablePaint, own: PressablePaint, variant: ButtonVariant): ViewStyle {
  if (paint !== own || variant === 'solid' || variant === 'gradient') return paint.pressed;
  const { backgroundColor: _wash, ...pressed } = own.pressed;
  return { ...pressed, outlineStyle: 'solid', outlineWidth: PRESS_RING_WIDTH, outlineOffset: -PRESS_RING_WIDTH, outlineColor: own.label.color };
}
