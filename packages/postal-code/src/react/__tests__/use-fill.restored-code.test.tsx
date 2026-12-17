// @vitest-environment jsdom
/**
 * A code the form gives back is not a code the person typed: emptied and then
 * restored (a "no postal code" toggle ticked and unticked), its lookup must not
 * replace the street and neighborhood typed since, as a keystroke's own may.
 */
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { PostalCodeAddress, PostalCodeAddressPatch } from '../types';
import { useFill } from '../use-fill';
import { ANSWERS, EMPTY } from './harness';

const RUA_SETE: PostalCodeAddress = {
  ...EMPTY,
  street: 'Rua Sete',
  number: '45',
  neighborhood: 'Jardim Novo',
  city: 'São Paulo',
  state: 'SP',
};

function useHarness() {
  const [address, setAddress] = useState<PostalCodeAddress>(RUA_SETE);
  const set = (patch: PostalCodeAddressPatch): void => setAddress((current) => ({ ...current, ...patch }));
  const fill = useFill(address, set, vi.fn());
  return { address, set, fill };
}

const PAULISTA = ANSWERS['01310100']!;

describe('useFill over a code the form restored', () => {
  it('keeps the typed street and neighborhood when the code comes back', () => {
    const { result } = renderHook(() => useHarness());
    act(() => {
      result.current.fill.typed('01310-100');
      result.current.set({ postalCode: '01310-100' });
    });
    act(() => result.current.set({ postalCode: '' }));
    act(() => result.current.set({ postalCode: '01310-100' }));
    act(() => result.current.fill.apply(PAULISTA));

    expect(result.current.address.street).toBe('Rua Sete');
    expect(result.current.address.neighborhood).toBe('Jardim Novo');
  });

  it('still replaces them for a code the person types', () => {
    const { result } = renderHook(() => useHarness());
    act(() => {
      result.current.fill.typed('01310-100');
      result.current.set({ postalCode: '01310-100' });
    });
    act(() => result.current.fill.apply(PAULISTA));

    expect(result.current.address.street).toBe('Avenida Paulista');
  });
});
