// @vitest-environment jsdom
import { act, render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { StorageProvider, useStorage, type UiStorage } from './index';
import { memoryStorage } from './Storage.base';

/** `subscribe`: a screen follows a key, whoever in this tab or in another one writes it (FUT-7258). */

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

const store = (binding?: UiStorage) =>
  renderHook(() => useStorage(), {
    wrapper: ({ children }: { children: React.ReactNode }) => (binding ? <StorageProvider binding={binding}>{children}</StorageProvider> : <>{children}</>),
  }).result.current;

/** What a browser tells this tab of a write made in another one. */
const fromAnotherTab = (key: string | null, newValue: string | null, storageArea: Storage = window.localStorage) =>
  window.dispatchEvent(new StorageEvent('storage', { key, newValue, storageArea }));

describe('useStorage().subscribe on the web', () => {
  it('calls back with each value written in this tab, by any screen, and with null once it is forgotten', () => {
    const heard = vi.fn();
    store().subscribe('mode', heard);
    store().setItem('mode', 'manual');
    store().setItem('other', 'x');
    store().removeItem('mode');
    expect(heard.mock.calls).toEqual([['manual'], [null]]);
  });

  it('calls back with a write from another tab, and with null when that tab clears the store', () => {
    const heard = vi.fn();
    store().subscribe('mode', heard);
    fromAnotherTab('mode', 'manual');
    fromAnotherTab('other', 'x');
    fromAnotherTab('mode', 'session', window.sessionStorage);
    fromAnotherTab(null, null);
    expect(heard.mock.calls).toEqual([['manual'], [null]]);
  });

  it('returns what ends it, for that listener only', () => {
    const gone = vi.fn();
    const stays = vi.fn();
    const end = store().subscribe('mode', gone);
    store().subscribe('mode', stays);
    end();
    store().setItem('mode', 'a');
    fromAnotherTab('mode', 'b');
    expect(gone).not.toHaveBeenCalled();
    expect(stays.mock.calls).toEqual([['a'], ['b']]);
  });

  it('still tells the value asked for when the store refuses it', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
    const heard = vi.fn();
    store().subscribe('mode', heard);
    store().setItem('mode', 'manual');
    expect(heard.mock.calls).toEqual([['manual']]);
    expect(store().getItem('mode')).toBeNull();
  });

  it('follows a bound store that has no subscribe of its own, and not the browser store beside it', () => {
    const heard = vi.fn();
    const bound = store(memoryStorage());
    bound.subscribe('mode', heard);
    bound.setItem('mode', 'manual');
    fromAnotherTab('mode', 'browser');
    expect(heard.mock.calls).toEqual([['manual']]);
  });

  it("leaves it to a bound store's own subscribe, so a write is told once", () => {
    const own = memoryStorage();
    const hosts = new Set<(value: string | null) => void>();
    const binding: UiStorage = {
      ...own,
      setItem: (key, value) => {
        own.setItem(key, value);
        hosts.forEach((tell) => tell(value));
      },
      subscribe: (_key, onChange) => {
        hosts.add(onChange);
        return () => hosts.delete(onChange);
      },
    };
    const heard = vi.fn();
    const bound = store(binding);
    const end = bound.subscribe('mode', heard);
    bound.setItem('mode', 'manual');
    end();
    bound.setItem('mode', 'auto');
    expect(heard.mock.calls).toEqual([['manual']]);
  });

  it('never throws when the bound store refuses to be followed', () => {
    const bound = store({ ...memoryStorage(), subscribe: () => { throw new Error('the store is locked'); } });
    expect(() => bound.subscribe('mode', vi.fn())()).not.toThrow();
  });

  it('feeds useSyncExternalStore', () => {
    function Mode() {
      const storage = useStorage();
      const follow = React.useCallback((onChange: () => void) => storage.subscribe('mode', onChange), [storage]);
      return <p>{React.useSyncExternalStore(follow, () => storage.getItem('mode') ?? 'auto', () => 'auto')}</p>;
    }
    render(<Mode />);
    const beside = store();
    act(() => beside.setItem('mode', 'manual'));
    expect(screen.getByText('manual')).toBeTruthy();
  });
});
