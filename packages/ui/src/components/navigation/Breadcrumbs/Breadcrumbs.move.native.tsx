import * as React from 'react';

import type { BreadcrumbItem, BreadcrumbPressEvent } from './Breadcrumbs.types.native';
import { isRouterClick } from '../Link/Link.helpers';
import { isOpenable } from '../Link/Link.safe';
import { useHref } from '../Link/navigation-context';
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
  /** Whether anything inside has somewhere to go. */
  needed: boolean;
  /** The in-app path whose bound address the child draws, when it draws one. */
  path?: string;
  children: (move: Move | undefined, href: string | undefined) => React.ReactNode;
}

function BoundMove({ path, children }: Omit<MoveScopeProps, 'needed'>): React.JSX.Element {
  const move = useMove();
  const bound = useHref(path ?? '/');
  return <>{children(move, path === undefined ? undefined : bound)}</>;
}

/**
 * Hands its child the way to move. It reads the host's `NavigationProvider`
 * only when something inside has a target, so a trail that moves by `onClick`
 * alone needs no provider.
 */
export function MoveScope({ needed, path, children }: MoveScopeProps): React.JSX.Element {
  return needed ? <BoundMove path={path}>{children}</BoundMove> : <>{children(undefined, undefined)}</>;
}

/**
 * One press of a crumb: its `onClick`, then the move, unless the handler
 * cancelled it or the click is the browser's (a new tab, under react-native-web).
 */
export function pressCrumb(
  item: BreadcrumbItem,
  event: BreadcrumbPressEvent,
  { target, move }: { target: CrumbTarget | undefined; move: Move | undefined },
): void {
  item.onClick?.(event);
  if (target === undefined || move === undefined || !isRouterClick(event)) return;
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
