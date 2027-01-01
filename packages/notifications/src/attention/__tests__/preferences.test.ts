// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAttentionPreferences } from '../react/preferences';

import { AS_READ, FROM_MAIN, hostStore } from './preferences-fixture';

const KEY = 'clinic:attention';
/** What a browser tells this page when another tab wrote `key`. */
const anotherTabWrote = (key: string): void => {
  window.dispatchEvent(new StorageEvent('storage', { key }));
};
const NEVER_CHOSE = { sound: 'off', vibration: 'off', push: 'off', dock: null };

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("the settings in the browser's own store", () => {
  const inBrowser = () => createAttentionPreferences({ storageKey: KEY });

  it('reads the defaults when nothing was chosen', () => {
    expect(inBrowser().read()).toEqual(NEVER_CHOSE);
  });

  it('reads what main wrote, and writes it byte for byte', () => {
    window.localStorage.setItem(KEY, FROM_MAIN);
    expect(inBrowser().read()).toEqual(AS_READ);

    window.localStorage.clear();
    const fresh = inBrowser();
    fresh.write({ sound: 'all' });
    expect(window.localStorage.getItem(KEY)).toBe('{"sound":"all","vibration":"off","push":"off","dock":null}');
    fresh.write({ dock: { side: 'left', y: 0.25 } });
    fresh.write({ tab: { side: 'right', y: 0.3 } });
    expect(window.localStorage.getItem(KEY)).toBe(FROM_MAIN);
    expect(window.localStorage).toHaveLength(1);
  });

  it.each(['{broken', 'null', '7', '{"sound":"loud","dock":{"side":"up","y":1}}'])('reads the defaults from %s', (raw) => {
    window.localStorage.setItem(KEY, raw);
    expect(inBrowser().read()).toEqual(NEVER_CHOSE);
  });

  it('keeps a refused choice for this page, over the older value still stored', () => {
    window.localStorage.setItem(KEY, FROM_MAIN);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const refused = inBrowser();
    refused.write({ sound: 'late' });
    expect(refused.read()).toEqual({ ...AS_READ, sound: 'late' });
    expect(window.localStorage.getItem(KEY)).toBe(FROM_MAIN);
  });

  it('follows the store again once it takes a choice', () => {
    const settings = inBrowser();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new Error('QuotaExceededError');
    });
    settings.write({ sound: 'late' });
    settings.write({ push: 'all' });
    expect(settings.read()).toEqual({ ...NEVER_CHOSE, sound: 'late', push: 'all' });
    window.localStorage.setItem(KEY, FROM_MAIN);
    expect(settings.read()).toEqual(AS_READ);
  });

  it('works for this page with site data blocked', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    const blocked = inBrowser();
    expect(blocked.read()).toEqual(NEVER_CHOSE);
    blocked.write({ vibration: 'all' });
    expect(blocked.read().vibration).toBe('all');
  });

  it("hears another tab's change to its own key only, until it stops listening", () => {
    const heard = vi.fn();
    const stop = inBrowser().subscribe(heard);
    anotherTabWrote('other');
    expect(heard).not.toHaveBeenCalled();
    anotherTabWrote(KEY);
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    anotherTabWrote(KEY);
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe('the settings in a store the host hands in', () => {
  it('reads and writes there, and never in the browser', () => {
    const { storage, kept } = hostStore({ [KEY]: FROM_MAIN });
    const store = createAttentionPreferences({ storageKey: KEY, storage });
    expect(store.read()).toEqual(AS_READ);
    store.write({ push: 'late' });
    expect(JSON.parse(kept.get(KEY) ?? '')).toEqual({ ...AS_READ, push: 'late' });
    expect(window.localStorage).toHaveLength(0);
  });

  it('shows the defaults until a late store answers, then what it held', () => {
    const { storage, land } = hostStore();
    const store = createAttentionPreferences({ storageKey: KEY, storage, defaults: { push: 'all' } });
    const heard = vi.fn();
    store.subscribe(heard);
    expect(store.read()).toEqual({ ...NEVER_CHOSE, push: 'all' });
    land(KEY, FROM_MAIN);
    expect(heard).toHaveBeenCalled();
    expect(store.read()).toEqual(AS_READ);
  });

  it('lays every choice made before the late answer over it, and stores the two together', () => {
    const { storage, kept, land } = hostStore();
    const store = createAttentionPreferences({ storageKey: KEY, storage });
    store.subscribe(vi.fn());
    store.write({ sound: 'late' });
    store.write({ vibration: 'all' });
    land(KEY, FROM_MAIN);

    const both = { ...AS_READ, sound: 'late', vibration: 'all' };
    expect(store.read()).toEqual(both);
    expect(JSON.parse(kept.get(KEY) ?? '')).toEqual(both);
  });

  it('keeps an early choice when the answer landed with nobody listening', () => {
    const { storage, kept, land } = hostStore();
    const store = createAttentionPreferences({ storageKey: KEY, storage });
    store.write({ sound: 'late' });
    land(KEY, FROM_MAIN);
    expect(store.read()).toEqual({ ...AS_READ, sound: 'late' });
    store.write({ push: 'all' });
    expect(JSON.parse(kept.get(KEY) ?? '')).toEqual({ ...AS_READ, sound: 'late', push: 'all' });
  });

  it('stores an early choice as soon as somebody listens', () => {
    const { storage, kept, land } = hostStore();
    const store = createAttentionPreferences({ storageKey: KEY, storage });
    store.write({ sound: 'late' });
    land(KEY, FROM_MAIN);
    store.subscribe(vi.fn());
    expect(JSON.parse(kept.get(KEY) ?? '')).toEqual({ ...AS_READ, sound: 'late' });
  });

  it('takes a later change as it is, once the late answer was settled', () => {
    const { storage, land } = hostStore();
    const store = createAttentionPreferences({ storageKey: KEY, storage });
    store.subscribe(vi.fn());
    store.write({ sound: 'late' });
    land(KEY, FROM_MAIN);
    land(KEY, FROM_MAIN);
    expect(store.read()).toEqual(AS_READ);
  });

  // The documented limit: one preferences store per key. Another writer's value
  // reads as the late answer, so this store's first choice wins over it, once.
  it("lays its first choice over a second store's write to the same key, once", () => {
    const { storage } = hostStore();
    const one = createAttentionPreferences({ storageKey: KEY, storage });
    const two = createAttentionPreferences({ storageKey: KEY, storage });
    one.subscribe(vi.fn());
    one.write({ sound: 'late' });
    two.write({ sound: 'all', push: 'all' });
    expect(one.read()).toEqual({ ...NEVER_CHOSE, sound: 'late', push: 'all' });
    expect(two.read()).toEqual(one.read());
    two.write({ sound: 'all' });
    expect(one.read()).toEqual({ ...NEVER_CHOSE, sound: 'all', push: 'all' });
    expect(two.read()).toEqual(one.read());
  });

  it('goes on following the store after a choice that changed nothing', () => {
    const { storage } = hostStore({ [KEY]: FROM_MAIN });
    const store = createAttentionPreferences({ storageKey: KEY, storage });
    store.write({ sound: 'all' });
    storage.setItem(KEY, JSON.stringify({ ...AS_READ, push: 'late' }));
    expect(store.read()).toEqual({ ...AS_READ, push: 'late' });
  });

  it('keeps an early choice when the late answer is broken', () => {
    const { storage, land } = hostStore();
    const store = createAttentionPreferences({ storageKey: KEY, storage });
    store.subscribe(vi.fn());
    store.write({ sound: 'late' });
    land(KEY, '{broken');
    expect(store.read()).toEqual({ ...NEVER_CHOSE, sound: 'late' });
  });

  it.each([
    ['throws', () => { throw new Error('disk full'); }],
    ['says nothing', () => undefined],
  ])('keeps the choice while the app is open when a store refuses it and %s', (_how, setItem) => {
    const { storage } = hostStore({ [KEY]: FROM_MAIN });
    const store = createAttentionPreferences({ storageKey: KEY, storage: { ...storage, setItem } });
    store.write({ sound: 'late' });
    store.write({ push: 'late' });
    expect(store.read()).toEqual({ ...AS_READ, sound: 'late', push: 'late' });
  });

  it('reads the defaults from a store that throws', () => {
    const { storage } = hostStore();
    const broken = { ...storage, getItem: () => { throw new Error('gone'); } };
    expect(createAttentionPreferences({ storageKey: KEY, storage: broken }).read()).toEqual(NEVER_CHOSE);
  });

  it('gives the same object while nothing changed, and stops listening when told', () => {
    const { storage, readers } = hostStore({ [KEY]: FROM_MAIN });
    const settings = createAttentionPreferences({ storageKey: KEY, storage });
    expect(settings.read()).toBe(settings.read());
    const stop = settings.subscribe(vi.fn());
    expect(readers.size).toBe(1);
    stop();
    expect(readers.size).toBe(0);
  });
});
