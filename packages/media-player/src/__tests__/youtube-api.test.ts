// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FakePlayer, installFakeYouTube, removeFakeYouTube } from './fake-youtube';

type Loader = typeof import('../youtube-api');
type ApiWindow = { onYouTubeIframeAPIReady?: () => void; YT?: unknown };

/** A fresh copy of the loader, because its pending request is module state. */
async function freshLoader(): Promise<Loader> {
  vi.resetModules();
  return import('../youtube-api');
}

const scripts = (): HTMLScriptElement[] => Array.from(document.querySelectorAll('script[src*="iframe_api"]'));
const api = (): ApiWindow => window as unknown as ApiWindow;

beforeEach(() => {
  removeFakeYouTube();
});
afterEach(() => {
  removeFakeYouTube();
  vi.useRealTimers();
});

describe('loadYouTubeApi', () => {
  it('asks for the script once for every slot, and resolves them all when the API calls back', async () => {
    const { loadYouTubeApi } = await freshLoader();
    const first = loadYouTubeApi();
    const second = loadYouTubeApi();
    expect(scripts()).toHaveLength(1);
    expect(scripts()[0]?.getAttribute('src')).toBe('https://www.youtube.com/iframe_api');
    installFakeYouTube();
    api().onYouTubeIframeAPIReady?.();
    await expect(first).resolves.toHaveProperty('Player', FakePlayer);
    await expect(second).resolves.toHaveProperty('Player', FakePlayer);
  });

  it('adds no script when the host already has the API', async () => {
    installFakeYouTube();
    const { loadYouTubeApi } = await freshLoader();
    await expect(loadYouTubeApi()).resolves.toHaveProperty('Player', FakePlayer);
    expect(scripts()).toHaveLength(0);
  });

  it('adds no second script when the host has already asked for it', async () => {
    const hostScript = document.createElement('script');
    hostScript.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(hostScript);
    const { loadYouTubeApi } = await freshLoader();
    const loading = loadYouTubeApi();
    expect(scripts()).toHaveLength(1);
    installFakeYouTube();
    api().onYouTubeIframeAPIReady?.();
    await expect(loading).resolves.toBeDefined();
    expect(hostScript.isConnected).toBe(true);
  });

  it('runs the host callback it finds, and puts it back', async () => {
    const hostCallback = vi.fn();
    api().onYouTubeIframeAPIReady = hostCallback;
    const { loadYouTubeApi } = await freshLoader();
    const loading = loadYouTubeApi();
    expect(api().onYouTubeIframeAPIReady).not.toBe(hostCallback);
    installFakeYouTube();
    api().onYouTubeIframeAPIReady?.();
    await loading;
    expect(hostCallback).toHaveBeenCalledTimes(1);
    expect(api().onYouTubeIframeAPIReady).toBe(hostCallback);
  });

  it('still resolves when the host replaces the callback while the script loads', async () => {
    vi.useFakeTimers();
    const { loadYouTubeApi } = await freshLoader();
    const loading = loadYouTubeApi();
    const hostCallback = vi.fn();
    api().onYouTubeIframeAPIReady = hostCallback;
    installFakeYouTube();
    await vi.advanceTimersByTimeAsync(300);
    await expect(loading).resolves.toBeDefined();
    expect(api().onYouTubeIframeAPIReady).toBe(hostCallback);
  });

  it('rejects when the script fails, removes its tag, and the next attempt asks again', async () => {
    const { loadYouTubeApi } = await freshLoader();
    const failing = loadYouTubeApi();
    scripts()[0]?.dispatchEvent(new Event('error'));
    await expect(failing).rejects.toThrow(/did not load/);
    expect(scripts()).toHaveLength(0);
    expect(api().onYouTubeIframeAPIReady).toBeUndefined();

    const retry = loadYouTubeApi();
    expect(scripts()).toHaveLength(1);
    installFakeYouTube();
    api().onYouTubeIframeAPIReady?.();
    await expect(retry).resolves.toHaveProperty('Player', FakePlayer);
  });

  it('gives up on a script that never answers, so nothing keeps polling', async () => {
    vi.useFakeTimers();
    const { loadYouTubeApi } = await freshLoader();
    const loading = loadYouTubeApi();
    const caught = loading.catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(61_000);
    await expect(caught).resolves.toBeInstanceOf(Error);
    expect(vi.getTimerCount()).toBe(0);
  });
});

type LoaderWindow = { YT?: { loading?: number; Player?: unknown } };

/** What YouTube's own `iframe_api` does when it runs: it marks `YT.loading` and adds a second file, once. */
function runIframeApi(): void {
  const w = window as unknown as LoaderWindow;
  w.YT = w.YT ?? { loading: 0 };
  if (w.YT.loading) return;
  w.YT.loading = 1;
  const widget = document.createElement('script');
  widget.id = 'www-widgetapi-script';
  widget.src = 'https://www.youtube.com/s/player/x/www-widgetapi.js';
  document.head.appendChild(widget);
}

