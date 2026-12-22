/**
 * Where the gateway listens, derived from the subscribe URL.
 *
 * A browser reads this off `location`; a process has none, and guessing from
 * the environment would be worse than deriving it from the one URL the caller
 * has already given us. Same origin, `/ws` — the reverse-proxy arrangement the
 * browser default assumes, so both wires agree about where the gateway is.
 *
 * A host whose gateway lives elsewhere names it through `transport.socketUrl`,
 * which takes precedence and is what this defaults.
 */
export function socketUrlFor(subscribeUrl: string): string {
  const url = new URL(subscribeUrl);
  return `${url.protocol === "https:" ? "wss:" : "ws:"}//${url.host}/ws`;
}
