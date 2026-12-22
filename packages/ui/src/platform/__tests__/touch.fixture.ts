import { fireEvent } from '@testing-library/react';

type Point = readonly [x: number, y: number];

interface TouchLists {
  touches: readonly object[];
  changedTouches: readonly object[];
}

/** jsdom has no way to build a `TouchEvent` with fingers. Like a browser's, this one can be built again from itself. */
class FingerEvent extends Event implements TouchLists {
  readonly touches: readonly object[];
  readonly changedTouches: readonly object[];

  constructor(type: string, init: EventInit & TouchLists & { timeStamp: number }) {
    super(type, init);
    this.touches = init.touches;
    this.changedTouches = init.changedTouches;
    Object.defineProperty(this, 'timeStamp', { value: init.timeStamp });
  }
}

/** One DOM touch event, as react-native-web's responder system reads it: `down` is every finger still on the glass. */
export function touch(
  target: Element,
  type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
  changed: Point,
  at: number,
  down: readonly Point[] = type === 'touchend' || type === 'touchcancel' ? [] : [changed],
): void {
  const list = (points: readonly Point[]) =>
    points.map(([pageX, pageY], identifier) => ({ identifier, pageX, pageY, clientX: pageX, clientY: pageY, target, force: 1 }));
  const event = new FingerEvent(type, {
    bubbles: true,
    cancelable: true,
    touches: list(down),
    changedTouches: list([changed]),
    timeStamp: at,
  });
  fireEvent(target, event);
}

/** One finger from `from` to `to`, and the click a browser sends after it unless told not to. */
export function drag(target: Element, from: Point, to: Point, { ms = 300, click = true } = {}): void {
  touch(target, 'touchstart', from, 1000);
  touch(target, 'touchmove', [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], 1000 + ms / 2);
  touch(target, 'touchmove', to, 1000 + ms);
  touch(target, 'touchend', to, 1000 + ms);
  if (click) fireEvent.click(target);
}
