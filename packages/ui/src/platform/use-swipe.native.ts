import * as React from 'react';
import { PanResponder, Platform, type GestureResponderEvent, type View, type ViewProps, type ViewStyle } from 'react-native';

import { classifySwipe, swipeAxis, type SwipeDirection } from '../utils/swipe';

export interface SwipeInput {
  enabled: boolean;
  /** Called once, when the finger lifts, if the travel was a swipe. */
  onSwipe: (direction: SwipeDirection) => void;
  /** `x` leaves every vertical drag to the page; `both` takes that one too. */
  axis: 'x' | 'both';
  /** How far a finger moves before it is a drag, in dp. */
  slop: number;
  /** How far the travel must go to count, in dp; a fast flick needs less. */
  distance: number;
}

interface Gesture {
  x: number;
  y: number;
  at: number;
  /** Decided once, past the slop. */
  axis: 'x' | 'y' | null;
}

/** How long after a drag the press it may still cause is swallowed. */
const DRAG_PRESS_WINDOW_MS = 300;

const IS_WEB = Platform.OS === 'web';

/** The part of the DOM the two browser listeners below need, without the DOM lib. */
export interface WebEvent {
  type: string;
  target: WebNode;
  /** On a touch event, the fingers still down. */
  touches: { length: number };
  preventDefault: () => void;
  stopPropagation: () => void;
}
export interface WebNode {
  isConnected: boolean;
  addEventListener: (type: string, listener: (event: WebEvent) => void, options?: boolean | { passive: boolean }) => void;
  removeEventListener: (type: string, listener: (event: WebEvent) => void, capture?: boolean) => void;
  /** False when a listener refused what the browser does next. */
  dispatchEvent: (event: WebEvent) => boolean;
}

/**
 * Whether the last touch was a drag, so the press that ends it is not a tap.
 * It holds while the finger is down and for a moment after, and a new touch or
 * the press it swallowed clears it.
 */
export function useDragFlag() {
  const drag = React.useRef<{ endedAt: number | null } | null>(null);
  return React.useMemo(
    () => ({
      begin: () => {
        drag.current = { endedAt: null };
      },
      end: () => {
        if (drag.current) drag.current.endedAt ??= Date.now();
      },
      clear: () => {
        drag.current = null;
      },
      isDrag: () => {
        const endedAt = drag.current?.endedAt;
        return endedAt === null || (endedAt !== undefined && Date.now() - endedAt < DRAG_PRESS_WINDOW_MS);
      },
    }),
    [],
  );
}

type DragFlag = ReturnType<typeof useDragFlag>;

/**
 * react-native-web presses on the browser's `click`, which still comes after a
 * drag took the touch away. A device cancels the press by itself.
 */
function swallowDragClick(node: WebNode, drag: DragFlag): () => void {
  const guard = (event: WebEvent): void => {
    if (!drag.isDrag()) return;
    drag.clear();
    event.stopPropagation();
    event.preventDefault();
  };
  node.addEventListener('click', guard, true);
  return () => node.removeEventListener('click', guard, true);
}

/**
 * A browser sends the whole touch to the element it landed on, even once that
 * element has left the page, and from there it reaches no ancestor. React
 * Native's responder, which listens on the document, would never hear the
 * finger lift: it would hold this drag open, and read the next one as more of
 * it. So the end of such a touch is sent again from the swiped view. Once that
 * view has left too there is nothing to send: its responder ended with it, and
 * an end sent from it would come back here for ever.
 */
export function hearLostTouchEnd(node: WebNode): () => void {
  const sendAgain = (event: WebEvent): void => {
    if (event.touches.length === 0) {
      event.target.removeEventListener('touchend', sendAgain);
      event.target.removeEventListener('touchcancel', sendAgain);
    }
    if (event.target.isConnected || !node.isConnected) return;
    const Again = event.constructor as new (type: string, init: WebEvent) => WebEvent;
    // The browser clicks after the first event, not after its copy.
    if (!node.dispatchEvent(new Again(event.type, event))) event.preventDefault();
  };
  // The same listener added twice to one element is added once.
  const follow = ({ target }: WebEvent): void => {
    target.addEventListener('touchend', sendAgain);
    target.addEventListener('touchcancel', sendAgain);
  };
  node.addEventListener('touchstart', follow, true);
  return () => node.removeEventListener('touchstart', follow, true);
}

