import type { NavigateTarget } from './Link.base';

/** The path string for "the current path, with no query and no hash": an empty string would name the route instead. */
const CURRENT_PATH = '?';

/**
 * The path string a `NavigateTarget` spells, so a host's `navigate` and
 * `useHref` only ever take a string. It lands where react-router's own object
 * form does:
 *
 * - a `search` with no `?` and a `hash` with no `#` gain it, and an empty one
 *   (or the bare sign) is dropped;
 * - with no `pathname` the result has none, so the move stays on the current
 *   path; when nothing is left it is `?`, never an empty string;
 * - an empty `pathname` is the current route (`.`), not the current path;
 * - a `?` or `#` in the pathname, or a `#` in the search, throws: joined, they
 *   would name another address.
 *
 * Internal to the navigation pieces: not exported from the entry.
 */
export function targetToPath({ pathname, search, hash }: NavigateTarget): string {
  refuse('pathname', pathname, ['?', '#']);
  refuse('search', search, ['#']);
  const path = pathname === '' ? '.' : (pathname ?? '');
  return `${path}${withSign('?', search)}${withSign('#', hash)}` || CURRENT_PATH;
}

function withSign(sign: '?' | '#', part: string | undefined): string {
  if (!part || part === sign) return '';
  return part.startsWith(sign) ? part : `${sign}${part}`;
}

function refuse(field: 'pathname' | 'search', value: string | undefined, signs: readonly string[]): void {
  const sign = signs.find((candidate) => value?.includes(candidate));
  if (sign !== undefined) {
    throw new Error(
      `@12-apps/ui navigation: "${sign}" cannot be in a target's ${field}; give it in the ${sign === '?' ? 'search' : 'hash'} field.`,
    );
  }
}
