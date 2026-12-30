// @vitest-environment jsdom
/**
 * The consent gate follows who is signed in, in a tree that stays mounted.
 *
 * A password sign-in reloads nothing in a browser, and no sign-in reloads
 * anything in an app on a phone, so the read on mount belongs to whoever was
 * there first. Both factories run the same cases, each signing in its own way:
 * the web with a password, the app through the host's `openSignIn`, and out
 * through its `forgetSignIn` with the backend refusing the request.
 */
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { SessionContextValue } from '@12-apps/auth/react/session';

import { CLUB_MESSAGES } from '../../__tests__/host-copy';
import { CONSENT_ACCEPT_PATH, CONSENT_STATUS_PATH } from '../../core/consent-wire';
import { useTermsConsent } from '../consent/use-terms-consent';
import { createNativeAppShell } from '../create-native-app-shell';
import { createWebAppShell } from '../create-web-app-shell';
import type { SharedAppShell } from '../shell-contract';

const API = 'https://clube.example/api';
const ANA = 'ana@clube.example';
const BIA = 'bia@clube.example';

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status });
const answer = (stale: boolean): Response => json({ data: { stale, version: 'v2' } });

/** An answer the test gives when it chooses to. */
function held(): { promise: Promise<Response>; give: (response: Response) => Promise<void> } {
  const readers: ((response: Response) => void)[] = [];
  const promise = new Promise<Response>((resolve) => {
    readers.push(resolve);
  });
  // `act` ends only once the hook has read the answer.
  const give = async (response: Response): Promise<void> => {
    await act(async () => {
      readers.forEach((read) => read(response));
      await promise;
    });
  };
  return { promise, give };
}

/** The backend, and who it takes this device for. */
interface Club {
  /** Who the session belongs to. */
  who: string | null;
  /** What each person is told about the terms; nobody is never overdue. */
  status: Record<string, () => Response | Promise<Response>>;
  accept: () => Response | Promise<Response>;
  signOut: () => Response;
  /** Who each consent status was asked for. */
  asked: (string | null)[];
  fetchImpl: typeof fetch;
}

function club(over: Partial<Club> = {}): Club {
  const state: Club = {
    who: null,
    status: {},
    accept: () => json({}),
    signOut: () => {
      state.who = null;
      return json({ url: '/' });
    },
    asked: [],
    fetchImpl: async (input, init) => {
      const route = routes.find(([path]) => String(input).includes(path));
      if (!route) throw new Error(`no route for ${String(input)}`);
      return route[1](init);
    },
    ...over,
  };
  const routes: [string, (init?: RequestInit) => Response | Promise<Response>][] = [
    ['/csrf', () => json({ csrfToken: 't' })],
    ['/session', () => json(state.who ? { user: { id: state.who } } : {})],
    [
      '/callback/',
      (init) => {
        state.who = new URLSearchParams(String(init?.body)).get('email');
        return json({ url: '/' });
      },
    ],
    ['/signout', () => state.signOut()],
    [CONSENT_ACCEPT_PATH, () => state.accept()],
    [
      CONSENT_STATUS_PATH,
      () => {
        state.asked.push(state.who);
        return state.status[state.who ?? '']?.() ?? answer(false);
      },
    ],
  ];
  return state;
}

const COMMON = { brand: { name: 'Harness' }, onCrash: (): void => {}, messages: CLUB_MESSAGES };

interface Mounted {
  shell: SharedAppShell & { Provider: (props: { children?: ReactNode }) => ReactNode };
  signIn: (session: SessionContextValue, email: string) => Promise<unknown>;
}

function web(state: Club): Mounted {
  vi.stubGlobal('fetch', state.fetchImpl);
  return {
    shell: createWebAppShell({ ...COMMON, consent: {} }),
    signIn: (session, email) => session.signInWithPassword({ email, password: 'x' }),
  };
}

function native(state: Club): Mounted {
  // Only the host can end the session here: the request itself is refused.
  state.signOut = () => json({}, 500);
  return {
    shell: createNativeAppShell({
      ...COMMON,
      apiBase: API,
      fetchImpl: state.fetchImpl,
      consent: { termsHref: `${API}/regulamento`, privacyHref: `${API}/dados` },
      openSignIn: async ({ provider }) => {
        state.who = provider ?? null;
        return 'signed-in';
      },
      forgetSignIn: async () => {
        state.who = null;
      },
    }),
    // The fake browser signs in whoever the provider is named after.
    signIn: (session, email) => session.signIn(email),
  };
}

const dialog = (): HTMLElement | null => screen.queryByTestId('terms-consent-dialog');

