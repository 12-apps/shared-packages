import type * as React from 'react';
import type { GestureResponderEvent } from 'react-native';

/**
 * The press a `Tooltip` hands a child that has none of its own. A `Pressable`
 * with no handler still takes the touch, so nothing around it hears it: a
 * component drawn on one (`Chip`, `Avatar`, `Label`) gives these to it. Neither says the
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

/**
 * A component whose `Pressable` stays its own while it is `disabled` (a `Label`,
 * whose tap goes to its field) says so here, and is handed the press then too.
 * One drawn on a `Pressable` that `disabled` turns off needs none: the wrapper
 * hears the touch.
 */
export interface TooltipPressRuled {
  takesTooltipPressOff?: boolean;
}

export function takesTooltipPressOff(element: React.ReactElement): boolean {
  return (element.type as unknown as TooltipPressRuled).takesTooltipPressOff === true;
}

/** The two a `Tooltip` adds to a control that is on: a hold opens the bubble, the next press closes it. */
export interface TooltipHold {
  onPressIn?: (event: GestureResponderEvent) => void;
  onLongPress?: (event: GestureResponderEvent) => void;
}

/**
 * A control whose own `Pressable` takes the touch and which passes the two on to
 * it says so here. It is handed them even with no press the wrapper can see (a
 * `Toggle` given `onChange` alone, a `Link` given `to` alone).
 */
export interface TooltipHoldRuled {
  takesTooltipHold?: boolean;
}

export function takesTooltipHold(element: React.ReactElement): boolean {
  return (element.type as unknown as TooltipHoldRuled).takesTooltipHold === true;
}

/** The two, read off the props of a control whose public type does not name them. */
export function tooltipHold(props: object): TooltipHold {
  const { onPressIn, onLongPress } = props as TooltipHold;
  return { onPressIn, onLongPress };
}

/** A box's two presses: its own when it acts, else the one handed to it. */
export function boxPresses(own: ((event: GestureResponderEvent) => void) | undefined, handed: TooltipPress | undefined) {
  return { onPress: own ?? handed?.onPress, onLongPress: handed?.onLongPress };
}
