/**
 * `http` or `https`, two slashes and the first character of a host, then no space.
 * One character is enough: a repeated host class would overlap the rest and make a
 * long refused value slow. No `URL`: React Native's own is partial.
 */
const ABSOLUTE_ADDRESS = /^https?:\/\/[^\s/?#]\S*$/i;

/**
 * `value`, or an error naming the `key` that holds it, when it is not an
 * absolute `http(s)` address.
 *
 * An app on a phone has no page to complete a path against. A `fetch('/api')`
 * there fails inside the network stack, and a link to `/terms` opens nothing,
 * both without a word about the config that asked for it. So the shell refuses
 * the address when it is built, where the host can still read why.
 *
 * The parameter is `unknown` because a host written in JavaScript, or reading an
 * environment variable that is not set, gets past the type with `undefined`.
 */
export function absoluteAddress(key: string, value: unknown): string {
  if (typeof value === 'string' && ABSOLUTE_ADDRESS.test(value)) return value;
  throw new Error(
    `createNativeAppShell: \`${key}\` must be an absolute http(s) address, such as https://example.com/path. ` +
      `Got ${value === undefined ? 'nothing' : JSON.stringify(value)}. ` +
      'An app has no page address to complete a path with.',
  );
}
