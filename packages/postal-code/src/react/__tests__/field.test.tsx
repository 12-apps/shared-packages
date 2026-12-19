// @vitest-environment jsdom
/**
 * The field itself: the mask, the status line in each state, a stale answer
 * that never lands, a failure that fills nothing and clears on retyping, and
 * the input's attributes.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { LookupResult } from '../../core/types';
import { EMPTY, Form, PREFIX, WORDS, fromAnswers, type, value } from './harness';

const STATUS = `${PREFIX}-postal-code-status`;
const line = (status: string) => `${PREFIX}-postal-code-${status}`;

/** A lookup whose answers the test hands out, one per call. */
function heldLookup() {
  const pending: Array<(answer: LookupResult) => void> = [];
  const lookup = vi.fn(
    () =>
      new Promise<LookupResult>((resolve) => {
        pending.push(resolve);
      }),
  );
  return { lookup, answer: (index: number, result: LookupResult) => act(() => pending[index]?.(result)) };
}

describe('the input', () => {
  it('masks what is typed and asks with the bare code', async () => {
    const lookup = vi.fn(fromAnswers);
    render(<Form initial={EMPTY} lookup={lookup} />);

    type('postal-code', '31652360');

    await waitFor(() => expect(value('postal-code')).toBe('31652-360'));
    await waitFor(() => expect(lookup).toHaveBeenCalledWith('31652360'));
  });

  it('opens the numeric keypad, completes as a postal code, and draws the label inside the box', () => {
    render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} />);
    const input = screen.getByTestId(`${PREFIX}-postal-code`);

    expect(input.getAttribute('inputmode')).toBe('numeric');
    expect(input.getAttribute('autocomplete')).toBe('postal-code');
    expect(input.getAttribute('aria-describedby')).toBe(STATUS);
    expect(input.getAttribute('placeholder')).toBe(WORDS.placeholder);
    expect(screen.getByLabelText(WORDS.label)).toBe(input);
    expect(input.hasAttribute('data-lpignore')).toBe(false);
  });

  it("takes the host's autocomplete, and tells password managers to leave it alone when asked", () => {
    render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} autoComplete="off" passwordManagers="ignore" />);
    const input = screen.getByTestId(`${PREFIX}-postal-code`);

    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('data-lpignore')).toBe('true');
    expect(input.getAttribute('data-1p-ignore')).toBe('true');
    expect(input.getAttribute('data-bwignore')).toBe('true');
  });

  it('is named postalCode, with the id <prefix>-postal-code, when the host names nothing', () => {
    render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} />);
    const input = screen.getByTestId(`${PREFIX}-postal-code`);

    expect(input.getAttribute('name')).toBe('postalCode');
    expect(input.id).toBe(`${PREFIX}-postal-code`);
  });

  it("takes the host's name, and its id follows it while the test id and the label stay", () => {
    render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} name="third-party-a" autoComplete="off" passwordManagers="ignore" />);
    const input = screen.getByTestId(`${PREFIX}-postal-code`);

    expect(input.getAttribute('name')).toBe('third-party-a');
    expect(input.id).toBe(`${PREFIX}-third-party-a`);
    expect(screen.getByLabelText(WORDS.label)).toBe(input);
    expect(input.getAttribute('autocomplete')).toBe('off');
  });

  it('asks nothing while disabled', async () => {
    const lookup = vi.fn(fromAnswers);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      render(<Form initial={{ ...EMPTY, postalCode: '31652-360' }} lookup={lookup} disabled />);
      await act(() => vi.runOnlyPendingTimersAsync());
    } finally {
      vi.useRealTimers();
    }

    expect(lookup).not.toHaveBeenCalled();
    expect((screen.getByTestId(`${PREFIX}-postal-code`) as HTMLInputElement).disabled).toBe(true);
  });
});