beforeAll(async () => {
  // The surface is fetched on demand; its first transform does not fit a `findBy`.
  await import('../consent/terms-consent-surface');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each([
  ['web', web],
  ['native', native],
])('the consent gate and the session · %s', (_name, build) => {
  /** The shell on screen, its session settled on whoever `state.who` is. */
  async function open(state: Club, tree?: (shell: Mounted['shell'], page: ReactNode) => ReactNode) {
    const { shell, signIn } = build(state);
    const seen: { session?: SessionContextValue } = {};
    function Page(): ReactNode {
      seen.session = shell.useSession();
      return <p data-testid="status">{seen.session.status}</p>;
    }
    const page = <Page />;
    render(tree ? tree(shell, page) : <shell.Provider>{page}</shell.Provider>);
    await waitFor(() => expect(screen.getByTestId('status').textContent).not.toBe('loading'));
    const session = (): SessionContextValue => seen.session as SessionContextValue;
    return {
      signIn: async (email: string) => {
        await act(async () => {
          await signIn(session(), email);
        });
      },
      signOut: () => act(() => session().signOut()),
      refresh: () => act(() => session().refresh()),
    };
  }

  it('asks exactly once for a page that loads signed in', async () => {
    const state = club({ who: ANA, status: { [ANA]: () => answer(true) } });
    const app = await open(state);
    await waitFor(() => expect(dialog()).not.toBeNull());
    await app.refresh();
    expect(state.asked).toEqual([ANA]);
    expect(dialog()).not.toBeNull();
  });

  it('asks once more after a sign-in in the same tree, and shows the dialog', async () => {
    const state = club({ status: { [ANA]: () => answer(true) } });
    const app = await open(state);
    expect(dialog()).toBeNull();
    await app.signIn(ANA);
    await waitFor(() => expect(dialog()).not.toBeNull());
    expect(state.asked).toEqual([null, ANA]);
  });

  it('closes the dialog on a sign-out, and asks nothing for nobody', async () => {
    const state = club({ who: ANA, status: { [ANA]: () => answer(true) } });
    const app = await open(state);
    await waitFor(() => expect(dialog()).not.toBeNull());
    await app.signOut();
    expect(screen.getByTestId('status').textContent).toBe('unauthenticated');
    await waitFor(() => expect(dialog()).toBeNull());
    expect(state.asked).toEqual([ANA]);
  });

  it('drops the late answer of the person before', async () => {
    const late = held();
    const state = club({ who: ANA, status: { [ANA]: () => late.promise } });
    const app = await open(state);
    await app.signIn(BIA);
    await waitFor(() => expect(state.asked).toEqual([ANA, BIA]));
    await late.give(answer(true));
    expect(dialog()).toBeNull();
  });

  it('shows the next person nothing when their own read is refused', async () => {
    const state = club({
      who: ANA,
      status: { [ANA]: () => answer(true), [BIA]: () => json({}, 500) },
    });
    const app = await open(state);
    await waitFor(() => expect(dialog()).not.toBeNull());
    await app.signIn(BIA);
    await waitFor(() => expect(state.asked).toEqual([ANA, BIA]));
    await waitFor(() => expect(dialog()).toBeNull());
  });

  it('keeps the dialog of the next person when an earlier acceptance arrives late', async () => {
    const late = held();
    const accept = vi.fn(() => late.promise);
    const state = club({
      who: ANA,
      status: { [ANA]: () => answer(true), [BIA]: () => answer(true) },
      accept,
    });
    const app = await open(state);
    fireEvent.click(await screen.findByTestId('terms-consent-accept'));
    await app.signIn(BIA);
    await waitFor(() => expect(state.asked).toEqual([ANA, BIA]));
    await waitFor(() => expect(dialog()).not.toBeNull());
    expect(accept).toHaveBeenCalledTimes(1);
    await late.give(json({}));
    expect(dialog()).not.toBeNull();
  });

  it('follows the session in a tree the host composed by hand', async () => {
    const state = club({ status: { [ANA]: () => answer(true) } });
    const app = await open(state, (shell, inner) => (
      <shell.SessionProvider>
        <shell.TermsConsentGate />
        {inner}
      </shell.SessionProvider>
    ));
    await app.signIn(ANA);
    await waitFor(() => expect(dialog()).not.toBeNull());
    expect(state.asked).toEqual([null, ANA]);
  });
});

describe('useTermsConsent · the acceptance of the person before', () => {
  it('leaves the acceptance of the next person in flight', async () => {
    const [first, second] = [held(), held()];
    const accepts = [first.promise, second.promise];
    const { fetchImpl } = club({ accept: () => accepts.shift() ?? json({}) });
    const { result, rerender } = renderHook(
      ({ identity }: { identity: string }) => useTermsConsent({ fetchImpl, identity }),
      { initialProps: { identity: ANA } },
    );
    act(() => void result.current.accept());
    expect(result.current.accepting).toBe(true);
    rerender({ identity: BIA });
    // Bia has accepted nothing yet: her button does not spin for Ana.
    expect(result.current.accepting).toBe(false);
    act(() => void result.current.accept());
    await first.give(json({}));
    expect(result.current.accepting).toBe(true);
    await second.give(json({}));
    expect(result.current.accepting).toBe(false);
  });
});
