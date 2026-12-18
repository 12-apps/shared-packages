// @vitest-environment jsdom
/**
 * The listed codes and the box for a keyboard: the host's marks on each one
 * focusable control, one tab stop per row, Enter and Space pick, and the
 * cursor goes on to the number after a pick.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { requiredBlockTestIds } from '../required-block';
import { PREFIX, value } from './harness';
import { DOOR, StaffForm, candidate, flush, found, settle, type Search } from './staff-harness';

const ids = requiredBlockTestIds(PREFIX);
const MARKS = { 'data-keyboard-stop': 'address' } as const;
const two = (): Search =>
  vi.fn(async () => found([candidate('01310100', 'Rua Sete', '(Jd S Maria)'), candidate('01310200')]));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
});

afterEach(() => {
  vi.useRealTimers();
});

const row = (code: string): HTMLElement => screen.getByTestId(ids.pick(code));
const box = (): HTMLInputElement => screen.getByTestId(ids.noPostalCode).querySelector('input') as HTMLInputElement;

/** Run the one animation frame the reveal waits for. */
async function frame(): Promise<void> {
  await act(async () => {
    vi.advanceTimersToNextFrame();
  });
}

describe('the marks', () => {
  it('puts the host marks on each row and on the box', async () => {
    render(<StaffForm initial={DOOR} search={two()} marks={MARKS} />);
    await settle();
    expect(row('01310100').getAttribute('data-keyboard-stop')).toBe('address');
    expect(row('01310200').getAttribute('data-keyboard-stop')).toBe('address');
    expect(box().getAttribute('data-keyboard-stop')).toBe('address');
  });

  it('puts none without marks', async () => {
    render(<StaffForm initial={DOOR} search={two()} />);
    await settle();
    expect(row('01310100').getAttribute('data-keyboard-stop')).toBeNull();
    expect(box().getAttribute('data-keyboard-stop')).toBeNull();
  });

  it('gives each row one tab stop, named by its whole line with the code in bold', async () => {
    render(<StaffForm initial={DOOR} search={two()} marks={MARKS} />);
    await settle();
    const first = row('01310100');
    // eslint-disable-next-line test-flakiness/no-focus-check -- not a focus state: the row's tab stop is a rendered attribute, read after the list settled.
    expect(first.tabIndex).toBe(0);
    expect(first.getAttribute('role')).toBe('button');
    expect(first.querySelectorAll('[tabindex], button, input, a[href]')).toHaveLength(0);
    expect(first.getAttribute('aria-label')).toBe('01310-100 · Rua Sete (Jd S Maria) · Jardim Novo · São Paulo/SP');
    expect(first.querySelector('strong')?.textContent).toBe('01310-100');
  });
});

describe('the keyboard', () => {
  it.each(['Enter', ' '])('picks a row on %j', async (key) => {
    render(<StaffForm initial={DOOR} search={two()} />);
    await settle();
    fireEvent.keyDown(row('01310200'), { key });
    await flush();
    expect(value('postal-code')).toBe('01310-200');
  });

  it('picks nothing on another key', async () => {
    render(<StaffForm initial={DOOR} search={two()} />);
    await settle();
    fireEvent.keyDown(row('01310200'), { key: 'a' });
    await flush();
    expect(value('postal-code')).toBe('');
  });

  it('moves the cursor to the number from the focused row', async () => {
    render(<StaffForm initial={DOOR} search={two()} />);
    await settle();
    const focus = vi.spyOn(screen.getByTestId(`${PREFIX}-number`), 'focus');
    // eslint-disable-next-line test-flakiness/no-focus-check, test-flakiness/await-async-events -- not a check: the cursor has to sit in the row for real, as a keyboard leaves it.
    row('01310100').focus();
    fireEvent.keyDown(row('01310100'), { key: 'Enter' });
    await frame();
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('moves the cursor to the number from the street', async () => {
    render(<StaffForm initial={DOOR} search={two()} />);
    await settle();
    const focus = vi.spyOn(screen.getByTestId(`${PREFIX}-number`), 'focus');
    // eslint-disable-next-line test-flakiness/no-focus-check, test-flakiness/await-async-events -- not a check: the cursor sits in the street, where the address was typed.
    screen.getByTestId(`${PREFIX}-street`).focus();
    fireEvent.click(row('01310100'));
    await frame();
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('leaves the cursor in a field the person moved to after the pick', async () => {
    render(<StaffForm initial={DOOR} search={two()} />);
    await settle();
    const focus = vi.spyOn(screen.getByTestId(`${PREFIX}-number`), 'focus');
    fireEvent.click(row('01310100'));
    // eslint-disable-next-line test-flakiness/no-focus-check, test-flakiness/await-async-events -- not a check: the person moved on before the frame ran.
    screen.getByTestId(`${PREFIX}-complement`).focus();
    await frame();
    expect(focus).not.toHaveBeenCalled();
  });

  it('calls the host onFocusNumber in place of moving the cursor itself', async () => {
    const onFocusNumber = vi.fn();
    render(<StaffForm initial={DOOR} search={two()} onFocusNumber={onFocusNumber} />);
    await settle();
    const focus = vi.spyOn(screen.getByTestId(`${PREFIX}-number`), 'focus');
    fireEvent.click(row('01310100'));
    await frame();
    expect(onFocusNumber).toHaveBeenCalledTimes(1);
    expect(focus).not.toHaveBeenCalled();
  });
});
