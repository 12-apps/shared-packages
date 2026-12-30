/**
 * Rewrite the claims of a session that is already signed in, without a sign-in.
 *
 * Auth.js re-encodes the cookie only on its own `/session` endpoint, and `auth()`
 * drops that `Set-Cookie`. A host that keeps a short-lived value in the token (see
 * `../sign-in-claims`) needs the same cookie with that value replaced, on whatever
 * response it is answering. This is that, and nothing more:
 *
 *  - the identity, the login id and every other field are copied from the token the
 *    request carried, so this can never sign anybody in, nor turn a revoked session
 *    into a fresh one: whatever the host checks a token against still fails;
 *  - the EXPIRY is copied too. The login ends when it would have ended;
 *  - a cookie that does not decrypt, or has expired, gets no answer.
 *
 * Whether the session still stands is the host's question, asked before the call.
 */

import { decode, encode, type JWT } from '@auth/core/jwt';

import { tokenClaims } from '../sign-in-claims';
import { parseCookieHeader } from './auth-cookies';
import { sessionCookieLine, sessionCookieName, type SessionTokenConfig } from './session-token';

/** What a reissue needs of {@link SessionTokenConfig}: the lifetime is the token's own. */
export type ReissueSessionConfig = Pick<SessionTokenConfig, 'secret' | 'baseUrl'>;

/** Auth.js's own split: a 4096-byte cookie, less 160 for its name and attributes. */
const CHUNK_SIZE = 4096 - 160;

/** The session cookies the request sent, `<name>` or `<name>.<n>`, in chunk order. */
function sentSessionCookies(name: string, header: string | null): { name: string; value: string }[] {
  const index = (cookie: string): number =>
    cookie === name ? 0 : Number(cookie.slice(name.length + 1));
  return Object.entries(parseCookieHeader(header))
    .filter(([cookie]) => cookie === name || (cookie.startsWith(`${name}.`) && /^\d+$/.test(cookie.slice(name.length + 1))))
    .map(([cookie, value]) => ({ name: cookie, value }))
    .sort((a, b) => index(a.name) - index(b.name));
}

async function readToken(config: ReissueSessionConfig, value: string): Promise<JWT | null> {
  try {
    return await decode({ token: value, secret: config.secret, salt: sessionCookieName(config) });
  } catch {
    // Not ours, tampered with, or expired: there is no session to rewrite.
    return null;
  }
}

/** One cookie, or Auth.js's numbered chunks when the value does not fit in one. */
function named(name: string, value: string): { name: string; value: string }[] {
  if (value.length <= CHUNK_SIZE) return [{ name, value }];
  const chunks: { name: string; value: string }[] = [];
  for (let at = 0; at < value.length; at += CHUNK_SIZE) {
    chunks.push({ name: `${name}.${chunks.length}`, value: value.slice(at, at + CHUNK_SIZE) });
  }
  return chunks;
}

/**
 * The `Set-Cookie` lines that replace `claims` in the session `request` carries,
 * keeping every claim not named. Append each line to the response as its own header.
 *
 * Empty when the request has no readable session cookie: the caller then sends
 * nothing, and the browser keeps what it has.
 */
export async function reissueSessionCookie(
  config: ReissueSessionConfig,
  request: Pick<Request, 'headers'>,
  claims: Readonly<Record<string, string>>,
): Promise<string[]> {
  const name = sessionCookieName(config);
  const sent = sentSessionCookies(name, request.headers.get('cookie'));
  if (sent.length === 0 || !config.secret) return [];

  const token = await readToken(config, sent.map((cookie) => cookie.value).join(''));
  if (!token || typeof token.exp !== 'number') return [];

  // Counted from the NEXT second: `encode` reads the clock again, and a second
  // passing in between must not push the expiry later at every reissue.
  const maxAgeSeconds = token.exp - Math.floor(Date.now() / 1000) - 1;
  if (maxAgeSeconds <= 0) return [];

  const value = await encode({
    secret: config.secret,
    salt: name,
    maxAge: maxAgeSeconds,
    token: { ...token, claims: { ...tokenClaims(token.claims), ...claims } },
  });

  const written = named(name, value);
  const kept = new Set(written.map((cookie) => cookie.name));
  return [
    // A leftover from the other shape would be joined into the new value.
    ...sent
      .filter((cookie) => !kept.has(cookie.name))
      .map((cookie) => sessionCookieLine({ ...config, maxAgeSeconds: 0 }, cookie.name, '')),
    ...written.map((cookie) => sessionCookieLine({ ...config, maxAgeSeconds }, cookie.name, cookie.value)),
  ];
}
