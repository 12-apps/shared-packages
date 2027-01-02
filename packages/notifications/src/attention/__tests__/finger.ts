import { createEvent, fireEvent } from '@testing-library/react';

type Point = readonly [x: number, y: number];

/**
 * A finger, for the native test lane. react-native-web hears a mouse as a
 * touch, and drops a move stamped with the time of the one before it, so each
 * event is stamped later than the last.
 */
export class Finger {
  private clock = 1;

  private send(type: 'mouseDown' | 'mouseMove' | 'mouseUp', target: Element, [x, y]: Point): void {
    const event = createEvent[type](target, { button: 0, buttons: type === 'mouseUp' ? 0 : 1, clientX: x, clientY: y });
    this.clock += 16;
    Object.defineProperty(event, 'timeStamp', { value: this.clock });
    fireEvent(target, event);
  }

  /** Down, travelling, and up: a drag, or a flick. */
  drag(target: Element, from: Point, to: Point): void {
    this.send('mouseDown', target, from);
    this.send('mouseMove', target, to);
    this.send('mouseUp', target, to);
  }

  /** Down and up in one place, with the click a browser sends after it. */
  tap(target: Element, at: Point): void {
    this.send('mouseDown', target, at);
    this.send('mouseUp', target, at);
    fireEvent.click(target, { detail: 1 });
  }
}
