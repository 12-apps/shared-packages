import { Dimensions } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EDGE_GAP_PX, keptOnScreen, RESTING_SPAN_PX, spotOfDrop } from '../react/dock-geometry';
import { createAttentionPreferences } from '../react/preferences';
import { deviceStorage } from '../react/preferences-storage.native';
import { screenSize } from '../react/screen-size.native';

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

describe("the phone's screen", () => {
  it('is measured as it is now, so a spot kept before a turn is still on it', () => {
    const size = { width: 400, height: 880, scale: 1, fontScale: 1 };
    const window = vi.spyOn(Dimensions, 'get').mockReturnValue(size);
    const box = { left: 328, top: 808, width: 64, height: 64 };
    const fit = { margin: EDGE_GAP_PX / 2, span: RESTING_SPAN_PX };
    expect(screenSize()).toEqual({ width: 400, height: 880 });
    expect(spotOfDrop(box, fit, screenSize())).toEqual({ side: 'right', y: 1 });

    window.mockReturnValue({ ...size, width: 880, height: 400 });
    expect(keptOnScreen(box, fit.margin, screenSize())).toEqual({ left: 328, top: 328 });
  });
});
