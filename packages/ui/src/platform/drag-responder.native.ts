import * as React from 'react';
import { PanResponder, type GestureResponderHandlers, type PanResponderGestureState } from 'react-native';

/**
 * ONE DRAG, on react-native's own responder.
 *
 * A component that is dragged — a slider's thumb, a pin on a map, a block on a
 * grid — spreads the returned handlers on the view the finger moves over and
 * hears four things: it started, it moved by this much, it ended, it was taken
 * away. Nothing here knows what is being moved.
 *
 * THE SCROLL COMES FIRST. A touch is never claimed when it lands, only once it
 * has moved past a small slop ALONG {@link DragResponderOptions.axis}. A finger
 * that sets off across the axis is left to the scroll view around it, so a
 * horizontal drag inside a vertical list does not stop the list. That is settled
 * ONCE for each touch: in a browser the page scrolls under the finger, so the
 * distance across the axis reads as nothing and a small drift would look like a
 * drag. Once claimed, the drag keeps the touch until the finger lifts: the scroll cannot take it
 * back halfway.
 */
export interface DragOffset {
  dx: number;
  dy: number;
}

export interface DragResponderOptions {
  /** `false` claims nothing, and cancels a drag that is under way. */
  enabled?: boolean;
  /** The direction that starts a drag; `both` takes any. Defaults to `both`. */
  axis?: 'x' | 'y' | 'both';
  /** The drag was claimed; `offset` is what the finger had already moved. */
  onStart?: (offset: DragOffset) => void;
  /** Counted from where the finger LANDED, not from where the drag was claimed. */
  onMove: (offset: DragOffset) => void;
  onEnd?: (offset: DragOffset) => void;
  /** The system took the touch, or the drag was disabled: there is no `onEnd`. */
  onCancel?: () => void;
}

/** How far a finger moves, in dp, before it is a drag and not an unsteady tap. */
export const DRAG_SLOP = 4;

const pastSlop = ({ dx, dy }: DragOffset): boolean => Math.max(Math.abs(dx), Math.abs(dy)) > DRAG_SLOP;

/** Whether a movement is a drag along `axis`, and not a scroll across it. */
export function startsDrag(axis: 'x' | 'y' | 'both', offset: DragOffset): boolean {
  const sideways = Math.abs(offset.dx) - Math.abs(offset.dy);
  return pastSlop(offset) && (axis === 'both' || (axis === 'x' ? sideways > 0 : sideways < 0));
}

/** The handlers to spread on the view the drag happens over. */
export function useDragResponder(options: DragResponderOptions): GestureResponderHandlers {
  const latest = React.useRef(options);
  latest.current = options;

  const [handlers] = React.useState(() => {
    // PanResponder counts again from zero when it is granted the touch, so what
    // the finger had moved by then is kept and added back.
    let claimed: DragOffset = { dx: 0, dy: 0 };
    let active = false;
    // This touch set off across the axis: it is the scroll's until it lifts.
    let passed = false;

    const offsetOf = (gesture: PanResponderGestureState): DragOffset => ({
      dx: claimed.dx + gesture.dx,
      dy: claimed.dy + gesture.dy,
    });
    const cancel = (): void => {
      if (!active) return;
      active = false;
      latest.current.onCancel?.();
    };

    return PanResponder.create({
      // The capture is asked on every touch, even one a child then takes.
      onStartShouldSetPanResponderCapture: (event) => {
        if (event.nativeEvent.touches.length <= 1) passed = false;
        return false;
      },
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_event, gesture) => {
        const { enabled = true, axis = 'both' } = latest.current;
        if (!enabled || passed) return false;
        if (!startsDrag(axis, gesture)) {
          passed = pastSlop(gesture);
          return false;
        }
        claimed = { dx: gesture.dx, dy: gesture.dy };
        return true;
      },
      onPanResponderGrant: () => {
        active = true;
        latest.current.onStart?.(claimed);
      },
      onPanResponderMove: (_event, gesture) => {
        if (latest.current.enabled === false) cancel();
        if (active) latest.current.onMove(offsetOf(gesture));
      },
      onPanResponderRelease: (_event, gesture) => {
        if (latest.current.enabled === false) cancel();
        if (!active) return;
        active = false;
        latest.current.onEnd?.(offsetOf(gesture));
      },
      onPanResponderTerminate: cancel,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
    }).panHandlers;
  });

  return handlers;
}
