import type { GestureResponderEvent } from 'react-native';

/**
 * The press a `Tooltip` hands a child that has none of its own. A `Pressable`
 * with no handler still takes the touch, so nothing around it hears it: a
 * component drawn on one (`Chip`, `Avatar`) gives these to it. Neither says the
 * component acts, so its role, tab stop and pressed look stay as they are.
 */
export interface TooltipPress {
  onPress: () => void;
  /** Left out, a held press is `onPress` too, as the finger is lifted; given, it is this alone. */
  onLongPress?: () => void;
}

export interface TakesTooltipPress {
  tooltipPress?: TooltipPress;
}

/** A box's two presses: its own when it acts, else the one handed to it. */
export function boxPresses(own: ((event: GestureResponderEvent) => void) | undefined, handed: TooltipPress | undefined) {
  return { onPress: own ?? handed?.onPress, onLongPress: handed?.onLongPress };
}
