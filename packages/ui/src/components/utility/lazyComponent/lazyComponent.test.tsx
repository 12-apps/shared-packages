import { render, screen } from '@testing-library/react';
import { Component, Suspense, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FRESH_RELOAD_PARAM, isChunkLoadError } from './chunk-recovery';
import { lazyComponent } from './lazyComponent';

/**
 * `lazyComponent` on the web (FUT-7026): `lazyRoute`'s behaviour for a loaded
 * chunk, a failed chunk and the retry, asserted through React as a screen
 * mounts it — a Suspense fallback, an error boundary, and the address the
 * one recovery reload goes to.
 */

const originalLocation = Object.getOwnPropertyDescriptor(window, 'location');

/** Where the stubbed tab is: a path, another query parameter and a hash. */
const TAB_URL = 'https://shop.example/cozinha/agora?tela=4#tv';

/** Replaces `window.location` with one that records where it was sent. */
function stubNavigation(): { replaced: string[]; reloads: number } {
  const calls = { replaced: [] as string[], reloads: 0 };
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: {
      href: TAB_URL,
      replace: (url: string) => {
        calls.replaced.push(url);
      },
      reload: () => {
        calls.reloads += 1;
      },
    },
  });
  return calls;
}

/** A fixed clock for the guard-window cases. */
const NOW = Date.UTC(2026, 11, 15, 12, 0, 0);

/** The message Chrome and Firefox raise when a hashed chunk is gone. */
const staleChunk = () => new Error('Failed to fetch dynamically imported module: /assets/mirror-Ab12Cd.js');

class Catch extends Component<{ children: ReactNode }, { error: string | null }> {
  override state = { error: null as string | null };
  static getDerivedStateFromError(error: Error) {
    return { error: error.message };
  }
  override render() {
    return this.state.error === null ? this.props.children : `caught: ${this.state.error}`;
  }
}

const mount = (Lazy: ReturnType<typeof lazyComponent>) =>
  render(
    <Catch>
      <Suspense fallback="loading">
        <Lazy />
      </Suspense>
    </Catch>,
  );

/** Lets the loader's rejection and the recovery's catch run. */
const settle = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

beforeEach(() => {
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.sessionStorage.clear();
  if (originalLocation) Object.defineProperty(window, 'location', originalLocation);
});

describe('lazyComponent (web)', () => {
  it('renders the loaded chunk behind the Suspense fallback, with no reload', async () => {
    const nav = stubNavigation();
    const Panel = lazyComponent(async () => ({ default: ({ label }: { label: string }) => <>{label}</> }));
    render(
      <Suspense fallback="loading">
        <Panel label="mirror loaded" />
      </Suspense>,
    );
    expect(screen.getByText('loading')).toBeInTheDocument();
    expect(await screen.findByText('mirror loaded')).toBeInTheDocument();
    expect(nav.replaced).toEqual([]);
    expect(nav.reloads).toBe(0);
  });

  it('reloads once onto the current build when the chunk is stale, and keeps the fallback up', async () => {
    const nav = stubNavigation();
    const Panel = lazyComponent(() => Promise.reject(staleChunk()));
    const { container } = mount(Panel);
    await settle();

    expect(nav.replaced).toHaveLength(1);
    // Never a bare reload: it would ask a cache for the old document again.
    expect(nav.reloads).toBe(0);
    const target = new URL(nav.replaced[0] ?? '');
    expect(target.searchParams.get(FRESH_RELOAD_PARAM)).toMatch(/^[0-9a-z]+$/);
    expect(target.pathname).toBe('/cozinha/agora');
    expect(target.searchParams.get('tela')).toBe('4');
    expect(target.hash).toBe('#tv');
    // The document is being replaced: the fallback holds, and it is all that is drawn (no error).
    expect(container).toHaveTextContent(/^loading$/);
  });

  it('hands a chunk still stale after the reload to the error boundary instead of looping', async () => {
    const nav = stubNavigation();
    const first = lazyComponent(() => Promise.reject(staleChunk()));
    mount(first).unmount();
    await settle();
    expect(nav.replaced).toHaveLength(1);

    // The page came back on the current build and the chunk is still missing.
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const retry = lazyComponent(() => Promise.reject(staleChunk()));
    mount(retry);
    expect(await screen.findByText(/caught: Failed to fetch dynamically imported module/)).toBeInTheDocument();
    expect(nav.replaced).toHaveLength(1);
  });

  it('shares lazyRoute’s reload guard: a reload lazyRoute just spent is not spent again', async () => {
    const nav = stubNavigation();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    // What `lazyRoute`'s `loadRouteChunk` writes when it reloads, 5 s ago.
    window.sessionStorage.setItem('spa:chunk-reload-at', String(NOW - 5_000));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mount(lazyComponent(() => Promise.reject(staleChunk())));
    expect(await screen.findByText(/caught: Failed to fetch/)).toBeInTheDocument();
    expect(nav.replaced).toEqual([]);
  });

  it('reloads again for the next deploy once the guard window has passed', async () => {
    const nav = stubNavigation();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    // The last reload was 16 s ago: past the 15 s guard.
    window.sessionStorage.setItem('spa:chunk-reload-at', String(NOW - 16_000));
    mount(lazyComponent(() => Promise.reject(staleChunk())));
    await settle();
    expect(nav.replaced).toHaveLength(1);
  });

  it('hands an ordinary module error to the boundary at once, with no reload', async () => {
    const nav = stubNavigation();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mount(lazyComponent(() => Promise.reject(new TypeError('bad export'))));
    expect(await screen.findByText('caught: bad export')).toBeInTheDocument();
    expect(nav.replaced).toEqual([]);
    expect(nav.reloads).toBe(0);
    expect(window.sessionStorage.getItem('spa:chunk-reload-at')).toBeNull();
  });

  it('fails closed with no storage: the error reaches the boundary rather than risk a loop', async () => {
    const nav = stubNavigation();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mount(lazyComponent(() => Promise.reject(staleChunk())));
    expect(await screen.findByText(/caught: Failed to fetch/)).toBeInTheDocument();
    expect(nav.replaced).toEqual([]);
  });
});

describe('isChunkLoadError', () => {
  it.each([
    'Failed to fetch dynamically imported module: /assets/x.js',
    'error loading dynamically imported module',
    'Importing a module script failed.',
    'Unable to preload CSS for /assets/x.css',
    'Expected a JavaScript module script but the server responded with a MIME type of "text/html".',
  ])('recognises %s', (message) => {
    expect(isChunkLoadError(new Error(message))).toBe(true);
  });

  it('recognises a webpack-style ChunkLoadError by name', () => {
    const error = new Error('boom');
    error.name = 'ChunkLoadError';
    expect(isChunkLoadError(error)).toBe(true);
  });

  it('does not claim an ordinary application error', () => {
    expect(isChunkLoadError(new TypeError('Cannot read properties of undefined'))).toBe(false);
  });
});
