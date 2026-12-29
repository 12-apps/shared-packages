import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type ReactNode,
} from "react";

import { CREDENTIALS_PROVIDER_ID } from "../credentials-provider-id";
import { useCredentialsSignIn } from "./credentials-sign-in";
import { postPasswordSignIn, type PasswordSignInResult } from "./password-signin";
import {
  hostSignIn,
  NO_PAGE,
  pageLocation,
  sameOriginCallbackUrl,
  signOutOfDevice,
  submitSignInForm,
  type OpenSignIn,
  type PageLocation,
} from "./sign-in-handoff";

/**
 * The session half of the auth surface: who is signed in, signing in and
 * signing out. It draws nothing and imports no screen, so an app that only
 * needs the session loads only this (`@12-apps/auth/react/session`).
 */

/** The authenticated user as the session endpoint exposes it. */
export interface SessionUser {
  id?: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  [key: string]: unknown;
}

/** The session payload. */
export interface Session {
  user?: SessionUser;
  expires?: string;
  [key: string]: unknown;
}

export type SessionStatus = "loading" | "authenticated" | "unauthenticated";

export interface SessionContextValue {
  session: Session | null;
  status: SessionStatus;
  /** Re-fetch the session from the backend. */
  refresh: () => Promise<void>;
  /**
   * Full-page redirect into a sign-in flow for `provider`. Resolves once the
   * handoff form is submitted; **rejects if the CSRF token cannot be fetched**,
   * so a caller that set a loading state before calling can clear it and
   * surface an error rather than leaving the button stuck.
   *
   * With `openSignIn` it comes back to this same screen instead: it resolves
   * once the session is read, or once the person closed the browser, and
   * rejects when the sign-in did not complete. A second call for the same
   * provider joins the one still open; one for another provider rejects.
   */
  signIn: (provider?: string, callbackUrl?: string) => Promise<void>;
  /**
   * Sign in with an e-mail and a password, WITHOUT leaving the page.
   *
   * Resolves with the outcome rather than throwing on a refusal: a wrong
   * password is an ordinary answer the form has to render beside the fields,
   * not an exception. On success the session has already been refreshed, so a
   * caller only has to navigate.
   *
   * Available only when the backend was built with
   * `createApiAuth({ emailPassword })`; without it the endpoint does not exist
   * and every attempt resolves `{ ok: false, reason: "unknown" }`.
   */
  signInWithPassword: (input: {
    email: string;
    password: string;
    callbackUrl?: string;
  }) => Promise<PasswordSignInResult>;
  /**
   * Sign in with the confirmation link just verified on this page, WITHOUT
   * leaving it — only the browser that signed up can (its binding cookie
   * rides the request). Same outcome shape as `signInWithPassword`.
   */
  signInWithLink: (input: { token: string; callbackUrl?: string }) => Promise<PasswordSignInResult>;
  /**
   * End the session, then refresh local state. Rejects when the backend cannot
   * be reached or refuses.
   *
   * With `forgetSignIn` a failed request does not reject. It rejects, `status`
   * as it was, only when `forgetSignIn` did or a session is still read after.
   */
  signOut: () => Promise<void>;
}

export interface SessionAuthConfig {
  /**
   * Where the auth endpoints are mounted. Must match the `basePath` given to
   * `createApiAuth`. Defaults to `/api/auth`. An app on a phone passes the
   * absolute address: a path there reaches no backend, or a development server.
   */
  basePath?: string;
  /**
   * The credentials provider's id. Must match the one given to
   * `createApiAuth({ emailPassword: { id } })`, since it IS the callback URL.
   */
  credentialsProviderId?: string;
  /**
   * The `fetch` these calls go through. Defaults to the global one.
   *
   * The same escape hatch `createEmailAuth` has, and for the same reason: the
   * session is read on mount, so anything rendering this provider outside a
   * browser with a live backend — a test, a story, a design review — otherwise
   * has no way to answer it but to reach for the global.
   *
   * That default is resolved **per call**, not once when the surface is built.
   * A host builds its auth surface at module scope, so "once when built" means
   * at IMPORT time — ahead of any `beforeEach` stub, any polyfill, and anything
   * else that replaces `globalThis.fetch` afterwards. Reading it once froze the
   * client onto the real `fetch`, and every suite that stubs the global then
   * hung on a session request nothing was left to answer.
   */
  fetchImpl?: typeof fetch;
  /**
   * How an app with no page to navigate signs in with a provider. Given, every
   * `signIn` goes through it and no form is submitted; absent, the browser's
   * form POST is used, and off the browser `signIn` rejects.
   *
   * It also says that this app is not a page: a callback is then a path inside
   * the app (`/orders`) and defaults to `/`, whatever address is reported.
   */
  openSignIn?: OpenSignIn;
  /**
   * Clear EVERYTHING on this device that proves the sign-in to this backend:
   * what `openSignIn` kept and the app's cookies, where a password or a link
   * leaves the session. `signOut` calls it after its request, failed or not.
   * Resolving means it is gone; reject if any may be left. It must always
   * settle and may be called twice; a sign-in started during a sign-out ends
   * signed out. Without it `signOut` needs the backend, so it rejects offline.
   */
  forgetSignIn?: () => Promise<void>;
}

