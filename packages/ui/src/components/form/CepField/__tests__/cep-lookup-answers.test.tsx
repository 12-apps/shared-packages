/**
 * THE LOOKUP HOOK BOTH RENDERERS RUN, WHERE THEY DIFFER.
 *
 * The web field is off while it looks up; the native one stays editable, so a
 * person can leave a CEP mid-lookup and come back to it (FUT-7966).
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CepAddress } from '../CepField.base';
import { useCepLookup } from '../CepField.lookup';

const A = '01310100';
const B = '20040020';
const found: CepAddress = { cep: A, street: 'Avenida Paulista', neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP' };

function start(staysEditable?: boolean) {
  const answers: Array<(address: CepAddress | null) => void> = [];
  const onLookup = vi.fn(() => new Promise<CepAddress | null>((answer) => void answers.push(answer)));
  const onResolved = vi.fn();
  const hook = renderHook(
    ({ digits, debounceMs = 500 }: { digits: string; debounceMs?: number }) =>
      useCepLookup({ digits, complete: true, disabled: false, debounceMs, onLookup, onResolved, staysEditable }),
    { initialProps: { digits: A } as { digits: string; debounceMs?: number } },
  );
  const answer = async (nth: number) => {
    await act(async () => answers[nth]?.(found));
  };
  return { ...hook, onLookup, onResolved, answer };
}
const wait = async () => {
  await act(async () => void (await vi.advanceTimersByTimeAsync(500)));
};

describe('useCepLookup', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('asks again for a CEP left mid-lookup and typed back, when the field stays editable', async () => {
    const { rerender, result, onLookup, onResolved, answer } = start(true);
    await wait();
    rerender({ digits: B });
    rerender({ digits: A });
    await wait();
    expect(onLookup).toHaveBeenCalledTimes(2);
    await answer(0);
    expect(onResolved).not.toHaveBeenCalled();
    await answer(1);
    expect(onResolved).toHaveBeenCalledTimes(1);
    expect(result.current).toBe('found');
  });

  it('does not ask twice for the same CEP when the wait changes', async () => {
    const { rerender, onLookup, answer } = start(true);
    await wait();
    await answer(0);
    rerender({ digits: A, debounceMs: 400 });
    await wait();
    expect(onLookup).toHaveBeenCalledTimes(1);
  });

  it('still reports an answer that comes after the unmount, which the native field drops itself', async () => {
    const { unmount, onResolved, answer } = start();
    await wait();
    unmount();
    await answer(0);
    expect(onResolved).toHaveBeenCalledTimes(1);
  });
});
