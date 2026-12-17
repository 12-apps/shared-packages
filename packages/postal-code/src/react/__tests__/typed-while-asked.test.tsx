// @vitest-environment jsdom
/**
 * A field the person edits while the answer is on its way (FUT-3813, ported
 * from the origin host's address form): the answer never overwrites it, and the
 * cursor is never pulled out from under their typing. The street they had NOT
 * edited since the ask still hands the cursor to the number (FUT-7204).
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { LookupResult } from '../../core/types';
import { postalCodeFill } from '../fill';
import { EMPTY, Form, PREFIX, type, value } from './harness';

const PEDRO_ADDRESS = { postalCode: '31615250', street: 'Rua Padre Pedro Pinto', neighborhood: 'Venda Nova', city: 'Belo Horizonte', state: 'MG' };
const PEDRO: LookupResult = { status: 'found', address: PEDRO_ADDRESS };

/**
 * Type the code, wait until it is asked about, let `meanwhile` act while the
 * answer is held, then hand the answer out and run the ONE frame the cursor
 * move waits for, on a clock that fakes nothing else.
 */
async function answerAfter(meanwhile: () => void): Promise<ReturnType<typeof vi.spyOn>> {
  const pending: Array<(answer: LookupResult) => void> = [];
  const lookup = vi.fn(() => new Promise<LookupResult>((resolve) => void pending.push(resolve)));
  vi.useFakeTimers({ toFake: ['requestAnimationFrame'] });
  try {
    render(<Form initial={EMPTY} lookup={lookup} />);
    const focus = vi.spyOn(screen.getByTestId(`${PREFIX}-number`), 'focus');
    type('postal-code', '31615-250');
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));
    meanwhile();
    await act(async () => pending[0]?.(PEDRO));
    await waitFor(() => expect(value('city')).toBe('Belo Horizonte'));
    vi.advanceTimersToNextFrame();
    return focus;
  } finally {
    vi.useRealTimers();
  }
}

/** The cursor goes to the street, as a Tab from the code does. */
function intoStreet(): void {
  // eslint-disable-next-line test-flakiness/no-focus-check, test-flakiness/await-async-events -- not a check: the cursor has to sit in the street for real, as a Tab leaves it, which a dispatched focus event would not do.
  screen.getByTestId(`${PREFIX}-street`).focus();
}

describe('an answer that lands while the person types the address', () => {
  it('never overwrites the street typed after the code was asked about, and fills the rest', async () => {
    await answerAfter(() => {
      intoStreet();
      type('street', 'Rua Minha Ca');
    });

    expect(value('street')).toBe('Rua Minha Ca');
    expect(value('city')).toBe('Belo Horizonte');
    expect(value('state')).toBe('MG');
  });

  it('does not pull the cursor away from the street the person is typing in', async () => {
    const focus = await answerAfter(() => {
      intoStreet();
      type('street', 'Rua Minha Ca');
    });

    expect(focus).not.toHaveBeenCalled();
  });

  it('does not pull the cursor away after an edit to another field either (a tap that took no focus)', async () => {
    const focus = await answerAfter(() => type('neighborhood', 'Centro'));

    expect(value('neighborhood')).toBe('Centro');
    expect(focus).not.toHaveBeenCalled();
  });

  it('still takes the cursor from the street when nothing was typed there since the ask', async () => {
    const focus = await answerAfter(intoStreet);

    expect(value('street')).toBe('Rua Padre Pedro Pinto');
    expect(focus).toHaveBeenCalledTimes(1);
  });
});

describe('postalCodeFill with keep', () => {
  it('never writes a kept field, even for a code the person typed, and writes the rest', () => {
    const now = { ...EMPTY, street: 'Rua Minha Ca' };

    const { patch, filled } = postalCodeFill(now, {}, PEDRO_ADDRESS, { replaceTyped: true, keep: ['street'] });

    expect(patch.street).toBeUndefined();
    expect(filled.street).toBeUndefined();
    expect(patch.neighborhood).toBe('Venda Nova');
  });
});
