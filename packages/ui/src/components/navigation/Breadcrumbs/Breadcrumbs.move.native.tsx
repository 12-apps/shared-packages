import * as React from 'react';

import type { BreadcrumbItem, BreadcrumbPressEvent } from './Breadcrumbs.types.native';
import { isRouterClick } from '../Link/Link.helpers';
import { isOpenable } from '../Link/Link.safe';
import { useHrefOf, useLinkBinding } from '../Link/navigation-context';
import { useMove, type Move } from '../Link/useMove.native';

/** Where a crumb goes: a path of the app, or an address outside it. */
export interface CrumbTarget {
  readonly to: string;
  readonly external: boolean;
}

/**
 * The move an item's `href` asks for. None without one, for the web's `#`
 * placeholder, and for an address a link may not open (`javascript:`).
 */
export function crumbTarget(href: string | undefined): CrumbTarget | undefined {
  if (href === undefined || href === '' || href === '#') return undefined;
  if (isOpenable(href)) return { to: href, external: false };
  return isOpenable(href, { external: true }) ? { to: href, external: true } : undefined;
}

interface MoveScopeProps {
  /** Where the crumb goes; `undefined` for one with no move of its own. */
  target: CrumbTarget | undefined;
  children: (move: Move | undefined, href: string | undefined) => React.ReactNode;
}

function BoundMove({ target: { to, external }, children }: MoveScopeProps & { target: CrumbTarget }): React.JSX.Element {
  const move = useMove({ external });
  const bound = useHrefOf(useLinkBinding('useHref', { external }), to);
  return <>{children(move, bound)}</>;
}

/**
 * Hands a crumb the way to move and the address it draws. It reads the host's
 * `NavigationProvider` only for a crumb that has a target, so a trail that
 * moves by `onClick` alone needs no provider. Whoever mounts it is keyed by
 * whether the target is external (`linkKey`), as the router's hooks run only
 * for a path of the app.
 */
export function MoveScope({ target, children }: MoveScopeProps): React.JSX.Element {
  return target ? <BoundMove target={target}>{children}</BoundMove> : <>{children(undefined, undefined)}</>;
}

/**
 * One press of a crumb: its `onClick`, then the move, unless the handler
 * cancelled it or the click is the browser's (a new tab, under react-native-web).
 */
export function pressCrumb(
  item: BreadcrumbItem,
  event: BreadcrumbPressEvent,
  { target, move }: { target: CrumbTarget | undefined; move: Move | null | undefined },
): void {
  item.onClick?.(event);
  if (target === undefined || !move || !isRouterClick(event)) return;
  event.preventDefault();
  move(target.to, target.external);
}

/** The event a hidden crumb's `onClick` receives: the menu hands its items none. */
export function menuPressEvent(): BreadcrumbPressEvent {
  let prevented = false;
  return {
    get defaultPrevented() {
      return prevented;
    },
    preventDefault() {
      prevented = true;
    },
  };
}
