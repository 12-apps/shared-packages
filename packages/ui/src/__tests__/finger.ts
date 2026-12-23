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

/** One finger, new for each test: `beforeEach` makes it and `afterEach` lifts it. */
export class Finger {
  private clock = 1;
  private touching = false;

  private send(type: 'mouseDown' | 'mouseMove' | 'mouseUp', target: Element, [x, y]: Point): void {
    const buttons = type === 'mouseUp' ? 0 : 1;
    const event = createEvent[type](target, { button: 0, buttons, clientX: x, clientY: y });
    this.clock += 16;
    if (type !== 'mouseMove') this.touching = type === 'mouseDown';
    Object.defineProperty(event, 'timeStamp', { value: this.clock });
    fireEvent(target, event);
  }

  down(target: Element, ...at: Point): void {
    this.send('mouseDown', target, at);
  }

  move(target: Element, ...to: Point): void {
    this.send('mouseMove', target, to);
  }

  up(target: Element, ...at: Point): void {
    this.send('mouseUp', target, at);
  }

  /** The system takes the touch away, as a call or a gesture of its own does. */
  taken(target: Element): void {
    this.touching = false;
    fireEvent.dragStart(target);
  }

  /** For `afterEach`: no test leaves a finger on the screen for the next one. */
  lift(): void {
    if (this.touching) this.send('mouseUp', document.body, [0, 0]);
  }
}

/** More than one finger at a time, as the touch events a phone's browser sends. */
export class Hand {
  private static clock = 1;
  private readonly on = new Map<number, { target: Element; at: Point }>();

  private touch(identifier: number): object {
    const { target, at: [x, y] } = this.on.get(identifier) ?? { target: document.body, at: [0, 0] };
    return { identifier, target, clientX: x, clientY: y, pageX: x, pageY: y, force: 1 };
  }

  private send(type: 'touchStart' | 'touchMove' | 'touchEnd', identifier: number): void {
    const target = this.on.get(identifier)?.target ?? document.body;
    const changedTouches = [this.touch(identifier)];
    if (type === 'touchEnd') this.on.delete(identifier);
    const touches = [...this.on.keys()].map((one) => this.touch(one));
    const event = createEvent[type](target, { touches, changedTouches });
    Hand.clock += 16;
    Object.defineProperty(event, 'timeStamp', { value: Hand.clock });
    fireEvent(target, event);
  }

  down(identifier: number, target: Element, ...at: Point): void {
    this.on.set(identifier, { target, at });
    this.send('touchStart', identifier);
  }

  move(identifier: number, ...at: Point): void {
    this.on.set(identifier, { target: this.on.get(identifier)?.target ?? document.body, at });
    this.send('touchMove', identifier);
  }

  up(identifier: number): void {
    this.send('touchEnd', identifier);
  }

  /** For `afterEach`: no test leaves a finger on the screen for the next one. */
  lift(): void {
    for (const identifier of [...this.on.keys()]) this.up(identifier);
  }
}
