/**
 * `scrubUrl` where the runtime's `URL` follows the standard: every browser, a
 * service worker and Node. React Native's does not; its build reads with
 * `./scrub-url.native`.
 *
 * Older browsers follow it with two gaps, and both kept a login or a token.
 * Each is closed for every browser, with no look at the version.
 */
import { scrubAddress } from "./scrub";

/** The scheme and the host at the start of an address, and the query and the fragment at its end. */
const AROUND_THE_PATH = /^[^:]*:(\/\/[^/?#]*)?|[?#].*/g;

/** A `#`, an `@`… that a browser kept in a web host, where the standard refuses it. A blank (`%20`) is let through. */
const KEPT_IN_HOST = /%(?!20)/;

/** A URL with no query string, no fragment and no credentials. Never throws. */
export function scrubUrl(url: string): string {
  return scrubAddress(url, (address) => {
    // The base gives a relative address somewhere to stand.
    const { href, origin, pathname } = new URL(address, "http://localhost");
    if (KEPT_IN_HOST.test(origin)) throw new TypeError("Not an address");
    // In a scheme of an app's own, browsers do not agree on where the host ends
    // and the path starts, and some leave the login in the path. The whole
    // address is the same text in all of them, so the path is cut from it.
    return { origin, pathname: origin === "null" ? href.replace(AROUND_THE_PATH, "") : pathname };
  });
}