describe('the status line', () => {
  it('is silent while idle, then says loading, then found', async () => {
    const { lookup, answer } = heldLookup();
    render(<Form initial={EMPTY} lookup={lookup} />);

    expect(screen.getByTestId(STATUS).textContent).toBe('');
    expect(screen.getByTestId(STATUS).getAttribute('role')).toBe('status');

    type('postal-code', '31652-360');
    await waitFor(() => expect(screen.getByTestId(line('loading')).textContent).toBe(WORDS.loading));
    expect(screen.getByTestId(`${PREFIX}-postal-code`).getAttribute('aria-busy')).toBe('true');

    await answer(0, { status: 'found', address: { postalCode: '31652360', street: 'Rua José Cesarino', neighborhood: 'Mantiqueira', city: 'Belo Horizonte', state: 'MG' } });

    expect(screen.getByTestId(line('found')).textContent).toBe(WORDS.found);
    expect(value('street')).toBe('Rua José Cesarino');
  });

  it('holds its room while idle and hands it to the line, so the fields below never drop', async () => {
    const { lookup } = heldLookup();
    render(<Form initial={EMPTY} lookup={lookup} />);
    const room = (): HTMLElement | null => screen.queryByTestId(`${STATUS}-room`);

    expect(room()?.getAttribute('aria-hidden')).toBe('true');
    expect(room()?.textContent).toBe('\u00A0');

    type('postal-code', '31652-360');
    await waitFor(() => expect(screen.getByTestId(line('loading')).textContent).toBe(WORDS.loading));
    expect(room()).toBeNull();
  });

  it('says notFound for a code no provider knows, and takes the previous answer back', async () => {
    render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} />);

    type('postal-code', '31652-360');
    await waitFor(() => expect(value('street')).toBe('Rua José Cesarino'));
    type('postal-code', '99999-999');

    await waitFor(() => expect(screen.getByTestId(line('notFound')).textContent).toBe(WORDS.notFound));
    expect(value('street')).toBe('');
    expect(value('city')).toBe('');
  });

  it('says failed when no provider could be asked, fills nothing and takes the previous answer back', async () => {
    const lookup = vi.fn(async (code: string): Promise<LookupResult> =>
      code === '31652360' ? fromAnswers(code) : { status: 'failed', reason: 'timeout' },
    );
    render(<Form initial={EMPTY} lookup={lookup} />);

    type('postal-code', '31652-360');
    await waitFor(() => expect(value('street')).toBe('Rua José Cesarino'));
    type('street', 'Rua que eu digitei');
    type('postal-code', '01310-100');

    await waitFor(() => expect(screen.getByTestId(line('failed')).textContent).toBe(WORDS.failed));
    expect(value('street')).toBe('Rua que eu digitei');
    expect(value('neighborhood')).toBe('');
  });

  it('reads a lookup that throws, rejects or answers nonsense as failed', async () => {
    for (const lookup of [
      vi.fn(() => {
        throw new Error('boom');
      }),
      vi.fn(() => Promise.reject(new Error('down'))),
      vi.fn(() => Promise.resolve({ status: 'found' } as unknown as LookupResult)),
    ]) {
      const { unmount } = render(<Form initial={EMPTY} lookup={lookup} />);
      type('postal-code', '31652-360');
      await waitFor(() => expect(screen.getByTestId(line('failed'))).toBeTruthy());
      expect(value('street')).toBe('');
      unmount();
    }
  });

  it('keeps a failure for its code, and clears it when the code is retyped, which asks again', async () => {
    let up = false;
    const lookup = vi.fn(async (code: string): Promise<LookupResult> =>
      up ? fromAnswers(code) : { status: 'failed', reason: 'network' },
    );
    render(<Form initial={EMPTY} lookup={lookup} />);

    type('postal-code', '31652-360');
    await waitFor(() => expect(screen.getByTestId(line('failed'))).toBeTruthy());
    expect(lookup).toHaveBeenCalledTimes(1);

    up = true;
    type('postal-code', '31652-36');
    await waitFor(() => expect(screen.getByTestId(STATUS).textContent).toBe(''));
    type('postal-code', '31652-360');

    await waitFor(() => expect(value('street')).toBe('Rua José Cesarino'));
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it("stays silent while the host shows its own error", async () => {
    const lookup = vi.fn(fromAnswers);
    render(<Form initial={EMPTY} lookup={lookup} error="Required" />);

    type('postal-code', '99999-999');

    await waitFor(() => expect(lookup).toHaveBeenCalledWith('99999999'));
    await act(() => lookup.mock.results[0]!.value);
    expect(screen.getByTestId(`${PREFIX}-postal-code-message`).textContent).toBe('Required');
    expect(screen.queryAllByTestId(`${STATUS}-room`)).toHaveLength(0);
    expect(screen.getByTestId(STATUS).textContent).toBe('');
  });
});

