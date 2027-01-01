// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAttentionPreferences } from '../react/preferences';

import { AS_READ, FROM_MAIN, hostStore, lateStore, twoTabs } from './preferences-fixture';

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

  it('keeps the newest write when a store that began empty is written by somebody else', () => {
    const { storage, kept, land } = hostStore();
    const store = createAttentionPreferences({ storageKey: KEY, storage });
    store.subscribe(vi.fn());
    store.write({ sound: 'late' });
    land(KEY, FROM_MAIN);
    expect(store.read()).toEqual(AS_READ);
    expect(kept.get(KEY)).toBe(FROM_MAIN);
  });

  it('keeps the newest write in a store that began empty and tells of nothing', () => {
    const { storage, kept } = hostStore();
    const store = createAttentionPreferences({ storageKey: KEY, storage: { ...storage, subscribe: undefined } });
    store.write({ sound: 'late' });
    kept.set(KEY, FROM_MAIN);
    expect(store.read()).toEqual(AS_READ);
    store.write({ push: 'all' });
    expect(JSON.parse(kept.get(KEY) ?? '')).toEqual({ ...AS_READ, push: 'all' });
  });

  it('keeps the newest choice of two tabs on a store that began empty', () => {
    const { kept, tabs } = twoTabs();
    const one = createAttentionPreferences({ storageKey: KEY, storage: tabs[0] });
    const two = createAttentionPreferences({ storageKey: KEY, storage: tabs[1] });
    one.subscribe(vi.fn());
    two.subscribe(vi.fn());
    one.write({ sound: 'all' });
    two.write({ sound: 'off' });
    expect(JSON.parse(kept.get(KEY) ?? '')).toEqual(NEVER_CHOSE);
    expect(one.read()).toEqual(NEVER_CHOSE);
    expect(two.read()).toEqual(NEVER_CHOSE);
  });

  it('keeps the newest choice of two settings stores on one key', () => {
    const { storage } = hostStore();
    const one = createAttentionPreferences({ storageKey: KEY, storage });
    const two = createAttentionPreferences({ storageKey: KEY, storage });
    one.subscribe(vi.fn());
    one.write({ sound: 'late' });
    two.write({ sound: 'all', push: 'all' });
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

  it.each([
    ['throws', () => { throw new Error('disk full'); }],
    ['says nothing', () => undefined],
  ])('keeps the choice while the app is open when a store refuses it and %s', (_how, setItem) => {
    const { storage } = hostStore({ [KEY]: FROM_MAIN });
    const refused = createAttentionPreferences({ storageKey: KEY, storage: { ...storage, setItem } });
    refused.write({ sound: 'late' });
    refused.write({ push: 'late' });
    expect(refused.read()).toEqual({ ...AS_READ, sound: 'late', push: 'late' });
  });

  it('lets a newer write by somebody else win over a refused choice', () => {
    const { storage, land } = hostStore({ [KEY]: FROM_MAIN });
    const store = createAttentionPreferences({ storageKey: KEY, storage: { ...storage, setItem: () => undefined } });
    store.subscribe(vi.fn());
    store.write({ sound: 'late' });
    land(KEY, JSON.stringify({ ...AS_READ, push: 'late' }));
    land(KEY, FROM_MAIN);
    expect(store.read()).toEqual(AS_READ);
  });

  it('keeps a refused choice through a read that fails', () => {
    const { storage } = hostStore({ [KEY]: FROM_MAIN });
    const getItem = vi.fn(storage.getItem);
    const store = createAttentionPreferences({ storageKey: KEY, storage: { ...storage, getItem, setItem: () => undefined } });
    store.write({ sound: 'late' });
    getItem.mockImplementationOnce(() => { throw new Error('busy'); });
    expect(store.read()).toEqual({ ...AS_READ, sound: 'late' });
    expect(store.read()).toEqual({ ...AS_READ, sound: 'late' });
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

describe('the settings in a store that says it is still loading', () => {
  const late = (options?: { deaf: boolean }) => {
    const store = lateStore(options);
    const { storage, storageLoading } = store;
    return { ...store, settings: createAttentionPreferences({ storageKey: KEY, storage, storageLoading }) };
  };

  it('shows the defaults until the store answers, then what it held', () => {
    const { storage, storageLoading, answer } = lateStore();
    const settings = createAttentionPreferences({ storageKey: KEY, storage, storageLoading, defaults: { push: 'all' } });
    const heard = vi.fn();
    settings.subscribe(heard);
    expect(settings.read()).toEqual({ ...NEVER_CHOSE, push: 'all' });
    answer(KEY, FROM_MAIN);
    expect(heard).toHaveBeenCalled();
    expect(settings.read()).toEqual(AS_READ);
  });

  it.each([
    ['takes writes', false],
    ['drops writes', true],
  ])('lays every earlier choice over a full answer, when it %s meanwhile', (_how, deaf) => {
    const { settings, kept, answer } = late({ deaf });
    settings.subscribe(vi.fn());
    settings.write({ sound: 'late' });
    settings.write({ vibration: 'all' });
    expect(settings.read()).toEqual({ ...NEVER_CHOSE, sound: 'late', vibration: 'all' });
    answer(KEY, FROM_MAIN);

    const both = { ...AS_READ, sound: 'late', vibration: 'all' };
    expect(settings.read()).toEqual(both);
    expect(JSON.parse(kept.get(KEY) ?? '')).toEqual(both);
  });

  it.each([
    ['takes writes', false],
    ['drops writes', true],
  ])('keeps the earlier choices over an empty answer, when it %s meanwhile', (_how, deaf) => {
    const { settings, kept, answer } = late({ deaf });
    settings.subscribe(vi.fn());
    settings.write({ sound: 'late' });
    settings.write({ vibration: 'all' });
    answer(KEY, null);

    const chosen = { ...NEVER_CHOSE, sound: 'late', vibration: 'all' };
    expect(settings.read()).toEqual(chosen);
    expect(JSON.parse(kept.get(KEY) ?? '')).toEqual(chosen);
  });

  it.each([
    ['full', FROM_MAIN],
    ['empty', null],
  ])("keeps somebody else's write after a late %s answer", (_what, held) => {
    const { settings, kept, answer, land } = late();
    settings.subscribe(vi.fn());
    settings.write({ sound: 'late' });
    answer(KEY, held);
    land(KEY, FROM_MAIN);
    expect(settings.read()).toEqual(AS_READ);
    expect(kept.get(KEY)).toBe(FROM_MAIN);
  });

  it("keeps somebody else's write after an empty answer it was not told of, once it was read", () => {
    const { storage, kept, land } = hostStore();
    let loading = true;
    const settings = createAttentionPreferences({ storageKey: KEY, storage, storageLoading: () => loading });
    settings.subscribe(vi.fn());
    settings.write({ sound: 'late' });
    loading = false;
    expect(settings.read()).toEqual({ ...NEVER_CHOSE, sound: 'late' });
    land(KEY, FROM_MAIN);
    expect(settings.read()).toEqual(AS_READ);
    expect(kept.get(KEY)).toBe(FROM_MAIN);
  });

  it('keeps an earlier choice when the answer landed with nobody listening', () => {
    const { settings, kept, answer } = late();
    settings.write({ sound: 'late' });
    answer(KEY, FROM_MAIN);
    expect(settings.read()).toEqual({ ...AS_READ, sound: 'late' });
    settings.write({ push: 'all' });
    expect(JSON.parse(kept.get(KEY) ?? '')).toEqual({ ...AS_READ, sound: 'late', push: 'all' });
    kept.set(KEY, FROM_MAIN);
    expect(settings.read()).toEqual(AS_READ);
  });

  it('stores an earlier choice as soon as somebody listens', () => {
    const { settings, kept, answer } = late();
    settings.write({ sound: 'late' });
    answer(KEY, FROM_MAIN);
    settings.subscribe(vi.fn());
    expect(JSON.parse(kept.get(KEY) ?? '')).toEqual({ ...AS_READ, sound: 'late' });
  });

  it('keeps an earlier choice when the answer is broken', () => {
    const { settings, answer } = late();
    settings.subscribe(vi.fn());
    settings.write({ sound: 'late' });
    answer(KEY, '{broken');
    expect(settings.read()).toEqual({ ...NEVER_CHOSE, sound: 'late' });
  });

  it("follows the store again after an answer that holds just what was chosen, and was not heard", () => {
    const { settings, kept, answer, land } = late({ deaf: true });
    settings.write({ sound: 'all' });
    answer(KEY, JSON.stringify({ ...NEVER_CHOSE, sound: 'all' }));
    expect(settings.read()).toEqual({ ...NEVER_CHOSE, sound: 'all' });
    settings.subscribe(vi.fn());
    land(KEY, JSON.stringify({ ...NEVER_CHOSE, push: 'late' }));
    expect(settings.read()).toEqual({ ...NEVER_CHOSE, push: 'late' });
    settings.write({ vibration: 'all' });
    expect(JSON.parse(kept.get(KEY) ?? '')).toEqual({ ...NEVER_CHOSE, push: 'late', vibration: 'all' });
  });

  it('keeps an unheard answer with the choice over it, then gives way to a newer write', () => {
    const { settings, kept, answer, land } = late();
    settings.write({ sound: 'late' });
    answer(KEY, FROM_MAIN);
    expect(settings.read()).toEqual({ ...AS_READ, sound: 'late' });
    land(KEY, FROM_MAIN.replace('"push":"off"', '"push":"late"'));
    expect(settings.read()).toEqual({ ...AS_READ, push: 'late' });
    settings.subscribe(vi.fn());
    expect(JSON.parse(kept.get(KEY) ?? '')).toEqual({ ...AS_READ, push: 'late' });
  });

  it('stores an earlier choice once somebody listens, when it was read first', () => {
    const { settings, kept, answer } = late();
    settings.write({ sound: 'late' });
    answer(KEY, FROM_MAIN);
    settings.read();
    settings.subscribe(vi.fn());
    expect(JSON.parse(kept.get(KEY) ?? '')).toEqual({ ...AS_READ, sound: 'late' });
  });

  it('does not take a read that fails for an empty answer', () => {
    const { storage, storageLoading, kept, answer } = lateStore();
    const getItem = vi.fn(storage.getItem);
    const settings = createAttentionPreferences({ storageKey: KEY, storage: { ...storage, getItem }, storageLoading });
    settings.write({ sound: 'late' });
    answer(KEY, FROM_MAIN);
    getItem.mockImplementationOnce(() => { throw new Error('busy'); });
    settings.subscribe(vi.fn());
    expect(kept.get(KEY)).toBe(FROM_MAIN);
    expect(settings.read()).toEqual({ ...AS_READ, sound: 'late' });
  });

  it('keeps an earlier choice in a store that throws before it answers', () => {
    let gone = true;
    const { storage, kept } = hostStore({ [KEY]: FROM_MAIN });
    const whenThere = <T>(use: () => T): T => {
      if (gone) throw new Error('not open yet');
      return use();
    };
    const settings = createAttentionPreferences({
      storageKey: KEY,
      storage: {
        ...storage,
        getItem: (key) => whenThere(() => storage.getItem(key)),
        setItem: (key, value) => whenThere(() => storage.setItem(key, value)),
      },
      storageLoading: () => gone,
    });
    settings.write({ sound: 'late' });
    expect(settings.read()).toEqual({ ...NEVER_CHOSE, sound: 'late' });
    gone = false;
    settings.subscribe(vi.fn());
    expect(settings.read()).toEqual({ ...AS_READ, sound: 'late' });
    expect(JSON.parse(kept.get(KEY) ?? '')).toEqual({ ...AS_READ, sound: 'late' });
  });
});
