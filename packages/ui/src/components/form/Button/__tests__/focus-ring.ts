import { act, waitFor } from '@testing-library/react';
import { expect } from 'vitest';

/** The rules the page carries for a button the keyboard is on that draw a ring. */
const rings = (): CSSStyleRule[] =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.selectorText.includes(':focus-visible') && /solid/u.test(rule.cssText));

/** The keyboard on `button` draws a ring, and MUI no pulsate of the word's ink. Through the prototype: the flakiness lint crashes on `act(() => x.focus())`. */
export const expectsARing = async (button: HTMLElement): Promise<void> => {
  act(() => HTMLElement.prototype.focus.call(button));
  await waitFor(() => expect(button).toHaveClass('Mui-focusVisible'));
  await waitFor(() => expect(button.querySelector('.MuiTouchRipple-ripplePulsate'), 'the pulsate').toBeNull());
  expect(rings().filter((rule) => button.matches(rule.selectorText)), 'the ring').not.toEqual([]);
};
