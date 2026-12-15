/** The schemes a link may open; a destination with no scheme is a path in the app. */
const OPENABLE_SCHEMES = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/**
 * Whether `to` may be opened: a relative path, or an `http:`, `https:`,
 * `mailto:` or `tel:` address. Anything else (`javascript:`, `data:`,
 * `file:`, an app's own scheme) is refused by both renderers, so a link built
 * from data can never run script. Browsers ignore control characters and
 * spaces inside a scheme (`java\tscript:`), so they are dropped before it is
 * read.
 */
export function isOpenable(to: string): boolean {
  const compact = [...to].filter((char) => char.charCodeAt(0) > 0x20 && char.charCodeAt(0) !== 0x7f).join('');
  const scheme = /^([a-z][a-z0-9+.-]*:)/i.exec(compact);
  return scheme === null || OPENABLE_SCHEMES.has(scheme[1]!.toLowerCase());
}

/** `noopener noreferrer`, plus whatever the caller's `rel` adds; never fewer. */
export function externalRel(rel: string | undefined): string {
  return [...new Set(['noopener', 'noreferrer', ...(rel ?? '').split(/\s+/).filter(Boolean)])].join(' ');
}
