// @vitest-environment jsdom
/**
 * The React Native shell's factory: the order of the tower, the addresses it
 * refuses, and where its calls go.
 *
 * The factory draws through `@12-apps/ui`, whose two renderers share one set of
 * props, so it runs here on the browser's build. What the native build draws is
 * the native harness's to show.
 */
import { QueryClient, useQueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createContext, useContext, type JSX } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { useUiTheme } from '@12-apps/ui/provider';

import { CLUB_MESSAGES } from '../../__tests__/host-copy';
import type { NativeAppShellConfig } from '../config.native';
import { createNativeAppShell } from '../create-native-app-shell';

const API = 'https://clube.example/api';
const TERMS = 'https://clube.example/regulamento';
const PRIVACY = 'https://clube.example/dados';

/** A signed-out session and a consent status of `stale`; every call is written down. */
function server(options: { stale?: boolean } = {}): { calls: string[]; fetchImpl: typeof fetch } {
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    const body = url.includes('/consent/') ? { data: { stale: options.stale === true, version: 'v1' } } : {};
    return new Response(JSON.stringify(body), { status: 200 });
  };
  return { calls, fetchImpl };
}

function config(over: Partial<NativeAppShellConfig> = {}): NativeAppShellConfig {
  return {
    brand: { name: 'Harness' },
    onCrash: () => {},
    messages: CLUB_MESSAGES,
    apiBase: API,
    consent: false,
    fetchImpl: server().fetchImpl,
    ...over,
  };
}

const CONSENT = { termsHref: TERMS, privacyHref: PRIVACY };

/** `window` as React Native has it: there, with no `location` on it. */
function windowWithoutLocation(): void {
  const page = window;
  vi.stubGlobal(
    'window',
    new Proxy(page, {
      get: (target, key) => (key === 'location' ? undefined : (Reflect.get(target, key) as unknown)),
    }),
  );
}

beforeAll(async () => {
  // The surface is fetched on demand; its first transform does not fit a `findBy`.
  await import('../consent/terms-consent-surface');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('createNativeAppShell · the tower', () => {
  it('puts the session, the theme and the host query client above the app', async () => {
    const queryClient = new QueryClient();
    const shell = createNativeAppShell(
      config({ queryClient, theme: { override: { primary: '#0a5c36' } } }),
    );

    function Page(): JSX.Element {
      const { status } = shell.useSession();
      const same = useUiTheme().palette.primary.main === shell.theme.palette.primary.main;
      return <p data-testid="page">{`${status} ${String(same)} ${String(useQueryClient() === queryClient)}`}</p>;
    }
    render(
      <shell.Provider>
        <Page />
      </shell.Provider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('page').textContent).toBe('unauthenticated true true'),
    );
  });

  it('reports a crash once, and invents no query client', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const seen: unknown[] = [];
    const shell = createNativeAppShell(config({ onCrash: (error) => seen.push(error) }));
    function Probe(): JSX.Element {
      useQueryClient();
      return <p>never</p>;
    }
    render(
      <shell.Provider>
        <Probe />
      </shell.Provider>,
    );
    expect(screen.getByTestId('route-error')).toBeDefined();
    expect(seen).toHaveLength(1);
    expect((seen[0] as Error).message).toMatch(/QueryClientProvider/);
  });

  it('puts `wrap` below the session and above the consent gate', async () => {
    const Signal = createContext('absent');
    const reads: string[] = [];
    const shell = createNativeAppShell(
      config({
        consent: {
          ...CONSENT,
          useSignal: () => {
            reads.push(useContext(Signal));
            return { connected: false };
          },
        },
      }),
    );
    function Realtime({ children }: { children: React.ReactNode }): JSX.Element {
      return <Signal.Provider value={shell.useSession().status}>{children}</Signal.Provider>;
    }
    render(
      <shell.Provider wrap={(inner) => <Realtime>{inner}</Realtime>}>
        <p>app</p>
      </shell.Provider>,
    );
    await waitFor(() => expect(reads).toContain('unauthenticated'));
    expect(reads).not.toContain('absent');
  });

  it('hands back the pieces a host composes with', () => {
    const shell = createNativeAppShell(config());
    expect(shell.brand).toEqual({ name: 'Harness' });
    expect(shell.theme.mode).toBe('light');
    expect(Object.keys(shell).sort()).toEqual([
      'Provider',
      'RouteErrorBoundary',
      'SessionProvider',
      'TermsConsentGate',
      'api',
      'brand',
      'emailAuth',
      'lazyRoute',
      'theme',
      'useMessages',
      'useSession',
    ]);
  });
});

