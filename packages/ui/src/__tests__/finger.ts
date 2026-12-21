import { createEvent, fireEvent } from '@testing-library/react';

/**
 * A finger, for the native test lane.
 *
 * react-native-web hears a mouse as a touch. Two things it needs that
 * `fireEvent` alone does not give: a time that moves on between two events,
 * because PanResponder drops a move stamped like the one before it, and a
 * release at the end of each test, because one responder serves the page.
 */
type Point = readonly [x: number, y: number];

let clock = 1;
let touching: Element | null = null;

function send(type: 'mouseDown' | 'mouseMove' | 'mouseUp', target: Element, [x, y]: Point): void {
  const buttons = type === 'mouseUp' ? 0 : 1;
  const event = createEvent[type](target, { button: 0, buttons, clientX: x, clientY: y });
  clock += 16;
  if (type !== 'mouseMove') touching = type === 'mouseDown' ? target : null;
  Object.defineProperty(event, 'timeStamp', { value: clock });
  fireEvent(target, event);
}

export const finger = {
  down: (target: Element, ...at: Point): void => send('mouseDown', target, at),
  move: (target: Element, ...to: Point): void => send('mouseMove', target, to),
  up: (target: Element, ...at: Point): void => send('mouseUp', target, at),
  /** The system takes the touch away, as a call or a gesture of its own does. */
  taken: (target: Element): void => {
    touching = null;
    fireEvent.dragStart(target);
  },
  /** For `afterEach`: no test leaves a finger on the screen for the next one. */
  lift: (): void => {
    if (touching) send('mouseUp', document.body, [0, 0]);
  },
};
