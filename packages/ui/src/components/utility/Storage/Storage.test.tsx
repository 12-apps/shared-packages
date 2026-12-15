// @vitest-environment jsdom
import { render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { StorageProvider, useStorage, type UiStorage } from './index';
import { memoryStorage } from './Storage.base';

/**
 * `@12-apps/ui/utility/Storage` on the web (FUT-6802): what a screen keeps
 * across reloads, read synchronously at mount. With no provider it is the
 * browser's `localStorage`; a host's binding wins; and no call ever throws.
 */

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

const throwing = (): never => {
  throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
};

describe('useStorage on the web', () => {
  it('with no provider, reads and writes the browser localStorage', () => {
    window.localStorage.setItem('kept', 'before');
    const { result } = renderHook(() => useStorage());
    expect(result.current.getItem('kept')).toBe('before');
    result.current.setItem('kept', 'after');
    expect(window.localStorage.getItem('kept')).toBe('after');
    result.current.removeItem('kept');
    expect(window.localStorage.getItem('kept')).toBeNull();
    expect(result.current.getItem('never')).toBeNull();
  });

  it('a refusing localStorage reads null and swallows writes: it never throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(throwing);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(throwing);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(throwing);
    const { result } = renderHook(() => useStorage());
    expect(result.current.getItem('kept')).toBeNull();
    expect(() => result.current.setItem('kept', 'x')).not.toThrow();
    expect(() => result.current.removeItem('kept')).not.toThrow();
  });

  it('a page with no localStorage at all reads null', () => {
    vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(throwing);
    const { result } = renderHook(() => useStorage());
    expect(result.current.getItem('kept')).toBeNull();
    expect(() => result.current.setItem('kept', 'x')).not.toThrow();
  });

  it('a host binding wins over localStorage, and is guarded too', () => {
    const bound = memoryStorage();
    bound.setItem('kept', 'host');
    window.localStorage.setItem('kept', 'browser');
    const wrapper = ({ children }: { children: React.ReactNode }) => <StorageProvider binding={bound}>{children}</StorageProvider>;
    const { result } = renderHook(() => useStorage(), { wrapper });
    expect(result.current.getItem('kept')).toBe('host');
    result.current.setItem('other', 'v');
    expect(bound.getItem('other')).toBe('v');
    expect(window.localStorage.getItem('other')).toBeNull();

    const refusing: UiStorage = { getItem: throwing, setItem: throwing, removeItem: throwing };
    const guarded = renderHook(() => useStorage(), {
      wrapper: ({ children }: { children: React.ReactNode }) => <StorageProvider binding={refusing}>{children}</StorageProvider>,
    });
    expect(guarded.result.current.getItem('kept')).toBeNull();
    expect(() => guarded.result.current.setItem('kept', 'x')).not.toThrow();
  });

  it('answers at mount, in a useState initializer, before the first paint', () => {
    window.localStorage.setItem('last', 'Cozinha');
    function Screen() {
      const storage = useStorage();
      const [last] = React.useState(() => storage.getItem('last'));
      return <>{last}</>;
    }
    render(<Screen />);
    expect(screen.getByText('Cozinha')).toBeTruthy();
  });
});
