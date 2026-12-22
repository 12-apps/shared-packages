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
