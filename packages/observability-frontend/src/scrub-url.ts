/**
 * `scrubUrl` where the runtime's `URL` follows the standard: every browser, a
 * service worker and Node. React Native's does not; its build reads with
 * `./scrub-url.native`.
 */
import { scrubAddress } from "./scrub";

/** A URL with no query string, no fragment and no credentials. Never throws. */
export function scrubUrl(url: string): string {
  // The base gives a relative address somewhere to stand.
  return scrubAddress(url, (address) => new URL(address, "http://localhost"));
}
