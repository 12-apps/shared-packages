import * as React from 'react';
import {
  PanResponder,
  type GestureResponderEvent,
  type GestureResponderHandlers,
  type NativeTouchEvent,
} from 'react-native';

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
 *
 * ONE FINGER. The drag follows the first finger that lands on the view and ends
 * when that one lifts; a second finger neither moves it nor keeps it going.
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
  /**
   * The system took the touch, or the drag was disabled or its component
   * unmounted halfway. Heard once, at that moment, and there is no `onEnd`.
   */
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

/** The drag itself, made once for a component: its state is one finger's. */
function createDrag(latest: React.RefObject<DragResponderOptions>): {
  handlers: GestureResponderHandlers;
  cancel: () => void;
} {
  /** The finger that landed first, where it landed, and how far it has gone. */
  let first: Pick<NativeTouchEvent, 'identifier' | 'target' | 'pageX' | 'pageY'> | undefined;
  let offset: DragOffset = { dx: 0, dy: 0 };
  let active = false;
  // This touch set off across the axis: it is the scroll's until it lifts.
  let passed = false;

  // Read off the finger itself: PanResponder's own `dx` averages every touch.
  const follow = ({ nativeEvent }: GestureResponderEvent): DragOffset => {
    const now = [...nativeEvent.touches, ...nativeEvent.changedTouches].find(
      ({ identifier }) => identifier === first?.identifier,
    );
    if (first && now) offset = { dx: now.pageX - first.pageX, dy: now.pageY - first.pageY };
    return offset;
  };
  const end = (event: GestureResponderEvent): void => {
    if (!active) return;
    active = false;
    latest.current.onEnd?.(follow(event));
  };
  const cancelDrag = (): void => {
    if (!active) return;
    active = false;
    latest.current.onCancel?.();
  };

  const { panHandlers } = PanResponder.create({
    // The capture is asked on every touch, even one a child then takes.
    onStartShouldSetPanResponderCapture: ({ nativeEvent }) => {
      const landed = nativeEvent.changedTouches[0] ?? nativeEvent;
      // The target tells this view's first finger from one resting elsewhere
      // that was given the same number after the first had lifted.
      const second = nativeEvent.touches.some(
        ({ identifier, target }) =>
          identifier !== landed.identifier && identifier === first?.identifier && target === first.target,
      );
      if (second) return false;
      // Copied: React Native may write the next event over this one.
      const { identifier, target, pageX, pageY } = landed;
      first = { identifier, target, pageX, pageY };
      offset = { dx: 0, dy: 0 };
      passed = false;
      return false;
    },
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (event) => {
      const { enabled: on = true, axis = 'both' } = latest.current;
      if (!on || passed) return false;
      const claimed = startsDrag(axis, follow(event));
      passed = !claimed && pastSlop(offset);
      return claimed;
    },
    onPanResponderGrant: () => {
      active = true;
      latest.current.onStart?.(offset);
    },
    onPanResponderMove: (event) => {
      if (active) latest.current.onMove(follow(event));
    },
    // Heard for every finger that lifts. With no finger left, what follows says
    // whether it is a release or the system taking the touch.
    onPanResponderEnd: (event) => {
      const { touches } = event.nativeEvent;
      if (touches.length > 0 && !touches.some(({ identifier }) => identifier === first?.identifier)) end(event);
    },
    onPanResponderRelease: end,
    onPanResponderTerminate: cancelDrag,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
  });
  return { handlers: panHandlers, cancel: cancelDrag };
}

/** The handlers to spread on the view the drag happens over. */
export function useDragResponder(options: DragResponderOptions): GestureResponderHandlers {
  const latest = React.useRef(options);
  latest.current = options;

  const [{ handlers, cancel }] = React.useState(() => createDrag(latest));

  const { enabled = true } = options;
  React.useLayoutEffect(() => {
    if (!enabled) cancel();
  }, [enabled, cancel]);
  React.useLayoutEffect(() => cancel, [cancel]);

  return handlers;
}
