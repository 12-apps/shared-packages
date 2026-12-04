import { Auth, setEnvDefaults as coreSetEnvDefaults } from "@auth/core";
import type { AuthConfig } from "@auth/core";
import type { Provider } from "@auth/core/providers";
import type { Session } from "@auth/core/types";

import { isAdminEmail } from "./admin";
import {
  buildAuthConfig,
  buildProviders,
  getEnv,
  type SessionAdminResolver,
  type SignInGate,
} from "./build-config";
import {
  credentialsProvider,
  type CredentialsProviderConfig,
} from "./credentials-provider";
import { withOAuthErrorReturn } from "./oauth-error-return";
import type { SignInClaims } from "./sign-in-claims";
import { createAccountDeletion, type AccountDeletion } from "./account-deletion";
import { sessionCookieNameFor } from "./session-cookie";
import type { AccountDeletionConfig } from "./account-deletion/types";

/**
 * The backend half of `@12-apps/auth`, as one factory taking one config object.
 *
 * ## What this replaces
 *
 * Adopting auth used to be three separate acts in the host, in the right order:
 *
 * ```ts
 * setSignInGate(signInGate);              // module-level global
 * setSessionAdminResolver(isSuperadmin);  // module-level global
 * export const { GET, POST } = handlers;  // a THIRD import
 * ```
 *
 * Three things to wire, two of them mutable module state that any importer could
 * overwrite, and an ordering constraint nothing enforced — install a gate after
 * the first request and every sign-in before it failed closed. The porting rule
 * asks for one factory and no second thing to wire; this is it:
 *
 * ```ts
 * const { handlers, auth } = createApiAuth({ signInGate, sessionAdmin });
 * export const { GET, POST } = handlers;
 * ```
 *
 * Nothing is global, so two instances cannot interfere and a test needs no
 * reset hook.
 *
 * ## What this package does NOT own
 *
 * **Any database table.** The session strategy is JWT with no adapter, so there
 * are no `User` / `Account` / `Session` rows here and no Prisma partial to
 * adopt. A host's user record is the host's, created by whatever its
 * {@link ApiAuthConfig.signInGate} does. This is worth stating because the
 * obvious assumption — "auth owns the user table" — would have this package
 * shipping migrations for tables nobody writes.
 */

