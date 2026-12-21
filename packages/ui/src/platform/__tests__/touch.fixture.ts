import { fireEvent } from '@testing-library/react';

export type Point = readonly [x: number, y: number];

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
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    touches: { value: list(down) },
    changedTouches: { value: list([changed]) },
    timeStamp: { value: at },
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
