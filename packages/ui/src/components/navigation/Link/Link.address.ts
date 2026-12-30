import { isOpenable } from './Link.safe';
import { useHrefOf, useLinkBinding, type LinkAim } from './navigation-context';

export interface LinkAddress {
  /** Nothing moves: the link is disabled, or `isOpenable` refuses its `to`. */
  readonly inert: boolean;
  /** The anchor's `href`: the bound one for a path, `to` itself when external, none when inert. */
  readonly href: string | undefined;
}

/**
 * Where a link points, shared by both renderers. Only an in-app path is the
 * router's to resolve: its `useHref` runs on every render of an in-app link, a
 * refused or disabled one included, and never for an `external` one.
 */
export function useLinkAddress(to: string, { external = false, disabled, needsRouter }: LinkAim & { disabled: boolean }): LinkAddress {
  const openable = isOpenable(to, { external });
  const bound = useHrefOf(useLinkBinding('useHref', { external, needsRouter }), openable ? to : '/');
  const inert = disabled || !openable;
  return { inert, href: inert ? undefined : external ? to : bound };
}
