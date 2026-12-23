import * as React from 'react';
import { Platform, type GestureResponderEvent, type View, type ViewProps, type ViewStyle } from 'react-native';

import { DRAG_SLOP, useDragResponder, type DragOffset } from './drag-responder.native';
import { hearLostTouchEnd, type WebEvent, type WebNode } from './use-swipe.native';
import { hearEscape } from './web-keys';

/** How long a finger rests before it holds what it is on. Under the half second a browser waits for its own menu. */
export const LONG_PRESS_MS = 400;

/** Where a finger is, in the page's own coordinates (`pageX`, `pageY`). */
export interface TouchPoint {
  x: number;
  y: number;
}

export interface LongPressDragOptions<Source> {
  enabled: boolean;
  /** The view that has {@link LongPressDrag.surfaceProps}. */
  surface: React.RefObject<View | null>;
  /** The finger rested on `source`: it is held from now on. */
  onHold: (source: Source) => void;
  /** The finger moved while it holds. */
  onMove: (point: TouchPoint) => void;
  /** Lifted while it holds `source`, moved or not: whether that is a tap is the caller's to say, from `point`. */
  onDrop: (point: TouchPoint, source: Source) => void;
  /** Let go of with nothing to report: a second finger, Escape, taken by the system, or disabled. */
  onCancel: () => void;
}

export interface LongPressDrag<Source> {
  /** Call on the `onTouchStart` of each thing that can be held; the innermost one wins. */
  land: (event: GestureResponderEvent, source: Source) => void;
  /** On the view the drag happens over, AROUND any scroller: iOS stops a scroller only for a view that contains it. */
  surfaceProps: ViewProps;
  surfaceStyle: ViewStyle | undefined;
  /** Something is held: a scroller inside must not scroll. */
  held: boolean;
  cancel: () => void;
}

interface Touch<Source> extends TouchPoint {
  source: Source;
  /** Every view under the finger has heard it land. */
  landed: boolean;
  held: boolean;
  dragging: boolean;
}

const IS_WEB = Platform.OS === 'web';

/** A browser would select the words under a resting finger, or offer its own menu for them. */
const SURFACE = { userSelect: 'none', WebkitTouchCallout: 'none' } as ViewStyle;

const fingers = ({ nativeEvent }: GestureResponderEvent): number => nativeEvent.touches?.length ?? 0;

const pointOf = ({ nativeEvent }: GestureResponderEvent): TouchPoint => {
  // A browser's lift has no finger left down, and no place of its own: only the finger that changed has one.
  const { pageX, pageY } = nativeEvent.touches?.[0] ?? nativeEvent.changedTouches?.[0] ?? nativeEvent;
  return { x: pageX, y: pageY };
};

const movedBy = ({ x, y }: TouchPoint, { dx, dy }: DragOffset): TouchPoint => ({ x: x + dx, y: y + dy });

/**
 * What a browser needs told: that a held finger does not scroll the page (its
 * own `touchmove` must be refused, which React's passive listener cannot), that
 * a held finger's lift is not a click (the click would land on whatever is
 * there by then), and that a long press opens no menu.
 */
function holdBrowser(node: WebNode, touch: React.RefObject<Touch<unknown> | null>, escaped: React.RefObject<boolean>): () => void {
  const refuse = (when: () => boolean | undefined) => (event: WebEvent) => {
    if (when()) event.preventDefault();
  };
  const listeners = {
    touchmove: refuse(() => touch.current?.held),
    touchstart: () => void (escaped.current = false),
    touchend: refuse(() => escaped.current || touch.current?.held),
    contextmenu: refuse(() => touch.current !== null),
  };
  const types = Object.keys(listeners) as (keyof typeof listeners)[];
  types.forEach((type) => node.addEventListener(type, listeners[type], { passive: false }));
  const stopHearing = hearLostTouchEnd(node);
  return () => {
    types.forEach((type) => node.removeEventListener(type, listeners[type]));
    stopHearing();
  };
}

