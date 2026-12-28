import { act, createEvent, fireEvent } from '@testing-library/react';

/** What a browser sends for one press of the mouse: a bare `click` is no press to React Native's responders. */
export function pressWithMouse(target: HTMLElement): void {
  fireEvent.mouseDown(target);
  // One `act`: a browser sends the click before React has taken a closed overlay out of the page.
  act(() => {
    fireEvent.mouseUp(target);
    fireEvent.click(target);
  });
}

/** One tap; tells whether the browser would still send the click that follows it. */
export function tap(target: HTMLElement): { clickFollows: boolean } {
  const touch = { identifier: 1, target, pageX: 5, pageY: 5, clientX: 5, clientY: 5 };
  fireEvent.touchStart(target, { touches: [touch], changedTouches: [touch] });
  const end = createEvent.touchEnd(target, { touches: [], changedTouches: [touch] });
  fireEvent(target, end);
  return { clickFollows: !end.defaultPrevented };
}