export interface SessionAuth {
  /** Provides the session to a component tree. */
  SessionProvider: (props: { children: ReactNode }) => JSX.Element;
  /** Read the session; throws outside the provider. */
  useSession: () => SessionContextValue;
}

async function fetchSession(basePath: string, fetchImpl: typeof fetch): Promise<Session | null> {
  const response = await fetchImpl(`${basePath}/session`, {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Session request failed: ${response.status}`);
  const payload = (await response.json()) as Session | null;
  // The endpoint answers 200 `{}` when there is no session, so the presence of
  // `user` — not the status code — is what distinguishes the two.
  return payload && payload.user ? payload : null;
}

async function fetchCsrfToken(basePath: string, fetchImpl: typeof fetch): Promise<string> {
  const response = await fetchImpl(`${basePath}/csrf`, {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch CSRF token: ${response.status}`);
  }
  const payload = (await response.json()) as { csrfToken?: string };
  if (!payload.csrfToken) throw new Error("CSRF token missing from response");
  return payload.csrfToken;
}

/**
 * Start a social sign-in: fetch the token, then submit the hidden form.
 *
 * Module scope rather than inside the provider — it closes over nothing from
 * React, and lifting it is what keeps the provider readable as "state, effect,
 * value" instead of three request bodies.
 */
async function startSocialSignIn(
  basePath: string,
  fetchImpl: typeof fetch,
  provider?: string,
  callbackUrl?: string,
): Promise<void> {
  if (typeof document === "undefined") {
    throw new Error("Signing in with a provider outside a browser needs createSessionAuth's `openSignIn`");
  }
  const target = sameOriginCallbackUrl(callbackUrl, pageLocation());
  const action = provider
    ? `${basePath}/signin/${encodeURIComponent(provider)}`
    : `${basePath}/signin`;
  // Fetch first: if this rejects, the caller still owns its loading state and
  // can surface the failure. Building the form first would leave a stray node
  // in the document on the error path.
  const csrfToken = await fetchCsrfToken(basePath, fetchImpl);
  submitSignInForm(action, { csrfToken, callbackUrl: target });
}

/** Post credentials and report the outcome. Never throws for a refusal. */
async function startPasswordSignIn(
  basePath: string,
  fetchImpl: typeof fetch,
  providerId: string,
  input: { fields: Readonly<Record<string, string>>; callbackUrl?: string; from: PageLocation },
): Promise<PasswordSignInResult> {
  const target = sameOriginCallbackUrl(input.callbackUrl, input.from);
  let csrfToken: string;
  try {
    csrfToken = await fetchCsrfToken(basePath, fetchImpl);
  } catch {
    // Same failure the social flow surfaces by rejecting; here it becomes a
    // result, because the form is still on screen to show it.
    return { ok: false, reason: "unknown" };
  }
  return postPasswordSignIn({
    basePath,
    fetchImpl,
    providerId,
    csrfToken,
    fields: input.fields,
    callbackUrl: target,
  });
}

/**
 * End the session at the backend. The caller refreshes local state after.
 *
 * ## Why this asks for JSON, and why that is not a nicety
 *
 * Auth.js answers sign-out with a **302 to its `callbackUrl`**, which defaults
 * to the origin of the URL IT SAW — and `fetch` follows redirects by default.
 * That is fine only while the URL the handler sees is the one the browser used.
 *
 * A platform selling CUSTOM DOMAINS cannot arrange that. An OAuth client
 * registers a fixed list of redirect URIs, so the round trip has to happen on
 * the platform origin, so the host re-origins every `/api/auth/**` request onto
 * `AUTH_URL` before handing it over (see `server/session-token.ts` for the other
 * half of that story). Sign-out on `menu.tenant.example` therefore redirected to
 * the PLATFORM's homepage, the browser chased it cross-origin, and a homepage
 * that carries no `Access-Control-Allow-Origin` turned the whole call into an
 * opaque `TypeError: Failed to fetch`.
 *
 * The failure read as a network blip and was the opposite of one. The server HAD
 * cleared the cookie — the redirect is the LAST thing it does — so the person
 * was signed out at the backend while this promise rejected: the SPA stayed on
 * `authenticated`, whatever the caller meant to do after signing out never ran,
 * and every session-scoped poll still mounted went on asking until it drew a
 * 401.
 *
 * `X-Auth-Return-Redirect` is Auth.js's own answer, the same one
 * `postPasswordSignIn` takes: it returns `200 { url }` carrying the SAME
 * `Set-Cookie` headers, so the session is still cleared and there is no
 * `Location` to chase. The URL is discarded — where to go after signing out is
 * the caller's decision, and the caller is the only one who can make it
 * same-origin.
 *
 * `redirect: "manual"` is NOT the same fix: it yields an opaque response whose
 * `status` is 0 and `ok` is false, which the check below cannot tell apart from
 * a sign-out that genuinely failed.
 */