/** What the surface hears of a finger until the drag: a second one lets go, a move before the hold ends the wait. */
function surfaceTouches(touch: React.RefObject<Touch<unknown> | null>, cancel: () => void, drop: (point: TouchPoint) => void): ViewProps {
  // Once it drags, the responder is the one that hears the finger.
  const letGo = (): void => {
    if (!touch.current?.dragging) cancel();
  };
  return {
    onTouchStart: (event) => {
      if (fingers(event) > 1) letGo();
      else if (touch.current) touch.current.landed = true;
    },
    onTouchMove: (event) => {
      const current = touch.current;
      if (fingers(event) > 1) cancel();
      if (!current || current.held) return;
      const { x, y } = pointOf(event);
      if (Math.max(Math.abs(x - current.x), Math.abs(y - current.y)) > DRAG_SLOP) cancel();
    },
    onTouchEnd: (event) => {
      if (!touch.current?.dragging) drop(pointOf(event));
    },
    onTouchCancel: letGo,
  };
}

/**
 * A DRAG THAT STARTS WITH A LONG PRESS, over the shared responder.
 *
 * The scroll comes first: a finger that moves before the time is up is the
 * scroll's. Once held, the thing follows the finger until it lifts. A second
 * finger anywhere, or Escape in a browser, ends it with nothing to report. The
 * lift of a held finger is the caller's alone: no press may answer it as well.
 */
export function useLongPressDrag<Source>(options: LongPressDragOptions<Source>): LongPressDrag<Source> {
  const { enabled, surface } = options;
  const latest = React.useRef(options);
  latest.current = options;
  const touch = React.useRef<Touch<Source> | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Escape let go of what this finger held: its lift is not a click. */
  const escaped = React.useRef(false);
  const [held, setHeld] = React.useState(false);

  /** The touch is over; returns what it was. */
  const finish = React.useCallback((): Touch<Source> | null => {
    const was = touch.current;
    clearTimeout(timer.current);
    touch.current = null;
    setHeld(false);
    return was;
  }, []);
  const cancel = React.useCallback((): void => {
    if (finish()?.held) latest.current.onCancel();
  }, [finish]);

  const drop = (point: TouchPoint): void => {
    const was = finish();
    if (was?.held) latest.current.onDrop(point, was.source);
  };

  const land = (event: GestureResponderEvent, source: Source): void => {
    if (!enabled || fingers(event) > 1 || touch.current?.landed === false) return;
    cancel();
    const landing: Touch<Source> = { ...pointOf(event), source, landed: false, held: false, dragging: false };
    touch.current = landing;
    timer.current = setTimeout(() => {
      landing.held = true;
      setHeld(true);
      latest.current.onHold(source);
    }, LONG_PRESS_MS);
  };

  const follow = (offset: DragOffset): void => {
    const current = touch.current;
    if (!current) return;
    current.dragging = true;
    latest.current.onMove(movedBy(current, offset));
  };
  const end = (offset: DragOffset): void => {
    if (touch.current) drop(movedBy(touch.current, offset));
  };
  const responder = useDragResponder({ enabled: held, onStart: follow, onMove: follow, onEnd: end, onCancel: cancel });

  React.useLayoutEffect(() => {
    if (!enabled) return undefined;
    const release = IS_WEB && surface.current ? holdBrowser(surface.current as unknown as WebNode, touch, escaped) : undefined;
    return () => {
      release?.();
      cancel();
    };
  }, [enabled, surface, cancel]);
  const escape = React.useCallback((): void => {
    escaped.current = true;
    cancel();
  }, [cancel]);
  React.useLayoutEffect(() => (IS_WEB && held ? hearEscape(escape) : undefined), [held, escape]);

  return {
    land,
    held,
    cancel,
    surfaceStyle: IS_WEB && enabled ? SURFACE : undefined,
    surfaceProps: {
      ...responder,
      // Heard for a finger that lands off the surface too. The responder itself follows its first finger past a second.
      onResponderStart: (event) => {
        responder.onResponderStart?.(event);
        if (fingers(event) > 1) cancel();
      },
      ...surfaceTouches(touch, cancel, drop),
    },
  };
}
