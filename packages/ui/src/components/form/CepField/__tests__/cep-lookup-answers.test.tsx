/**
 * THE LOOKUP HOOK BOTH RENDERERS RUN, WHERE THEY DIFFER.
 *
 * Both fields stay editable while they look up, so a person can leave a CEP
 * mid-lookup and come back to it: the native one asks again, the web one does
 * not (FUT-7966).
 */
import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_CEP_FIELD_COPY } from '../../../../pt-BR';
import { CepField } from '../CepField';
import type { CepAddress } from '../CepField.base';
import { useCepLookup } from '../CepField.lookup';

const A = '01310100';
const B = '20040020';
const found: CepAddress = { cep: A, street: 'Avenida Paulista', neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP' };

function start(asksAgainOnReturn?: boolean) {
  const answers: Array<(address: CepAddress | null) => void> = [];
  const onLookup = vi.fn(() => new Promise<CepAddress | null>((answer) => void answers.push(answer)));
  const onResolved = vi.fn();
  const hook = renderHook(
    ({ digits, debounceMs = 500 }: { digits: string; debounceMs?: number }) =>
      useCepLookup({ digits, complete: true, disabled: false, debounceMs, onLookup, onResolved, asksAgainOnReturn }),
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

  it('asks again for a CEP left mid-lookup and typed back, when the option is on', async () => {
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

describe('CepField on the web', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  // Pins what the web field does today, its spinner that stays included: the option is native only.
  it('does not ask again for a CEP left mid-lookup and typed back inside the wait', async () => {
    const onLookup = vi.fn(() => new Promise<CepAddress | null>(() => undefined));
    const field = (value: string) => (
      <CepField copy={PT_BR_CEP_FIELD_COPY} value={value} onChange={() => undefined} onLookup={onLookup} />
    );
    const { rerender } = render(field(A));
    await wait();
    expect(screen.getByRole('textbox')).toBeEnabled();
    rerender(field(B));
    rerender(field(A));
    await wait();
    expect(onLookup).toHaveBeenCalledTimes(1);
  });
});
