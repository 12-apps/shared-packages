/**
 * Where the default link points: the only part of it that differs by platform.
 * A value, never a drawing. Metro takes `link-target.native.ts` beside it.
 */

/** A browser follows the address itself, with no router needed. */
export const linkTarget = (path: string): { href: string } => ({ href: path });
