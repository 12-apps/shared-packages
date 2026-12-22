/**
 * Fields that hold a live credential of the request being SERVED (FUT-7893).
 *
 * With `sendDefaultPii` off the SDK still copies the incoming headers onto every
 * event, the session cookie included. On a span it masks the cookies whose name
 * looks secret and leaves the others in clear, one attribute per cookie.
 */
const CREDENTIAL_HEADERS = new Set(['cookie', 'set-cookie', 'authorization', 'proxy-authorization']);

const COOKIE_ATTRIBUTE = 'http.request.header.cookie.';

/** Whether this field's value is a credential whole, in any letter case. */
export function holdsCredential(field: string): boolean {
  const name = field.toLowerCase();
  return CREDENTIAL_HEADERS.has(name) || name.startsWith(COOKIE_ATTRIBUTE);
}
