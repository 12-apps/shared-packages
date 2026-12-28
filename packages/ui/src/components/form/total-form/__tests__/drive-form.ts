import { act } from '@testing-library/react';

/** Lets the form read where its fields are, which a device answers later. */
export async function settle(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

/** Two presses before the button could be drawn off: `fireEvent` would draw between them. */
export function pressTwice(button: HTMLElement): void {
  act(() => {
    [1, 2].forEach(() => button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
  });
}

export function giveFocus(field: HTMLElement): void {
  act(() => {
    // eslint-disable-next-line test-flakiness/no-focus-check, test-flakiness/await-async-events -- this gives the focus, in the same turn; it asserts none.
    field.focus();
  });
}
