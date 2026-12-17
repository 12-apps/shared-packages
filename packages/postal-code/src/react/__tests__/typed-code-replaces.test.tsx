// @vitest-environment jsdom
/**
 * Typing the postal code replaces what the person typed into the fields it
 * fills; the lookup run on mount for a saved address, and one for an address
 * the host swaps in, never do.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { EMPTY, Form, fromAnswers, type, value } from './harness';

describe('typing the postal code', () => {
  it('replaces the street and neighborhood the person typed with the new answer', async () => {
    render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} />);

    type('postal-code', '31615-250');
    await waitFor(() => expect(value('street')).toBe('Rua Padre Pedro Pinto'));
    type('street', 'aaaaaaaaaaaaaaa');
    type('neighborhood', 'Meu bairro');

    type('postal-code', '31652-360');

    await waitFor(() => expect(value('street')).toBe('Rua José Cesarino'));
    expect(value('neighborhood')).toBe('Mantiqueira');
  });

  it('reports the change as a typed lookup, and the keystroke as typed', async () => {
    const onChange = vi.fn();
    render(<Form initial={EMPTY} lookup={vi.fn(fromAnswers)} onChange={onChange} />);

    type('postal-code', '31652360');

    await waitFor(() => expect(value('street')).toBe('Rua José Cesarino'));
    expect(onChange).toHaveBeenNthCalledWith(1, { postalCode: '31652-360' }, 'typed');
    expect(onChange).toHaveBeenLastCalledWith(
      { street: 'Rua José Cesarino', neighborhood: 'Mantiqueira', city: 'Belo Horizonte', state: 'MG' },
      'typed-lookup',
    );
  });

  it('keeps the number the person typed', async () => {
    render(<Form initial={{ ...EMPTY, number: '40' }} lookup={vi.fn(fromAnswers)} />);

    type('postal-code', '31652-360');

    await waitFor(() => expect(value('street')).toBe('Rua José Cesarino'));
    expect(value('number')).toBe('40');
  });
});

describe('opening a saved address', () => {
  it('does not overwrite its hand-corrected street with the answer', async () => {
    const lookup = vi.fn(fromAnswers);
    const saved = {
      ...EMPTY,
      postalCode: '31652-360',
      street: 'Rua José Cesarino, travessa 2',
      neighborhood: 'Mantiqueira',
      city: 'Belo Horizonte',
      state: 'MG',
      number: '12',
    };
    render(<Form initial={saved} lookup={lookup} />);

    await waitFor(() => expect(lookup).toHaveBeenCalledWith('31652360'));
    await act(async () => {
      await lookup.mock.results[0]?.value;
    });

    expect(value('street')).toBe('Rua José Cesarino, travessa 2');
  });
});

describe('an address the host swaps in after the person typed a code', () => {
  it("does not overwrite the swapped-in address's own street", async () => {
    const lookup = vi.fn(fromAnswers);
    const customer = {
      ...EMPTY,
      postalCode: '31652-360',
      street: 'Rua José Cesarino, travessa 2',
      neighborhood: 'Mantiqueira',
      city: 'Belo Horizonte',
      state: 'MG',
    };
    render(<Form initial={EMPTY} lookup={lookup} swapTo={customer} />);

    type('postal-code', '31615-250');
    await waitFor(() => expect(value('street')).toBe('Rua Padre Pedro Pinto'));

    fireEvent.click(screen.getByRole('button', { name: 'swap' }));

    await waitFor(() => expect(lookup).toHaveBeenCalledWith('31652360'));
    await act(async () => {
      await lookup.mock.results.at(-1)?.value;
    });

    expect(value('street')).toBe('Rua José Cesarino, travessa 2');
  });
});