export interface ApiAuthConfig {
  /**
   * Session encryption secret. Defaults to `AUTH_SECRET`.
   */
  secret?: string;
  /**
   * The public origin the app is reached at. Defaults to `AUTH_URL`.
   *
   * Load-bearing behind a reverse proxy: the app is reached internally as
   * `web:3000`, so the URL Auth.js would otherwise see is not the one the
   * browser used — and it derives the OAuth `redirect_uri` and the cookie
   * attributes from it. Without this, a merchant returning from the provider
   * lands on `http://web:3000`.
   */
  authUrl?: string;
  /**
   * Where the auth endpoints are mounted. Defaults to `AUTH_URL`'s pathname,
   * then to `/api/auth`.
   *
   * Auth.js core defaults to `/auth` while the old `next-auth` wrapper defaulted
   * to `/api/auth`, which is what every already-registered OAuth redirect URI
   * points at. Taking core's default would invalidate them.
   */
  basePath?: string;
  /** OAuth providers. Defaults to whatever the environment configures. */
  providers?: Provider[];
  /**
   * The `fetch` the environment's OAuth providers (Google, Facebook, Apple)
   * make every request with: discovery, token and userinfo. Defaults to the
   * global one. A host hands its own over to observe or record those outbound
   * calls; it is set as Auth.js's `[customFetch]` on each provider. Ignored
   * when {@link ApiAuthConfig.providers} is given: a host building its own
   * providers sets `[customFetch]` on them itself.
   */
  fetch?: typeof fetch;
  /**
   * Turn on e-mail + password sign-in by handing over the flow's
   * `authenticate` (see `createEmailCredentials`).
   *
   * The credentials provider is APPENDED to the OAuth ones rather than
   * replacing them, which is what lets one account carry both: a person who
   * signed up with Google can add a password later and afterwards use either.
   * Omit this and nothing changes — no provider is registered and
   * `{basePath}/callback/credentials` 404s, so the surface cannot be reached by
   * a host that has not opted in.
   */
  emailPassword?: CredentialsProviderConfig;
  /**
   * Comma-separated allowlist (or an array) used to answer
   * {@link ApiAuth.isAdmin} and to stamp `isSuperadmin` when no
   * {@link ApiAuthConfig.sessionAdmin} is given. Defaults to `ADMIN_EMAILS`.
   */
  adminEmails?: string | readonly string[];
  /**
   * Reject a sign-in before a session exists. **With none supplied every
   * sign-in is refused** — the gate fails closed on purpose, so a host that
   * forgets to pass one gets no sessions rather than open registration.
   */
  signInGate?: SignInGate;
  /**
   * Decide `session.user.isSuperadmin` at sign-in. Defaults to the allowlist.
   * Pass the SAME resolver the server-side gate uses, or the session claim and
   * the gate can disagree.
   */
  sessionAdmin?: SessionAdminResolver;
  /**
   * Claims stamped into the token at sign-in and read back as
   * `session.claims` on every request, with no database read (FUT-3906).
   */
  signInClaims?: SignInClaims;
  /**
   * Deleting one's own account (`./account-deletion`): the grace window, the
   * session revocation, the routes, the reminders and the purge job. On, the
   * sign-in stamps the session epoch (`sv`) and the sign-in time (`at`) beside
   * the host's claims, keyed by the host's `uid` claim; `auth()` answers no
   * session for a revoked token and marks a pending one with `deletion`.
   */
  accountDeletion?: AccountDeletionConfig;
  /** Where an unauthenticated visitor is sent. Defaults to `/login`. */
  signInPage?: string;
  /**
   * Send a failed OAuth sign-in back to the page that STARTED it, with its
   * query and `?error=`, instead of to `signInPage` (FUT-4595). A refused
   * consent arrives there as `OAuthCallback`. Off by default.
   *
   * Turn it on only once EVERY page of the host that can start a sign-in
   * renders `?error`: a page that does not would take the person back to
   * where they were with no word of what happened. See ADOPTING.md.
   */
  errorReturnsToStart?: boolean;
  /** Session lifetime in seconds. Defaults to 30 days. */
  maxAge?: number;
  /**
   * Accept the incoming `Host` header. Defaults to `AUTH_TRUST_HOST=true`, or
   * to `NODE_ENV=development`.
   *
   * Needed by any host whose app is reached through something else — a reverse
   * proxy, a SPA dev server proxying `/api`, a tunnel. Without it Auth.js
   * refuses every request with `UntrustedHost`, and the symptom is that the
   * session endpoint 500s while every other route works, which reads as a
   * broken session rather than a missing flag.
   *
   * An explicit option because every other environment-driven setting here has
   * one (`secret`, `authUrl`, `basePath`, `adminEmails`), and a deployment that
   * configures this package in code should not have to reach for `process.env`
   * for exactly one field.
   */
  trustHost?: boolean;
}

export interface ApiAuth {
  /** The GET/POST pair an auth route exports. */
  handlers: {
    GET: (request: Request) => Promise<Response>;
    POST: (request: Request) => Promise<Response>;
  };
  /** Serve one `/api/auth/**` request. */
  handler: (request: Request) => Promise<Response>;
  /**
   * The session for an incoming request, or `null`. With `accountDeletion` on,
   * a session whose account's deletion is pending is `null` too — fail-closed,
   * so no host route serves it by forgetting a check — unless the caller asks
   * with `{ allowPending: true }` (the deletion's own routes).
   */
  auth: (request: Request, options?: { allowPending?: boolean }) => Promise<Session | null>;
  /** Is this email on the admin allowlist? */
  isAdmin: (email: string | null | undefined) => boolean;
  /** The built Auth.js config, for hosts that need to inspect it. */
  config: AuthConfig;
  /** The account-deletion feature, when `accountDeletion` was configured. */
  accountDeletion?: AccountDeletion;
}

/** Normalise the allowlist to the comma-separated form `isAdminEmail` takes. */
function toAllowlist(
  adminEmails: string | readonly string[] | undefined,
): string | undefined {
  if (adminEmails === undefined) return undefined;
  return Array.isArray(adminEmails) ? adminEmails.join(",") : (adminEmails as string);
}

/**
 * Where the auth endpoints are mounted: the option, then `AUTH_URL`'s pathname,
 * then `/api/auth`.
 *
 * Core defaults to `/auth` while the old `next-auth` wrapper defaulted to
 * `/api/auth`, which is what every already-registered OAuth redirect URI points
 * at — so taking core's default would invalidate all of them.
 */
