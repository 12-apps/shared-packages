// @vitest-environment jsdom
/**
 * A required field keeps its height while its lines come and go: the lookup's
 * line and the block's share ONE slot, which holds every line it can show
 * see-through, so the form below never moves under the cursor and no blank
 * line sits above or below the one shown (rounds 1 and 2, UI F1 and F3 of
 * FUT-7335). The heights themselves are pinned by the harness spec at 390
 * and 1280, where a line wraps or does not.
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

/** The ONE line under the code, shared by the lookup and the block. */
function slot(): HTMLElement {
  const all = screen.getAllByTestId(field().status);
  expect(all).toHaveLength(1);
  return all[0] as HTMLElement;
}

/** The lines drawn see-through to hold the slot's height. */
function ghosts(): string[] {
  return [...slot().children].filter((cell) => cell.getAttribute('aria-hidden') === 'true').map((cell) => cell.textContent ?? '');
}

/** The lines a person sees (and hears). */
function shown(): string[] {
  return [...slot().children].filter((cell) => cell.getAttribute('aria-hidden') !== 'true').map((cell) => cell.textContent ?? '');
}

/**
 * The slot holds every line it can show, the same set in every state, so it
 * is always as tall as its tallest line; at most one line shows, inside it,
 * and no other room is held anywhere.
 */
function expectSteady(held: readonly string[]): void {
  expect(ghosts()).toEqual(held);
  expect(shown().length).toBeLessThanOrEqual(1);
  for (const line of shown()) expect(held).toContain(line);
  expect(screen.queryAllByTestId(`${field().status}-room`)).toHaveLength(0);
  for (const line of screen.queryAllByTestId(block().line)) expect(slot().contains(line)).toBe(true);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
});

afterEach(() => {
  vi.useRealTimers();
});

const answering = (answer: StreetSearchResult): Search => vi.fn(async () => answer);

describe('a required field keeps its height', () => {
  it('holds one slot from the help line through searching to a fill and its lookup', async () => {
    const answer = deferred();
    render(<StaffForm initial={DOOR} search={vi.fn(() => answer.promise)} />);
    const held = ghosts();
    expect(held.length).toBeGreaterThan(1);
    expectSteady(held);
    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    expectSteady(held);
    answer.resolve(found([candidate('01310100')]));
    await settle();
    expectSteady(held);
    await act(async () => {
      vi.advanceTimersByTime(1_000);
    });
    expectSteady(held);
    expect(shown()).toHaveLength(1);
  });

  it('shows the help line in the slot, then the lookup line in the same slot once a code is typed', async () => {
    render(<StaffForm initial={{ ...DOOR, street: '' }} search={answering(found([]))} />);
    const held = ghosts();
    expectSteady(held);
    expect(screen.getByTestId(block().line)).toBeTruthy();
    type('postal-code', '3');
    expectSteady(held);
    expect(shown()).toHaveLength(0);
    type('postal-code', '31615-100');
    await settle();
    expectSteady(held);
  });

  it('holds the slot after a pick from the list, the pick\'s line in it', async () => {
    const two = found([candidate('01310100', 'Rua Sete', 'até 500'), candidate('01310200', 'Rua Sete', 'de 501 ao fim')]);
    render(<StaffForm initial={DOOR} search={answering(two)} />);
    const held = ghosts();
    await settle();
    expectSteady(held);
    fireEvent.click(screen.getByTestId(block().pick('01310200')));
    await settle();
    expectSteady(held);
    expect(shown()).toEqual([screen.getByTestId(block().line).textContent]);
  });

  it('holds the slot while "no postal code" is ticked and after it is unticked', async () => {
    render(<StaffForm initial={DOOR} search={answering(found([]))} />);
    await settle();
    const held = ghosts();
    const box = (): HTMLElement => screen.getByTestId(block().noPostalCode).querySelector('input') ?? screen.getByTestId(block().noPostalCode);
    fireEvent.click(box());
    await settle();
    expectSteady(held);
    expect(shown()).toHaveLength(0);
    fireEvent.click(box());
    await settle();
    expectSteady(held);
  });

  it('keeps the held lines silent: hidden from assistive technology, never carrying a test id', () => {
    render(<StaffForm initial={{ ...DOOR, street: '' }} search={answering(found([]))} />);
    type('postal-code', '3');
    const cells = [...slot().children].filter((cell) => cell.getAttribute('aria-hidden') === 'true');
    expect(cells.length).toBeGreaterThan(1);
    expect(cells.flatMap((cell) => [...cell.querySelectorAll('[data-testid]')])).toEqual([]);
    expect(slot().getAttribute('role')).toBe('status');
  });
});
