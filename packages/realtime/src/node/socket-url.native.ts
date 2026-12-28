/**
 * `./socket-url.ts` on a phone. React Native's built-in `URL` throws on
 * `protocol` and `host`, so the same answer is read off the string.
 *
 * `""` for a URL that names no `http(s)` origin: there is no page to resolve a
 * relative one against, so there is no gateway to name.
 */
export function socketUrlFor(subscribeUrl: string): string {
  const match = /^(https?):\/\/(?:[^/?#]*@)?([^/?#@]+)/i.exec(subscribeUrl);
  if (!match) return "";
  const [, scheme = "", authority = ""] = match;
  const secure = scheme.toLowerCase() === "https";
  const host = authority.toLowerCase().replace(secure ? /:443$/ : /:80$/, "");
  return `${secure ? "wss:" : "ws:"}//${host}/ws`;
}
