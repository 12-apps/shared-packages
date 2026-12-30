// @vitest-environment jsdom
/**
 * What the shell itself mounts, it mounts above the app's router. An app may
 * bind its router for `@12-apps/ui` higher still, so everything up there has to
 * draw while the router's hooks throw: the terms window and the crash screen,
 * on the web shell and on the native one. This test mounts no router at all.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { JSX, ReactNode } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { NavigationProvider, type NavigationBinding } from '@12-apps/ui/navigation/Link';

import { CLUB_MESSAGES } from '../../__tests__/host-copy';
import { createNativeAppShell } from '../create-native-app-shell';
import { createWebAppShell } from '../create-web-app-shell';

const TERMS = 'https://clube.example/regulamento';
const PRIVACY = 'https://clube.example/dados';

/** A router's hook called with no router above it. */
function outsideRouter(): never {
  throw new Error('the hook may be used only inside a router');
}
const binding: NavigationBinding = {
  useNavigate: outsideRouter,
  useHref: outsideRouter,
  useLocation: outsideRouter,
  useParams: outsideRouter,
};

/** Signed out, with a consent that is owed when `stale`. */
const answer = (stale: boolean): typeof fetch => async (input) =>
  new Response(JSON.stringify(String(input).includes('/consent/') ? { data: { stale, version: 'v1' } } : {}), { status: 200 });

interface Host {
  onCrash: (error: unknown) => void;
  stale?: boolean;
}
type Shell = (props: { children: ReactNode }) => JSX.Element;

const CONSENT = { termsHref: TERMS, privacyHref: PRIVACY };

function webShell({ onCrash, stale = false }: Host): Shell {
  vi.stubGlobal('fetch', answer(stale));
  const shell = createWebAppShell({ brand: { name: 'Harness' }, onCrash, messages: CLUB_MESSAGES, consent: CONSENT });
  return ({ children }) => <shell.Provider>{children}</shell.Provider>;
}

function nativeShell({ onCrash, stale = false }: Host): Shell {
  const shell = createNativeAppShell({
    brand: { name: 'Harness' },
    onCrash,
    messages: CLUB_MESSAGES,
    consent: CONSENT,
    apiBase: 'https://clube.example/api',
    fetchImpl: answer(stale),
  });
  return ({ children }) => <shell.Provider>{children}</shell.Provider>;
}

const SHELLS = [
  ['web', webShell],
  ['native', nativeShell],
] as const;

function BadPage(): JSX.Element {
  throw new Error('a page exploded');
}

beforeAll(async () => {
  // The surface is fetched on demand; its first transform does not fit a `findBy`.
  await import('../consent/terms-consent-surface');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(SHELLS)('the %s shell above the router', (_kind, build) => {
  it('opens the terms window, with both addresses, and nothing crashes', async () => {
    const onCrash = vi.fn();
    const Shell = build({ onCrash, stale: true });
    render(
      <NavigationProvider binding={binding}>
        <Shell>
          <p>app</p>
        </Shell>
      </NavigationProvider>,
    );
    expect(await screen.findByText(CLUB_MESSAGES.consentTitle)).toBeDefined();
    const address = (label: string): string | null | undefined => screen.getByText(label).closest('a')?.getAttribute('href');
    expect(address(CLUB_MESSAGES.consentTermsLink)).toBe(TERMS);
    expect(address(CLUB_MESSAGES.consentPrivacyLink)).toBe(PRIVACY);
    expect(screen.getByText('app')).toBeDefined();
    expect(onCrash).not.toHaveBeenCalled();
  });

  it('draws the crash screen for a page that throws, and only that crash is reported', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onCrash = vi.fn();
    const Shell = build({ onCrash });
    render(
      <NavigationProvider binding={binding}>
        <Shell>
          <BadPage />
        </Shell>
      </NavigationProvider>,
    );
    expect(await screen.findByTestId('route-error')).toBeDefined();
    expect(onCrash.mock.calls.map(([error]) => (error as Error).message)).toEqual(['a page exploded']);
  });
});

it('hands a press on the terms to the opener the host bound', async () => {
  const openExternal = vi.fn();
  const Shell = webShell({ onCrash: vi.fn(), stale: true });
  render(
    <NavigationProvider binding={{ ...binding, openExternal }}>
      <Shell>
        <p>app</p>
      </Shell>
    </NavigationProvider>,
  );
  fireEvent.click(await screen.findByText(CLUB_MESSAGES.consentTermsLink));
  await waitFor(() => expect(openExternal).toHaveBeenCalledExactlyOnceWith(TERMS));
});
