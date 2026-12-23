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
  /** Lets go of it: what is left of that touch does nothing. */
  cancel: () => void;
  /** Whether a press arriving now is the lift of a finger that held, or was let go of: a device presses before the touch ends. */
  takesPress: () => boolean;
}

interface Touch<Source> extends TouchPoint {
  source: Source;
  /** Every view under the finger has heard it land. */
  landed: boolean;
  held: boolean;
  dragging: boolean;
}

interface Hand<Source = unknown> {
  touch: Touch<Source> | null;
  /** What the finger held was let go of under it: its lift is no press. */
  spent: boolean;
  /** Whether another finger has landed since this one. */
  others: () => boolean;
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
 * Whether another finger has landed since this event, off the view too: the history a responder
 * event carries is one live record of every finger (react-native's types leave it out).
 */
function hearOthers(event: GestureResponderEvent): () => boolean {
  const { touchBank } = (event as unknown as { touchHistory: { touchBank: ({ startTimeStamp: number } | undefined)[] } }).touchHistory;
  const starts = touchBank.map((finger) => finger?.startTimeStamp);
  return () => touchBank.some((finger, index) => finger?.startTimeStamp !== starts[index]);
}

/**
 * What a browser needs told: a held finger does not scroll (React's passive listener cannot refuse a `touchmove`),
 * its lift is no click on whatever is there by then, and it opens no menu. What it tells: a second finger anywhere.
 */
function holdBrowser(node: WebNode, hand: Hand, cancel: () => void): () => void {
  const refuse = (when: () => boolean | undefined) => (event: WebEvent & { cancelable?: boolean }) => {
    if (event.cancelable && when()) event.preventDefault();
  };
  const listeners = {
    touchmove: refuse(() => hand.touch?.held),
    touchend: refuse(() => hand.spent || hand.touch?.held),
    contextmenu: refuse(() => hand.touch !== null),
  };
  const types = Object.keys(listeners) as (keyof typeof listeners)[];
  types.forEach((type) => node.addEventListener(type, listeners[type], { passive: false }));
  const stopHearing = hearLostTouchEnd(node);
  const page = globalThis as unknown as WebNode;
  const second = ({ touches }: WebEvent): void => void (touches.length > 1 && cancel());
  page.addEventListener('touchstart', second, true);
  return () => {
    types.forEach((type) => node.removeEventListener(type, listeners[type]));
    stopHearing();
    page.removeEventListener('touchstart', second, true);
  };
}

/** What the surface hears of a finger: a second one lets go, a move before the hold ends the wait. */
function surfaceTouches(hand: Hand, cancel: () => void, release: () => void, drop: (point: TouchPoint) => void): ViewProps {
  return {
    onTouchStart: (event) => {
      if (fingers(event) > 1) return cancel();
      hand.spent = false;
      if (hand.touch) hand.touch.landed = true;
    },
    onTouchMove: (event) => {
      const current = hand.touch;
      if (hand.others()) cancel();
      if (!current || current.held) return;
      const { x, y } = pointOf(event);
      if (Math.max(Math.abs(x - current.x), Math.abs(y - current.y)) > DRAG_SLOP) release();
    },
    // Once it drags, the responder is the one that hears the finger lift.
    onTouchEnd: (event) => {
      if (!hand.touch?.dragging) drop(pointOf(event));
      if (fingers(event) === 0) hand.spent = false;
    },
    onTouchCancel: release,
  };
}

/**
 * A DRAG THAT STARTS WITH A LONG PRESS, over the shared responder.
 *
 * A finger that moves before the time is up is the scroll's. Once held, the thing follows it until it lifts,
 * and no press may answer that lift as well. A second finger anywhere, or Escape in a browser, ends it with
 * nothing to report. An iPhone tells of a finger off the surface only when the held one moves or lifts: what
 * is held stays lit until then.
 */
export function useLongPressDrag<Source>(options: LongPressDragOptions<Source>): LongPressDrag<Source> {
  const { enabled, surface } = options;
  const latest = React.useRef(options);
  latest.current = options;
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { current: hand } = React.useRef<Hand<Source>>({ touch: null, spent: false, others: () => false });
  const [held, setHeld] = React.useState(false);

  /** The touch is over; returns what it was. */
  const finish = React.useCallback((): Touch<Source> | null => {
    const was = hand.touch;
    clearTimeout(timer.current);
    hand.touch = null;
    setHeld(false);
    return was;
  }, [hand]);
  const release = React.useCallback((): void => {
    if (finish()?.held) latest.current.onCancel();
  }, [finish]);
  const cancel = React.useCallback((): void => {
    hand.spent ||= hand.touch !== null;
    release();
  }, [hand, release]);

  const drop = (point: TouchPoint): void => {
    if (hand.others()) release();
    const was = finish();
    if (was?.held) latest.current.onDrop(point, was.source);
  };

  const land = (event: GestureResponderEvent, source: Source): void => {
    // React Native before 0.82 cannot say where a view is, so nothing could tell what a finger drags over.
    if (!enabled || !surface.current?.getBoundingClientRect || fingers(event) > 1 || hand.touch?.landed === false) return;
    release();
    const landing: Touch<Source> = { ...pointOf(event), source, landed: false, held: false, dragging: false };
    hand.touch = landing;
    timer.current = setTimeout(() => {
      if (hand.others()) return cancel();
      landing.held = true;
      setHeld(true);
      latest.current.onHold(source);
    }, LONG_PRESS_MS);
  };

  const follow = (offset: DragOffset): void => {
    if (!hand.touch) return;
    hand.touch.dragging = true;
    latest.current.onMove(movedBy(hand.touch, offset));
  };
  const end = (offset: DragOffset): void => void (hand.touch && drop(movedBy(hand.touch, offset)));
  const responder = useDragResponder({ enabled: held, onStart: follow, onMove: follow, onEnd: end, onCancel: release });

  React.useLayoutEffect(() => {
    if (!enabled) return undefined;
    const letBrowserGo = IS_WEB && surface.current ? holdBrowser(surface.current as unknown as WebNode, hand, cancel) : undefined;
    return () => {
      letBrowserGo?.();
      release();
    };
  }, [enabled, surface, hand, cancel, release]);
  React.useLayoutEffect(() => (IS_WEB && held ? hearEscape(cancel) : undefined), [held, cancel]);

  return {
    land,
    held,
    cancel,
    takesPress: () => held || (!IS_WEB && (hand.spent || (hand.touch !== null && hand.others()))),
    surfaceStyle: IS_WEB && enabled ? SURFACE : undefined,
    surfaceProps: {
      ...responder,
      onStartShouldSetResponderCapture: (event) => {
        if (fingers(event) === 1) hand.others = hearOthers(event);
        return responder.onStartShouldSetResponderCapture?.(event) ?? false;
      },
      ...surfaceTouches(hand, cancel, release, drop),
    },
  };
}
