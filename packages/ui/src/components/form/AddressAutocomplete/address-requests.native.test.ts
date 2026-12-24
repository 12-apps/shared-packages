/** What the port's position is given: how long it may take, and what counts as that time. */
import { AppState } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { positionInTime } from './address-requests.native';
import type { AddressServices } from './AddressAutocomplete.types.native';

const HERE = { lat: -23.56, lng: -46.65 };
const services = {
  getPredictions: vi.fn<AddressServices['getPredictions']>(),
  getDetails: vi.fn<AddressServices['getDetails']>(),
  reverseGeocode: vi.fn<AddressServices['reverseGeocode']>(),
  getCurrentPosition: vi.fn<AddressServices['getCurrentPosition']>(),
};

const listeners = new Set<(state: 'active' | 'background' | 'inactive') => void>();
const appGoes = (state: 'active' | 'background' | 'inactive'): void => listeners.forEach((listener) => listener(state));

/** The answer as it stands: `undefined` while there is none. */
function ask(): { answer: () => string | undefined } {
  const said: string[] = [];
  positionInTime(services).then(
    ({ lat }) => said.push(`at ${lat}`),
    (reason: Error) => said.push(`failed: ${reason.message}`),
  );
  return { answer: () => said.at(-1) };
}

beforeEach(() => {
  vi.useFakeTimers();
  listeners.clear();
  services.getCurrentPosition.mockReset();
  vi.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    listeners.add(listener as never);
    return { remove: () => void listeners.delete(listener as never) } as never;
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const pending = (): void => void services.getCurrentPosition.mockReturnValue(new Promise(() => undefined));

describe('positionInTime', () => {
  it("asks for a precise position, one up to ten minutes old, and hands it back", async () => {
    services.getCurrentPosition.mockResolvedValue(HERE);
    const { answer } = ask();
    await vi.advanceTimersByTimeAsync(0);
    expect(services.getCurrentPosition).toHaveBeenCalledExactlyOnceWith({ enableHighAccuracy: true, timeout: 10_000, maximumAge: 600_000 });
    expect(answer()).toBe('at -23.56');
  });

  it('gives up by itself on a provider that never answers', async () => {
    pending();
    const { answer } = ask();
    await vi.advanceTimersByTimeAsync(9999);
    expect(answer()).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(answer()).toBe('failed: The position took too long.');
  });

  it.each(['background', 'inactive'] as const)('does not count the time the app is %s, as under the question for the permission', async (state) => {
    pending();
    const { answer } = ask();
    await vi.advanceTimersByTimeAsync(9000);
    appGoes(state);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(answer()).toBeUndefined();
    appGoes('active');
    await vi.advanceTimersByTimeAsync(9999);
    expect(answer()).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(answer()).toBe('failed: The position took too long.');
  });

  it('fails for a refusal and for a call that throws at once', async () => {
    services.getCurrentPosition.mockRejectedValueOnce(new Error('denied'));
    const refused = ask();
    services.getCurrentPosition.mockImplementationOnce(() => {
      throw new Error('no module');
    });
    const threw = ask();
    await vi.advanceTimersByTimeAsync(0);
    expect(refused.answer()).toBe('failed: denied');
    expect(threw.answer()).toBe('failed: no module');
  });

  it.each([
    ['an answer', () => services.getCurrentPosition.mockResolvedValue(HERE), 0],
    ['a refusal', () => services.getCurrentPosition.mockRejectedValue(new Error('denied')), 0],
    ['the end of its time', pending, 10_000],
  ])('leaves no timer and no listener behind after %s', async (_name, arrange, ms) => {
    arrange();
    ask();
    expect(listeners.size).toBe(1);
    await vi.advanceTimersByTimeAsync(ms);
    expect(listeners.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