/** What a browser needs that a device does by itself, on whichever node the view has now. */
export function useWebTouch(drag: DragFlag): React.RefCallback<View> {
  const detach = React.useRef<(() => void)[]>([]);
  // A callback ref: the view may mount long after the hook, behind a loading state.
  return React.useCallback(
    (view: View | null) => {
      detach.current.forEach((undo) => undo());
      detach.current = [];
      // A view that left will not hear the finger that was on it lift.
      drag.end();
      if (!IS_WEB || !view) return;
      const node = view as unknown as WebNode;
      detach.current = [swallowDragClick(node, drag), hearLostTouchEnd(node)];
    },
    [drag],
  );
}

const pointOf = ({ nativeEvent }: GestureResponderEvent) => ({ x: nativeEvent.pageX, y: nativeEvent.pageY });

/** In a browser the page keeps its own pan and pinch only where the element says so. */
const webStyle = (axis: SwipeInput['axis']): ViewStyle =>
  (IS_WEB ? { touchAction: axis === 'x' ? 'pan-y pinch-zoom' : 'pinch-zoom', userSelect: 'none' } : {}) as ViewStyle;

export interface Swipe {
  /** Spread on the view that is swiped, with nothing else on its `ref`. */
  swipeProps: ViewProps & { ref: React.RefCallback<View> };
  /** Put in the same view's `style`. */
  swipeStyle: ViewStyle | undefined;
  /** Whether a press arriving now is the end of a drag, and so not a tap. */
  isDrag: () => boolean;
}

/**
 * One finger's swipe over a view, on React Native's `PanResponder`.
 *
 * The view takes the touch only once it has moved past the slop along `axis`,
 * and takes it from whatever pressable the finger landed on, whose press is
 * cancelled. With `axis: 'x'` a drag that starts vertical is never taken, so
 * the page around keeps scrolling. A second finger drops the gesture until
 * every finger lifts. What counts as a swipe is `classifySwipe`'s answer, the
 * same as the web's.
 */
export function useSwipe({ enabled, onSwipe, axis, slop, distance }: SwipeInput): Swipe {
  const gesture = React.useRef<Gesture | null>(null);
  const drag = useDragFlag();
  const ref = useWebTouch(drag);
  // Read at the end of the gesture, so a new callback never rebuilds the
  // responder under a finger that is still down.
  const latestSwipe = React.useRef(onSwipe);
  React.useLayoutEffect(() => {
    latestSwipe.current = onSwipe;
  }, [onSwipe]);

  const panHandlers = React.useMemo(() => {
    const dropOnSecondFinger = (event: GestureResponderEvent): void => {
      if (event.nativeEvent.touches.length > 1) gesture.current = null;
    };
    const end = (): void => {
      gesture.current = null;
      drag.end();
    };

    return PanResponder.create({
      // Never taken on touch down, only looked at: the pressable below answers a tap.
      onStartShouldSetPanResponderCapture: (event) => {
        if (event.nativeEvent.touches.length > 1) {
          gesture.current = null;
          return false;
        }
        drag.clear();
        gesture.current = enabled ? { ...pointOf(event), at: event.nativeEvent.timestamp, axis: null } : null;
        return false;
      },
      onMoveShouldSetPanResponderCapture: (event) => {
        dropOnSecondFinger(event);
        const current = gesture.current;
        if (!current || current.axis) return false;
        const { x, y } = pointOf(event);
        const deltaX = x - current.x;
        const deltaY = y - current.y;
        if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < slop) return false;
        current.axis = swipeAxis(deltaX, deltaY);
        drag.begin();
        return axis === 'both' || current.axis === 'x';
      },
      onPanResponderStart: dropOnSecondFinger,
      onPanResponderMove: dropOnSecondFinger,
      // Once the drag is ours the scroller around cannot take it back.
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (event) => {
        const current = gesture.current;
        end();
        if (!current) return;
        const { x, y } = pointOf(event);
        const direction = classifySwipe({
          deltaX: x - current.x,
          deltaY: y - current.y,
          distance,
          elapsed: event.nativeEvent.timestamp - current.at,
        });
        // Ours since it started sideways, but it ended further up or down.
        const isOffAxis = axis === 'x' && (direction === 'up' || direction === 'down');
        if (direction && !isOffAxis) latestSwipe.current(direction);
      },
      onPanResponderTerminate: end,
    }).panHandlers;
  }, [enabled, axis, slop, distance, drag]);

  // Turned off under a finger: the drag it was reading no longer counts.
  React.useLayoutEffect(() => {
    if (!enabled) gesture.current = null;
  }, [enabled]);

  return {
    swipeProps: { ...panHandlers, onTouchEnd: drag.end, onTouchCancel: drag.end, ref },
    swipeStyle: enabled ? webStyle(axis) : undefined,
    isDrag: drag.isDrag,
  };
}