describe('a stale answer', () => {
  it('never lands over the code typed after it', async () => {
    const { lookup, answer } = heldLookup();
    render(<Form initial={EMPTY} lookup={lookup} />);

    type('postal-code', '31615-250');
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));
    type('postal-code', '31652-360');
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(2));

    await answer(1, { status: 'found', address: { postalCode: '31652360', street: 'Rua José Cesarino', neighborhood: 'Mantiqueira', city: 'Belo Horizonte', state: 'MG' } });
    await answer(0, { status: 'found', address: { postalCode: '31615250', street: 'Rua Padre Pedro Pinto', neighborhood: 'Venda Nova', city: 'Belo Horizonte', state: 'MG' } });

    expect(value('street')).toBe('Rua José Cesarino');
    expect(screen.getByTestId(line('found'))).toBeTruthy();
  });

  it('does not strand the field on loading when the code goes to another and back while its answer is on the way', async () => {
    const { lookup, answer } = heldLookup();
    render(<Form initial={EMPTY} lookup={lookup} debounceMs={50} />);
    const jose = { postalCode: '31652360', street: 'Rua José Cesarino', neighborhood: 'Mantiqueira', city: 'Belo Horizonte', state: 'MG' };

    type('postal-code', '31652-360');
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));
    // Another complete code, then back, both inside one debounce: the second
    // code drops the first answer, so the first code is asked again.
    type('postal-code', '31652-361');
    type('postal-code', '31652-360');
    await answer(0, { status: 'found', address: jose });
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(2));
    expect(lookup).toHaveBeenLastCalledWith('31652360');
    await answer(1, { status: 'found', address: jose });

    await waitFor(() => expect(value('street')).toBe('Rua José Cesarino'));
    expect(screen.getByTestId(line('found'))).toBeTruthy();
    expect(screen.getByTestId(`${PREFIX}-postal-code`).getAttribute('aria-busy')).toBe('false');
  });

  it('is replaced: an answer for a new code replaces the previous answer it wrote', async () => {
    render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} />);

    type('postal-code', '31615-250');
    await waitFor(() => expect(value('neighborhood')).toBe('Venda Nova'));
    type('postal-code', '31652-360');

    await waitFor(() => expect(value('neighborhood')).toBe('Mantiqueira'));
  });

  it('is not asked again when the form re-renders with the same code', async () => {
    const lookup = vi.fn(fromAnswers);
    render(<Form initial={EMPTY} lookup={lookup} />);

    type('postal-code', '31652-360');
    await waitFor(() => expect(value('street')).toBe('Rua José Cesarino'));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      type('number', '12');
      await act(() => vi.runOnlyPendingTimersAsync());
    } finally {
      vi.useRealTimers();
    }

    expect(lookup).toHaveBeenCalledTimes(1);
  });
});

describe('the debounce', () => {
  it('asks once, for the last code, after the person stops typing', async () => {
    const lookup = vi.fn(fromAnswers);
    render(<Form initial={EMPTY} lookup={lookup} debounceMs={50} />);

    type('postal-code', '31615-250');
    type('postal-code', '31652-360');

    await waitFor(() => expect(value('street')).toBe('Rua José Cesarino'));
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledWith('31652360');
  });
});
