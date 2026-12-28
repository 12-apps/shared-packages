import type { BoxLinkRoute } from './BoxLink.base';
import { useLinkAddress } from '../../navigation/Link/Link.address';
import { targetToPath } from '../../navigation/Link/navigate-target';
import { useHref, useLocation, useNavigate } from '../../navigation/Link/navigation-context';

export interface RouteLink {
  /** The anchor's `href`; none when `to` may not be opened, and then `move` must not be called. */
  readonly href: string | undefined;
  readonly move: () => void;
}

/**
 * The address a path with no pathname of its own names (`?a=1`, `#x`, `.?`),
 * for a host that binds no `useHref`: it hands such a path back as it was
 * given, and a browser reads `.` as the parent folder and keeps the query of
 * `#x`. A bound `useHref` never returns the path unchanged for one of these.
 */
function onCurrentPath(path: string, pathname: string): string {
  const own = /^\.?(?:$|[?#])/.test(path);
  if (!own) return path;
  const rest = path.replace(/^\./, () => '');
  return `${pathname}${rest === '?' ? '' : rest}`;
}

/** Where a link to `to` points and how it moves, for both renderers: as react-router's `Link` does. */
export function useRouteLink({ to, replace, state }: Pick<BoxLinkRoute, 'to' | 'replace' | 'state'>): RouteLink {
  const path = typeof to === 'string' ? to : targetToPath(to);
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const bound = useLinkAddress(path, { external: false, disabled: false }).href;
  const current = useHref(`${pathname}${search}${hash}`);
  const href = bound === path ? onCurrentPath(path, pathname) : bound;
  return { href, move: () => navigate(path, { replace: replace ?? href === current, state }) };
}
