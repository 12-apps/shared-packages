import { act, fireEvent, screen } from '@testing-library/react';

import type { Size } from './laid-out';

/** jsdom puts everything at the window's corner; this element answers with this box. */
export function standAt(testId: string, x: number, y: number, { width, height }: Size = { width: 40, height: 20 }): void {
  const box = { x, y, left: x, top: y, width, height, right: x + width, bottom: y + height };
  screen.getByTestId(testId).getBoundingClientRect = () => ({ ...box, toJSON: () => box });
}

/** A finger down and up on the layer's backdrop, at a point of the window. */
export function tapAt(backdropId: string, x: number, y: number): void {
  const backdrop = screen.getByTestId(backdropId);
  const at = { clientX: x, clientY: y, pageX: x, pageY: y };
  fireEvent.mouseDown(backdrop, at);
  fireEvent.mouseUp(backdrop, at);
}

/** One press of a mouse as a browser sends it, pointer event included, at a point of the window. */
export function clickAt(target: HTMLElement, x = 0, y = 0): void {
  const at = { clientX: x, clientY: y, pageX: x, pageY: y, button: 0 };
  fireEvent.pointerDown(target, { ...at, pointerType: 'mouse' });
  fireEvent.mouseDown(target, at);
  act(() => {
    fireEvent.mouseUp(target, at);
    fireEvent.click(target, at);
  });
}

/** Back on a device, which this renderer sends as Escape. */
export const goBack = (): void => {
  fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
};
