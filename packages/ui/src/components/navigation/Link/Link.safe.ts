/** The schemes an external link may open. */
const EXTERNAL_SCHEMES = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/**
 * Whether a link may open `to`.
 *
 * - In the app (the default), only a path: no scheme at all, since every
 *   scheme leaves the app (`https://other.example`, `http:other.example`,
 *   `javascript:`), and no `//host`, `/\host` or `\\host`, which read as
 *   paths but a browser sends to another site.
 * - `external`, an `http:`, `https:`, `mailto:` or `tel:` address, or one with
 *   no scheme (`//cdn.example/file`). `javascript:`, `data:`, `file:` and an
 *   app's own scheme are refused, so a link built from data never runs script.
 *
 * Browsers ignore control characters and spaces inside an address
 * (`java\tscript:`), so they are dropped before it is read.
 */
export function isOpenable(to: string, { external = false }: { external?: boolean } = {}): boolean {
  const compact = [...to].filter((char) => char.charCodeAt(0) > 0x20 && char.charCodeAt(0) !== 0x7f).join('');
  const scheme = /^([a-z][a-z0-9+.-]*:)/i.exec(compact);
  if (external) return scheme === null || EXTERNAL_SCHEMES.has(scheme[1]!.toLowerCase());
  return scheme === null && !/^[/\\]{2}/.test(compact);
}

/** What an external anchor carries: a new tab that cannot reach back into this page. */
export const EXTERNAL_ANCHOR = { target: '_blank', rel: 'noopener noreferrer' } as const;
