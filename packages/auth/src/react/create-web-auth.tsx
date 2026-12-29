import type { WebAccountDeletion, WebAccountDeletionConfig } from "./account-deletion";
import { lazyAccountDeletion } from "./account-deletion/lazy";
import {
  createSessionAuth,
  perCallFetch,
  type SessionAuth,
  type SessionAuthConfig,
} from "./session-auth";

export { sameOriginCallbackUrl } from "./sign-in-handoff";
export type { Session, SessionContextValue, SessionStatus, SessionUser } from "./session-auth";

/**
 * The browser half of `@12-apps/auth`, as one factory taking one config object.
 *
 * A SPA renders outside the framework Auth.js ships helpers for, so it drives
 * the HTTP endpoints directly. That is not much code, but it is code every app
 * was writing again — and two details in it are the kind that are only found in
 * production:
 *
 * - **Sign-in is a CSRF-protected POST, not a link.** Auth.js v5 answers a GET
 *   to `signin/:provider` with an `UnknownAction` → `302 ?error=Configuration`,
 *   which surfaces in the UI as "the provider did not respond". The token has to
 *   be fetched and a hidden form submitted, so the browser performs a top-level
 *   navigation that follows the 302 to the provider's authorize URL.
 * - **The callback URL has to be same-origin.** Browsers resolve `//host` — and
 *   its `/\\host` backslash variant — as a protocol-relative EXTERNAL URL, so a
 *   naive `startsWith("/")` check is an open redirect.
 *
 * Pairs with `createApiAuth`: same package, same base path, one config object
 * each.
 */

/** `openSignIn` and `forgetSignIn` stay out: these screens are the web's, with the form POST and the cookie. */
export interface WebAuthConfig extends Omit<SessionAuthConfig, "openSignIn" | "forgetSignIn"> {
  /** Deleting one's own account: the page and the pending screen, on this session (`./account-deletion`). */
  accountDeletion?: WebAccountDeletionConfig;
}

export interface WebAuth extends SessionAuth {
  /** Present when `accountDeletion` was configured. */
  accountDeletion?: WebAccountDeletion;
}

/** Build the browser auth surface. One call, one config object. */
export function createWebAuth(config: WebAuthConfig = {}): WebAuth {
  const { SessionProvider, useSession } = createSessionAuth(config);
  if (!config.accountDeletion) return { SessionProvider, useSession };
  const deletion = { fetchImpl: perCallFetch(config.fetchImpl), ...config.accountDeletion };
  return {
    SessionProvider,
    useSession,
    accountDeletion: lazyAccountDeletion(deletion, { useSession }),
  };
}
