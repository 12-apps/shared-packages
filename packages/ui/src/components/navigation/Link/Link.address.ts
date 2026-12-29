import { isOpenable } from './Link.safe';
import { useHrefOf, useLinkBinding } from './navigation-context';

export interface LinkAddress {
  /** Nothing moves: the link is disabled, or `isOpenable` refuses its `to`. */
  readonly inert: boolean;
  /** The anchor's `href`: the bound one for a path, `to` itself when external, none when inert. */
  readonly href: string | undefined;
}

interface LinkAim {
  external: boolean;
  disabled: boolean;
  /** `false`: with no provider above, a path is its own `href` instead of an error. */
  needsRouter?: boolean;
}

/**
 * Where a link points, shared by both renderers. Only an in-app path is the
 * router's to resolve; `useHref` still runs on every render, as a hook must.
 */
export function useLinkAddress(to: string, { external, disabled, needsRouter = true }: LinkAim): LinkAddress {
  const openable = isOpenable(to, { external });
  const bound = useHrefOf(useLinkBinding('useHref', needsRouter), openable && !external ? to : '/');
  const inert = disabled || !openable;
  return { inert, href: inert ? undefined : external ? to : bound };
}
