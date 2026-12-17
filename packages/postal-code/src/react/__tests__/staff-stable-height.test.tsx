// @vitest-environment jsdom
/**
 * A required field keeps its height while its lines come and go: the lookup's
 * line and the block's line each hold one line's room while empty, so the
 * form below never moves under the cursor (round 1 UI F1 of FUT-7335).
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { StreetSearchResult } from '../../core/types';
import { postalCodeTestIds } from '../postal-code-field';
import { requiredBlockTestIds } from '../required-block';
import { PREFIX, type } from './harness';
import { DOOR, StaffForm, candidate, deferred, found, settle, type Search } from './staff-harness';

/** The block's and the field's test ids, read fresh in each test. */
const block = (): ReturnType<typeof requiredBlockTestIds> => requiredBlockTestIds(PREFIX);
const field = (): ReturnType<typeof postalCodeTestIds> => postalCodeTestIds(PREFIX);

/** The lookup's slot: its line, or the room held for it. Exactly one line, always. */
function lookupLines(): number {
  const said = (screen.getByTestId(field().status).textContent ?? '') === '' ? 0 : 1;
  return said + screen.queryAllByTestId(`${field().status}-room`).length;
}

/** The block's slot: its line, or the room held for it. Exactly one line, always, unless the codes are listed. */
function blockLines(): number {
  return screen.queryAllByTestId(block().line).length + screen.queryAllByTestId(block().lineRoom).length;
}

/** Both slots hold exactly one line each. */
function expectSteady(): void {
  expect(lookupLines()).toBe(1);
  expect(blockLines()).toBe(1);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
});

afterEach(() => {
  vi.useRealTimers();
});

const answering = (answer: StreetSearchResult): Search => vi.fn(async () => answer);

describe('a required field keeps its height', () => {
  it('holds both lines from the help line through searching to a fill and its lookup', async () => {
    const answer = deferred();
    render(<StaffForm initial={DOOR} search={vi.fn(() => answer.promise)} />);
    expectSteady();
    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    expectSteady();
    answer.resolve(found([candidate('01310100')]));
    await settle();
    expectSteady();
    await act(async () => {
      vi.advanceTimersByTime(1_000);
    });
    expectSteady();
  });

  it('holds the block line once a typed code takes the help line away', async () => {
    render(<StaffForm initial={{ ...DOOR, street: '' }} search={answering(found([]))} />);
    expectSteady();
    type('postal-code', '3');
    expectSteady();
    type('postal-code', '31615-100');
    await settle();
    expectSteady();
  });

  it('holds both lines after a pick from the list', async () => {
    const two = found([candidate('01310100', 'Rua Sete', 'até 500'), candidate('01310200', 'Rua Sete', 'de 501 ao fim')]);
    render(<StaffForm initial={DOOR} search={answering(two)} />);
    await settle();
    expect(blockLines()).toBe(0);
    fireEvent.click(screen.getByTestId(block().pick('01310200')));
    await settle();
    expectSteady();
  });

  it('holds the block line while "no postal code" is ticked', async () => {
    render(<StaffForm initial={DOOR} search={answering(found([]))} />);
    await settle();
    fireEvent.click(screen.getByTestId(block().noPostalCode).querySelector('input') ?? screen.getByTestId(block().noPostalCode));
    await settle();
    expectSteady();
  });

  it('keeps the held room silent: hidden from assistive technology, a blank line', () => {
    render(<StaffForm initial={{ ...DOOR, street: '' }} search={answering(found([]))} />);
    type('postal-code', '3');
    const room = screen.getByTestId(block().lineRoom);
    expect(room.getAttribute('aria-hidden')).toBe('true');
    expect(room.textContent).toBe('\u00A0');
  });
});
