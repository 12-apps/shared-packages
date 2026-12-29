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

  it('tells a listener that comes after one of another key', () => {
    const bound = store(memoryStorage());
    const heard = vi.fn();
    bound.subscribe('other', vi.fn());
    bound.subscribe('mode', heard);
    bound.setItem('mode', 'manual');
    expect(heard.mock.calls).toEqual([['manual']]);
  });

  it('goes on past a listener that throws, and throws its error outside the write', () => {
    vi.useFakeTimers();
    try {
      const heard = vi.fn();
      const bound = store(memoryStorage());
      bound.subscribe('mode', () => {
        throw new Error('the listener broke');
      });
      bound.subscribe('mode', heard);
      expect(() => bound.setItem('mode', 'manual')).not.toThrow();
      expect(heard.mock.calls).toEqual([['manual']]);
      expect(() => vi.runAllTimers()).toThrow('the listener broke');
    } finally {
      vi.useRealTimers();
    }
  });

  it('calls once a listener that starts itself again, and not one ended meanwhile', () => {
    const bound = store(memoryStorage());
    const ended = vi.fn();
    const again = vi.fn();
    const ends: (() => void)[] = [];
    const follow = () => {
      ends.push(
        bound.subscribe('mode', (value) => {
          again(value);
          // A loop would never end this test.
          if (again.mock.calls.length > 5) return;
          ends.splice(0).forEach((end) => end());
          follow();
        }),
      );
    };
    follow();
    ends.push(bound.subscribe('mode', ended));
    bound.setItem('mode', 'a');
    expect(again.mock.calls).toEqual([['a']]);
    bound.setItem('mode', 'b');
    expect(again.mock.calls).toEqual([['a'], ['b']]);
    expect(ended).not.toHaveBeenCalled();
  });

  it('leaves every listener on the value kept when one of them writes the key again', () => {
    const bound = store(memoryStorage());
    const before = vi.fn();
    const after = vi.fn();
    bound.subscribe('mode', before);
    bound.subscribe('mode', (value) => {
      if (value === '1') bound.setItem('mode', '2');
    });
    bound.subscribe('mode', after);
    bound.setItem('mode', '1');
    expect(bound.getItem('mode')).toBe('2');
    expect(before.mock.calls).toEqual([['1'], ['2']]);
    expect(after.mock.calls).toEqual([['2']]);
  });
});
