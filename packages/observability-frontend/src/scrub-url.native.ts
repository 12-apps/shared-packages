/**
 * `scrubUrl` for React Native, whose own `URL` class leaves a query or a
 * password in what it calls the origin and the path. `./bare-address` cuts the
 * text itself.
 *
 * The native modules import this file BY ITS FULL NAME. Metro would pick it for
 * `./scrub-url` too, but a tool that takes the `react-native` export and knows
 * no platform extension would silently get the browser's reading.
 */
import { bareAddress } from "./bare-address";
import { scrubAddress } from "./scrub";

/** A URL with no query string, no fragment and no credentials. Never throws. */
export function scrubUrl(url: string): string {
  return scrubAddress(url, (address) => {
    const { origin, path } = bareAddress(address);
    return { origin, pathname: path };
  });
}
