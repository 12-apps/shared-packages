import { afterEach, describe, expect, it, vi } from 'vitest';

import { createAttentionPreferences } from '../react/preferences';
import { deviceStorage } from '../react/preferences-storage.native';

import { AS_READ, FROM_MAIN, lateStore } from './preferences-fixture';

const NEVER_CHOSE = { sound: 'off', vibration: 'off', push: 'off', dock: null };

afterEach(() => vi.restoreAllMocks());

describe('the settings on a phone', () => {
  it('last while the app runs, and touch no browser storage', () => {
    const store = createAttentionPreferences({ storageKey: 'runs' });
    expect(store.read()).toEqual(NEVER_CHOSE);
    const heard = vi.fn();
    const stop = store.subscribe(heard);
    store.write({ sound: 'late' });
    stop();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(createAttentionPreferences({ storageKey: 'runs' }).read().sound).toBe('late');
    expect(deviceStorage.getItem('runs')).toContain('"sound":"late"');
    expect(window.localStorage).toHaveLength(0);
  });

  it('read what a browser wrote, and the defaults from a broken value', () => {
    deviceStorage.setItem('web', FROM_MAIN);
    deviceStorage.setItem('broken', '{broken');
    expect(createAttentionPreferences({ storageKey: 'web' }).read()).toEqual(AS_READ);
    expect(createAttentionPreferences({ storageKey: 'broken' }).read()).toEqual(NEVER_CHOSE);
  });

  it("live in the host's store when it hands one in, an early choice over its late answer", () => {
    const { storage, storageLoading, kept, answer } = lateStore();
    const store = createAttentionPreferences({ storageKey: 'host', storage, storageLoading });
    store.subscribe(vi.fn());
    store.write({ sound: 'late' });
    answer('host', FROM_MAIN);
    expect(store.read()).toEqual({ ...AS_READ, sound: 'late' });
    expect(JSON.parse(kept.get('host') ?? '')).toEqual({ ...AS_READ, sound: 'late' });
    expect(deviceStorage.getItem('host')).toBeNull();
  });
});
