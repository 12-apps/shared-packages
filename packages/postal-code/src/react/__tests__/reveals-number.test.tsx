// @vitest-environment jsdom
/**
 * When the answer fills the street, the cursor goes to the number: it sits
 * mid-form, below the fold on a phone, and only the person knows it.
 */
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { PostalCodeAddress } from '../types';
import { EMPTY, Form, PREFIX, fromAnswers, type, value } from './harness';

interface Options {
  readonly elsewhere?: boolean;
  readonly focusNumber?: () => void;
  /** Put the cursor in the street before the code is typed (FUT-7204). */
  readonly fromStreet?: boolean;
}

/**
 * Render, type the code, wait for the street, then run the ONE animation
 * frame the reveal waits for, on a clock that fakes nothing else, so "the
 * cursor did not move" is read after the frame that would have moved it.
 */
async function fillFromCode(initial: PostalCodeAddress, options: Options = {}): Promise<ReturnType<typeof vi.spyOn>> {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame'] });
  try {
    render(<Form initial={initial} lookup={vi.fn(fromAnswers)} elsewhere={options.elsewhere} focusNumber={options.focusNumber} />);
    const focus = vi.spyOn(screen.getByTestId(`${PREFIX}-number`), 'focus');
    // eslint-disable-next-line test-flakiness/no-focus-check, test-flakiness/await-async-events -- not a check: the cursor has to sit in the street for real before the code is typed, which a dispatched focus event would not do.
    if (options.fromStreet) screen.getByTestId(`${PREFIX}-street`).focus();
    type('postal-code', '31652-360');
    await waitFor(() => expect(value('street')).toBe('Rua José Cesarino'));
    vi.advanceTimersToNextFrame();
    return focus;
  } finally {
    vi.useRealTimers();
  }
}

describe('an answer that fills the street', () => {
  it('puts the cursor in the number', async () => {
    const focus = await fillFromCode(EMPTY);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('leaves the cursor alone when the number is already filled in', async () => {
    const focus = await fillFromCode({ ...EMPTY, number: '40' });
    expect(focus).not.toHaveBeenCalled();
  });

  it('does not pull the cursor away from a field the person moved on to', async () => {
    const focus = await fillFromCode(EMPTY, { elsewhere: true });
    expect(focus).not.toHaveBeenCalled();
  });

  it('takes the cursor from the street, where the person typed the address (FUT-7204)', async () => {
    const focus = await fillFromCode(EMPTY, { fromStreet: true });
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("calls the host's focusNumber port instead, under the same guard", async () => {
    const focusNumber = vi.fn();
    const focus = await fillFromCode(EMPTY, { focusNumber });
    expect(focusNumber).toHaveBeenCalledTimes(1);
    expect(focus).not.toHaveBeenCalled();
  });

  it('does not call the focusNumber port when the person moved on', async () => {
    const focusNumber = vi.fn();
    await fillFromCode(EMPTY, { focusNumber, elsewhere: true });
    expect(focusNumber).not.toHaveBeenCalled();
  });
});