const widgetTags = (): HTMLScriptElement[] => Array.from(document.querySelectorAll('script#www-widgetapi-script'));
const loadingFlag = (): number | undefined => (window as unknown as LoaderWindow).YT?.loading;

/** The second file arrives: the API is ready and calls back. */
function widgetArrives(): void {
  installFakeYouTube();
  api().onYouTubeIframeAPIReady?.();
}

describe('a load that dies half way', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.head.querySelectorAll('script').forEach((tag) => tag.remove());
  });

  it('asks for the second file again after only that file failed', async () => {
    const { loadYouTubeApi } = await freshLoader();
    const first = loadYouTubeApi().catch((error: unknown) => error);
    runIframeApi();
    expect(loadingFlag()).toBe(1);
    await vi.advanceTimersByTimeAsync(300);
    widgetTags()[0]?.dispatchEvent(new Event('error'));
    await expect(first).resolves.toBeInstanceOf(Error);
    expect(widgetTags()).toHaveLength(0);
    expect(scripts()).toHaveLength(0);
    expect(loadingFlag()).toBe(0);

    const retry = loadYouTubeApi();
    expect(scripts()).toHaveLength(1);
    runIframeApi();
    expect(widgetTags()).toHaveLength(1);
    widgetArrives();
    await expect(retry).resolves.toHaveProperty('Player', FakePlayer);
  });

  it('hears the second file fail at once, before any polling', async () => {
    const { loadYouTubeApi } = await freshLoader();
    const first = loadYouTubeApi().catch((error: unknown) => error);
    runIframeApi();
    widgetTags()[0]?.dispatchEvent(new Event('error'));
    await expect(first).resolves.toBeInstanceOf(Error);
    expect(loadingFlag()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gives the same recovery when the second file never answers', async () => {
    const { loadYouTubeApi } = await freshLoader();
    const first = loadYouTubeApi().catch((error: unknown) => error);
    runIframeApi();
    await vi.advanceTimersByTimeAsync(61_000);
    await expect(first).resolves.toBeInstanceOf(Error);
    expect(widgetTags()).toHaveLength(0);
    expect(loadingFlag()).toBe(0);
  });

  it('replaces a dead tag of the host, which gave no signal, after the wait', async () => {
    const hostScript = document.createElement('script');
    hostScript.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(hostScript);
    const { loadYouTubeApi } = await freshLoader();
    const first = loadYouTubeApi().catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(61_000);
    await expect(first).resolves.toBeInstanceOf(Error);
    expect(hostScript.isConnected).toBe(false);

    const retry = loadYouTubeApi();
    expect(scripts()).toHaveLength(1);
    expect(scripts()[0]).not.toBe(hostScript);
    runIframeApi();
    widgetArrives();
    await expect(retry).resolves.toBeDefined();
  });

  it('replaces the host tag the moment it reports an error', async () => {
    const hostScript = document.createElement('script');
    hostScript.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(hostScript);
    const { loadYouTubeApi } = await freshLoader();
    const first = loadYouTubeApi().catch((error: unknown) => error);
    hostScript.dispatchEvent(new Event('error'));
    await expect(first).resolves.toBeInstanceOf(Error);
    expect(scripts()).toHaveLength(0);
  });

  it('leaves a host load that is still going alone until it answers', async () => {
    const hostScript = document.createElement('script');
    hostScript.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(hostScript);
    const { loadYouTubeApi } = await freshLoader();
    const loading = loadYouTubeApi();
    runIframeApi();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(hostScript.isConnected).toBe(true);
    expect(widgetTags()).toHaveLength(1);
    expect(loadingFlag()).toBe(1);
    widgetArrives();
    await expect(loading).resolves.toBeDefined();
    expect(hostScript.isConnected).toBe(true);
  });

  it('never touches an API that is ready, even when a tag reports an error', async () => {
    const hostScript = document.createElement('script');
    hostScript.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(hostScript);
    const { loadYouTubeApi } = await freshLoader();
    const loading = loadYouTubeApi();
    installFakeYouTube();
    (window as unknown as LoaderWindow).YT = { ...(window as unknown as LoaderWindow).YT, loading: 1 };
    hostScript.dispatchEvent(new Event('error'));
    await expect(loading).resolves.toHaveProperty('Player', FakePlayer);
    expect(hostScript.isConnected).toBe(true);
    expect(loadingFlag()).toBe(1);
  });

  it('shares one new request between two slots that retry together', async () => {
    const { loadYouTubeApi } = await freshLoader();
    const first = loadYouTubeApi().catch((error: unknown) => error);
    runIframeApi();
    await vi.advanceTimersByTimeAsync(61_000);
    await first;

    const one = loadYouTubeApi();
    const two = loadYouTubeApi();
    expect(scripts()).toHaveLength(1);
    runIframeApi();
    widgetArrives();
    await expect(one).resolves.toBeDefined();
    await expect(two).resolves.toBeDefined();
    expect(widgetTags()).toHaveLength(1);
  });
});