function resolveBasePath(options: ApiAuthConfig): string {
  if (options.basePath) return options.basePath;
  try {
    const url = options.authUrl ?? process.env.AUTH_URL;
    if (url) {
      const { pathname } = new URL(url);
      if (pathname !== "/") return pathname;
    }
  } catch {
    // A malformed AUTH_URL falls through to the default below.
  }
  return "/api/auth";
}

/**
 * Apply the `AUTH_*` environment defaults, matching `next-auth`'s behaviour.
 *
 * Its `NEXTAUTH_SECRET` / `NEXTAUTH_URL` fallbacks are dropped: they were v4
 * compatibility aliases and nothing in this org has ever set one.
 */
function applyEnvDefaults(config: AuthConfig, options: ApiAuthConfig): void {
  config.secret ??= options.secret ?? process.env.AUTH_SECRET;
  config.basePath = resolveBasePath(options);

  // A plain assignment, not `??=`: `buildAuthConfig` has already resolved this
  // to a boolean from the environment, so a nullish-assign could never fire.
  // Placed before the core defaults, which use `??=` and therefore leave it —
  // that is what lets a host pass `false` and refuse the header even where the
  // environment would have trusted it.
  if (options.trustHost !== undefined) config.trustHost = options.trustHost;

  coreSetEnvDefaults(process.env, config, true);
}

/**
 * Re-origin a request onto the configured auth URL.
 *
 * The body is forwarded as a stream (`duplex: "half"`, which Node requires for
 * one), and that matters: the OAuth callback and sign-out both POST a form.
 */
function reqWithEnvUrl(request: Request, authUrl: string | undefined): Request {
  if (!authUrl) return request;
  const { origin: envOrigin } = new URL(authUrl);
  const { origin } = new URL(request.url);
  if (origin === envOrigin) return request;
  return new Request(request.url.replace(origin, envOrigin), {
    method: request.method,
    headers: request.headers,
    body: request.body,
    signal: request.signal,
    duplex: "half",
  } as RequestInit & { duplex: "half" });
}

/**
 * The provider list: whatever OAuth is configured, plus the credentials
 * provider when the host opted into e-mail + password.
 *
 * `undefined` when there is nothing to add, so `buildAuthConfig` keeps its own
 * environment default and this function stays invisible to hosts that do not
 * use passwords.
 */
function resolveProviders(options: ApiAuthConfig): Provider[] | undefined {
  if (!options.emailPassword) return options.providers;
  const oauth = options.providers ?? buildProviders(options.fetch);
  return [...oauth, credentialsProvider(options.emailPassword)];
}

/**
 * Build the backend auth surface. One call, one config object, nothing global.
 */
export function createApiAuth(options: ApiAuthConfig = {}): ApiAuth {
  const allowlist = toAllowlist(options.adminEmails);
  const deletion = options.accountDeletion ? createAccountDeletion(options.accountDeletion) : undefined;
  const signInClaims = withDeletionClaims(options.signInClaims, deletion);
  const getAdminEmails = (): string | undefined => allowlist ?? getEnv().ADMIN_EMAILS;

  const config = buildAuthConfig({
    getSignInGate: () => options.signInGate ?? null,
    getSessionAdmin: () => options.sessionAdmin ?? null,
    getSignInClaims: () => signInClaims ?? null,
    providers: resolveProviders(options),
    fetch: options.fetch,
    getAdminEmails,
    signInPage: options.signInPage,
    maxAge: options.maxAge,
  });

  applyEnvDefaults(config, options);

  const serve = (request: Request): Promise<Response> => Auth(request, config) as Promise<Response>;
  // Opt-in: a failed OAuth round trip returns to the page that started it, not
  // to the one error page Auth.js knows (FUT-4595, `./oauth-error-return`).
  // Off, every request goes to Auth.js exactly as before.
  const route = (request: Request): Promise<Response> => {
    const forwarded = reqWithEnvUrl(request, options.authUrl ?? process.env.AUTH_URL);
    return options.errorReturnsToStart === true
      ? withOAuthErrorReturn(forwarded, serve, config)
      : serve(forwarded);
  };
  // The session endpoint every SPA boots from answers the same as `auth()`:
  // a revoked token reads as signed out, a pending one carries `deletion`.
  const handler = (request: Request): Promise<Response> =>
    deletion && request.method === "GET" && new URL(request.url).pathname === `${config.basePath ?? "/api/auth"}/session`
      ? route(request).then((response) => answerSessionStanding(response, deletion, options.authUrl ?? process.env.AUTH_URL))
      : route(request);

  /**
   * Deliberately routed through {@link handler} rather than decoding the cookie
   * here: the reader and the writer are then the SAME code path, so a change to
   * the session strategy, the cookie name or the callbacks cannot leave the two
   * disagreeing about what a session is.
   *
   * Only the request's cookies are forwarded. Nothing else about the incoming
   * request should decide what its session is, and passing the rest through
   * would let a caller's `Origin`/`Referer` reach Auth.js's CSRF checks from a
   * route that never meant to perform an auth action.
   */
  const auth = async (request: Request, read: { allowPending?: boolean } = {}): Promise<Session | null> => {
    const { origin } = new URL(request.url);
    const basePath = config.basePath ?? "/api/auth";
    const cookie = request.headers.get("cookie");
    const sessionRequest = new Request(`${origin}${basePath}/session`, {
      headers: cookie ? { cookie } : {},
    });
    const response = await route(sessionRequest);
    if (!response.ok) return null;
    // Auth.js answers 200 `{}` — not 401 — when there is no valid session.
    const session = (await response.json()) as Partial<Session> | null;
    if (!session?.user) return null;
    return deletion ? readDeletionStanding(session as Session, deletion, read.allowPending === true) : (session as Session);
  };

  return {
    handler,
    handlers: { GET: handler, POST: handler },
    auth,
    isAdmin: (email) => isAdminEmail(email, getAdminEmails()),
    config,
    ...(deletion ? { accountDeletion: deletion } : {}),
  };
}

