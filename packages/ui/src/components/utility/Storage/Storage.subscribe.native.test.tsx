import { renderHook } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { StorageProvider, useStorage, type UiStorage } from './index.native';
import { memoryStorage } from './Storage.base';

/** `subscribe` on React Native: the process is the only writer, so no browser event is listened to (FUT-7258). */

const store = (binding?: UiStorage) =>
  renderHook(() => useStorage(), {
    wrapper: ({ children }: { children: React.ReactNode }) => (binding ? <StorageProvider binding={binding}>{children}</StorageProvider> : <>{children}</>),
  }).result.current;

describe('useStorage().subscribe (native)', () => {
  it('tells each write of its key until it is ended, and never listens to a browser', () => {
    const listens = vi.spyOn(window, 'addEventListener');
    const heard = vi.fn();
    const end = store().subscribe('mode', heard);
    store().setItem('mode', 'manual');
    store().setItem('other', 'x');
    store().removeItem('mode');
    end();
    store().setItem('mode', 'auto');
    expect(heard.mock.calls).toEqual([['manual'], [null]]);
    expect(listens).not.toHaveBeenCalledWith('storage', expect.anything());
  });

  it('follows a bound store that has no subscribe of its own', () => {
    const heard = vi.fn();
    const bound = store(memoryStorage());
    bound.subscribe('mode', heard);
    bound.setItem('mode', 'manual');
    expect(heard.mock.calls).toEqual([['manual']]);
  });
});