describe('createNativeAppShell · the addresses', () => {
  const REFUSED: [string, unknown][] = [
    ['nothing', undefined],
    ['an empty string', ''],
    ['a path', '/api'],
    ['a host with no scheme', 'clube.example/api'],
    ['a scheme-relative address', '//clube.example/api'],
    ['another scheme', 'javascript:alert(1)'],
    ['a scheme with no host', 'https://'],
    ['a space', 'https://clube.example/a b'],
    ['a host that ends in a space', 'http://!!!! '],
    ['a path where the host goes', 'https:///x'],
    ['a query where the host goes', 'https://?x'],
    ['a fragment where the host goes', 'https://#x'],
  ];

  it.each(REFUSED)('refuses an `apiBase` that is %s', (_name, value) => {
    expect(() => createNativeAppShell(config({ apiBase: value as string }))).toThrow(
      /`apiBase` must be an absolute http\(s\) address/,
    );
  });

  it.each(REFUSED)('refuses a `consent.termsHref` that is %s', (_name, value) => {
    const consent = { ...CONSENT, termsHref: value as string };
    expect(() => createNativeAppShell(config({ consent }))).toThrow(
      /`consent\.termsHref` must be an absolute http\(s\) address/,
    );
  });

  it.each(REFUSED)('refuses a `consent.privacyHref` that is %s', (_name, value) => {
    const consent = { ...CONSENT, privacyHref: value as string };
    expect(() => createNativeAppShell(config({ consent }))).toThrow(
      /`consent\.privacyHref` must be an absolute http\(s\) address/,
    );
  });

  it.each(['authBasePath', 'emailAuthBasePath'] as const)('refuses a relative `%s`', (key) => {
    expect(() => createNativeAppShell(config({ [key]: '/auth' }))).toThrow(
      new RegExp(`\`${key}\` must be an absolute`),
    );
  });

  it.each(['http://a', 'http://a/', 'http://a?b#c', 'HTTPS://a:8443//b?c=/d', 'http://!!!!'])(
    'takes %s as it is',
    (apiBase) => {
      expect(createNativeAppShell(config({ apiBase })).api.base).toBe(apiBase);
    },
  );

  it('says what it got, and asks for no document of an app with no terms flow', () => {
    expect(() => createNativeAppShell(config({ apiBase: '/api' }))).toThrow(/Got "\/api"/);
    expect(() => createNativeAppShell(config({ consent: false }))).not.toThrow();
    expect(() => createNativeAppShell(config({ apiBase: 'http://10.0.2.2:3000/api' }))).not.toThrow();
  });

  it('sends the session, the e-mail flow, the consent gate and `api.fetch` through one fetch', async () => {
    const { calls, fetchImpl } = server();
    const page = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', page);
    const shell = createNativeAppShell(config({ fetchImpl, consent: CONSENT }));
    render(
      <shell.Provider>
        <p>app</p>
      </shell.Provider>,
    );
    await shell.emailAuth.getSettings();
    await shell.api.fetch('/orders');
    await waitFor(() => expect(calls).toHaveLength(4));
    expect([...calls].sort()).toEqual([
      `GET ${API}/auth/email/settings`,
      `GET ${API}/auth/session`,
      `GET ${API}/consent/status`,
      `GET ${API}/orders`,
    ]);
    expect(page).not.toHaveBeenCalled();
  });

  it('reads the global fetch at each call when the host names none', async () => {
    const shell = createNativeAppShell(config({ fetchImpl: undefined }));
    const { calls, fetchImpl } = server();
    vi.stubGlobal('fetch', fetchImpl);
    await shell.api.fetch('orders');
    expect(calls).toEqual([`GET ${API}/orders`]);
  });
});

describe('createNativeAppShell · the consent gate', () => {
  it('asks nothing for an app with no terms flow', async () => {
    const { calls, fetchImpl } = server({ stale: true });
    const shell = createNativeAppShell(config({ fetchImpl }));
    render(
      <shell.Provider>
        <p>app</p>
      </shell.Provider>,
    );
    await waitFor(() => expect(calls).toEqual([`GET ${API}/auth/session`]));
    expect(screen.queryAllByTestId('terms-consent-dialog')).toHaveLength(0);
  });

  it('asks where `window` has no `location`, as on React Native', async () => {
    const seen: unknown[] = [];
    vi.spyOn(console, 'error').mockImplementation(() => {});
    windowWithoutLocation();
    const shell = createNativeAppShell(
      config({
        consent: CONSENT,
        fetchImpl: server({ stale: true }).fetchImpl,
        onCrash: (error) => seen.push(error),
      }),
    );
    render(
      <shell.Provider>
        <p>app</p>
      </shell.Provider>,
    );
    expect(await screen.findByText(CLUB_MESSAGES.consentTitle)).toBeDefined();
    expect(seen).toEqual([]);
  });

  it('opens the two addresses the host gave, outside the app', async () => {
    const shell = createNativeAppShell(
      config({ consent: CONSENT, fetchImpl: server({ stale: true }).fetchImpl }),
    );
    render(
      <shell.Provider>
        <p>app</p>
      </shell.Provider>,
    );
    const pressed: string[] = [];
    const onPress = (event: MouseEvent): void => {
      const link = (event.target as Element).closest('a');
      pressed.push(`${link?.getAttribute('href')} ${link?.target} ${link?.rel}`);
      event.preventDefault();
    };
    document.addEventListener('click', onPress);
    fireEvent.click(await screen.findByText(CLUB_MESSAGES.consentTermsLink));
    fireEvent.click(screen.getByText(CLUB_MESSAGES.consentPrivacyLink));
    document.removeEventListener('click', onPress);
    expect(pressed).toEqual([
      `${TERMS} _blank noopener noreferrer`,
      `${PRIVACY} _blank noopener noreferrer`,
    ]);
  });
});
