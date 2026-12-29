// @vitest-environment jsdom
/**
 * The collapsible nav's memory on React Native: the web's rules over the store
 * the host binds, and the web's own store left alone.
 */
import { act, renderHook } from '@testing-library/react';
import type { JSX, ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { createUiTheme } from '@12-apps/ui/tokens';
import { StorageProvider, type UiStorage } from '@12-apps/ui/utility/Storage';

import * as web from '../sidebar-state';
import * as native from '../sidebar-state.native';

const KEY = 'club-sidebar:ana';

/** A host's store over a plain record, and the provider that binds it. */
function hostStore(kept: Record<string, string> = {}, over: Partial<UiStorage> = {}) {
  const storage: UiStorage = {
    getItem: (key) => kept[key] ?? null,
    setItem: (key, value) => {
      kept[key] = value;
    },
    removeItem: (key) => {
      delete kept[key];
    },
    ...over,
  };
  const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
    <StorageProvider binding={storage}>{children}</StorageProvider>
  );
  return { kept, wrapper };
}

afterEach(() => localStorage.clear());

describe('the native sidebar state', () => {
  it('reads and writes the store the host bound, not the page', () => {
    const { kept, wrapper } = hostStore({ [KEY]: JSON.stringify({ collapsed: ['money'], rail: true }) });
    const { result } = renderHook(() => native.useCollapsedSections(KEY), { wrapper });
    expect([...result.current[0]]).toEqual(['money']);
    act(() => result.current[1]('people'));
    expect(JSON.parse(kept[KEY] ?? '')).toEqual({ collapsed: ['money', 'people'], rail: true });
    expect(localStorage.length).toBe(0);
  });

  it('keeps the rail flag beside the sections', () => {
    const { kept, wrapper } = hostStore({ [KEY]: JSON.stringify({ collapsed: ['money'] }) });
    const { result } = renderHook(() => native.useSidebarRail(KEY), { wrapper });
    expect(result.current[0]).toBe(false);
    act(() => result.current[1]());
    expect(result.current[0]).toBe(true);
    expect(JSON.parse(kept[KEY] ?? '')).toEqual({ collapsed: ['money'], rail: true });
  });

  it('starts from nothing on a corrupt entry, and keeps nothing under a null key', () => {
    const { kept, wrapper } = hostStore({ [KEY]: '{broken' });
    const { result } = renderHook(() => native.useCollapsedSections(KEY), { wrapper });
    expect(result.current[0].size).toBe(0);
    const none = renderHook(() => native.useSidebarRail(null), { wrapper });
    act(() => none.result.current[1]());
    expect(none.result.current[0]).toBe(true);
    expect(Object.keys(kept)).toEqual([KEY]);
  });

  it('goes on with the choice when the store refuses it', () => {
    const { wrapper } = hostStore({}, {
      setItem: () => {
        throw new Error('full');
      },
    });
    const { result } = renderHook(() => native.useSidebarRail(KEY), { wrapper });
    act(() => result.current[1]());
    expect(result.current[0]).toBe(true);
  });

  it('names an entry and tints the panel as the web does', () => {
    expect(native.sidebarStorageKey).toBe(web.sidebarStorageKey);
    const theme = createUiTheme({ mode: 'light' });
    const main = theme.palette.primary.main;
    expect(native.sidebarPanelBg(theme)).toBe(
      web.sidebarPanelBg({ palette: { primary: { main } } } as Parameters<typeof web.sidebarPanelBg>[0]),
    );
  });
});

describe('the web sidebar state', () => {
  it('stays in localStorage under a host store', () => {
    const { kept, wrapper } = hostStore();
    const { result } = renderHook(() => web.useSidebarRail(KEY), { wrapper });
    act(() => result.current[1]());
    expect(JSON.parse(localStorage.getItem(KEY) ?? '')).toEqual({ rail: true });
    expect(kept).toEqual({});
  });
});