/** The host's claims, plus `uid`, the session epoch and (for a fresh-capable provider) the sign-in time. */
function withDeletionClaims(host: SignInClaims | undefined, deletion: AccountDeletion | undefined): SignInClaims | undefined {
  if (!deletion) return host;
  return async (params) => {
    const claims = host ? await host(params) : {};
    // Never a token the revocation check cannot place: no `uid`, resolve it.
    const uid = claims.uid ?? (await deletion.userIdByEmail(params.email));
    return uid ? { ...claims, uid, ...(await deletion.signInClaims(uid, params.provider)) } : claims;
  };
}

/**
 * The revocation check on a session: a token signed in before its person's
 * deletion was scheduled (or cancelled), or whose account was purged, is no
 * session; one whose deletion is pending carries `deletion.purgeAt`. A token
 * with no `uid` claim is placed by its e-mail, never admitted unchecked.
 */
async function withDeletionStanding(session: Session, deletion: AccountDeletion): Promise<Session | null> {
  const claims = (session as Session & { claims?: Record<string, string> }).claims ?? {};
  const uid = claims.uid ?? (session.user?.email ? await deletion.userIdByEmail(session.user.email) : null);
  if (!uid) return session;
  const standing = await deletion.standing(uid, { sv: claims.sv ?? null });
  if (standing.state === "revoked") return null;
  if (standing.state === "pending") return { ...session, deletion: { purgeAt: standing.purgeAt.toISOString() } } as Session;
  return session;
}

/** `auth()`'s answer with deletion on: revoked is none, and pending is none unless asked for. */
async function readDeletionStanding(session: Session, deletion: AccountDeletion, allowPending: boolean): Promise<Session | null> {
  const standing = await withDeletionStanding(session, deletion);
  if (!standing) return null;
  return allowPending || !("deletion" in standing) ? standing : null;
}

/** `GET <basePath>/session`, told the standing: `{}` and the cookie cleared for a revoked token. */
async function answerSessionStanding(response: Response, deletion: AccountDeletion, authUrl: string | undefined): Promise<Response> {
  if (!response.ok) return response;
  const body = (await response.clone().json().catch(() => null)) as Partial<Session> | null;
  if (!body?.user) return response;
  const standing = await withDeletionStanding(body as Session, deletion);
  if (standing === body) return response;
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  if (standing === null) {
    headers.delete("set-cookie");
    const name = sessionCookieNameFor(authUrl);
    // A `__Secure-` cookie is only replaced by one that is itself Secure.
    const secure = name.startsWith("__Secure-") ? "; Secure" : "";
    headers.append("set-cookie", `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`);
    return new Response("{}", { status: 200, headers });
  }
  return new Response(JSON.stringify(standing), { status: 200, headers });
}