async function postSignOut(basePath: string, fetchImpl: typeof fetch): Promise<void> {
  const csrfToken = await fetchCsrfToken(basePath, fetchImpl);
  const response = await fetchImpl(`${basePath}/signout`, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      // Answer with JSON instead of a 302 — see the block above.
      "X-Auth-Return-Redirect": "1",
    },
    // `json: "true"` used to ride along here. It is a next-auth v4 form field;
    // `@auth/core` never reads it, so it did nothing but suggest the redirect
    // was already handled.
    body: new URLSearchParams({ csrfToken }).toString(),
  });
  if (!response.ok) {
    throw new Error(`Sign-out request failed: ${response.status}`);
  }
}

/** The `fetch` to call through, read per CALL — see `fetchImpl` on {@link SessionAuthConfig}. */
export function perCallFetch(fetchImpl?: typeof fetch): typeof fetch {
  return fetchImpl ?? ((...args) => globalThis.fetch(...args));
}

/**
 * Who is signed in, and how to read it again. Reads can overlap (one from
 * before a sign-in, one after), so an answer older than the one on screen is
 * dropped. A read that fails shows nobody but is no answer: an older one still
 * counts, unless it started before a sign-out (`signedOut`), which voids it.
 */
function useSessionReads(basePath: string, fetchImpl: typeof fetch) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<SessionStatus>("loading");
  const started = useRef(0);
  const shown = useRef(0);

  const readSession = useCallback(async (signedOut = false): Promise<Session | null> => {
    if (signedOut) shown.current = started.current;
    started.current += 1;
    const read = started.current;
    const answer = await fetchSession(basePath, fetchImpl).catch(() => undefined);
    const next = answer ?? null;
    if (read > shown.current) {
      if (answer !== undefined) shown.current = read;
      setSession(next);
      setStatus(next ? "authenticated" : "unauthenticated");
    }
    return next;
  }, [basePath, fetchImpl]);
  const refresh = useCallback(async () => {
    await readSession();
  }, [readSession]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { session, status, readSession, refresh };
}

/** Build the session surface. One call, one config object. */
export function createSessionAuth(config: SessionAuthConfig = {}): SessionAuth {
  const basePath = config.basePath ?? "/api/auth";
  const credentialsProviderId = config.credentialsProviderId ?? CREDENTIALS_PROVIDER_ID;
  const fetchImpl = perCallFetch(config.fetchImpl);
  const { forgetSignIn } = config;
  const openSignIn = config.openSignIn ? hostSignIn(config.openSignIn) : undefined;
  // Decided by what the host handed in, never by whether an address exists.
  const appLocation = openSignIn ? () => NO_PAGE : pageLocation;

  const SessionContext = createContext<SessionContextValue | null>(null);

  function SessionProvider({ children }: { children: ReactNode }): JSX.Element {
    const { session, status, readSession, refresh } = useSessionReads(basePath, fetchImpl);

    const signIn = useCallback(
      async (provider?: string, callbackUrl?: string) => {
        if (!openSignIn) return startSocialSignIn(basePath, fetchImpl, provider, callbackUrl);
        const outcome = await openSignIn({
          ...(provider ? { provider } : {}),
          callbackUrl: sameOriginCallbackUrl(callbackUrl, appLocation()),
        });
        if (outcome === "cancelled") return;
        // A host that says "signed-in" with no session to read has failed too:
        // resolving would leave the person on the screen with no word of why.
        if (outcome === "failed" || !(await readSession())) {
          throw new Error("The sign-in did not complete");
        }
      },
      [readSession],
    );

    const post = useCallback(
      (fields: Record<string, string>, callbackUrl?: string) =>
        startPasswordSignIn(basePath, fetchImpl, credentialsProviderId, {
          fields,
          callbackUrl,
          from: appLocation(),
        }),
      [],
    );
    const { signInWithPassword, signInWithLink } = useCredentialsSignIn(post, refresh);

    const signOut = useCallback(async () => {
      const post = () => postSignOut(basePath, fetchImpl);
      if (forgetSignIn) return signOutOfDevice(post, forgetSignIn, () => readSession(true));
      await post();
      await readSession(true);
    }, [readSession]);

    const value = useMemo(
      () => ({ session, status, refresh, signIn, signInWithPassword, signInWithLink, signOut }),
      [session, status, refresh, signIn, signInWithPassword, signInWithLink, signOut],
    );

    return (
      <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
    );
  }

  function useSession(): SessionContextValue {
    const value = useContext(SessionContext);
    if (!value) {
      throw new Error("useSession must be used within a SessionProvider");
    }
    return value;
  }

  return { SessionProvider, useSession };
}
