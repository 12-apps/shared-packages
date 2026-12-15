import MuiLink from '@mui/material/Link/index.js';
import * as React from 'react';

import { useLinkPort } from './Link.port';
import { externalRel, isOpenable } from './Link.safe';
import type { LinkPort, LinkProps } from './Link.types';

const modified = (event: React.MouseEvent): boolean =>
  event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey;

/** The anchor's address and window: none for a refused scheme, a new tab that keeps `noopener noreferrer` when external. */
function anchorProps({ to, external, openable, port, rel }: { to: string; external: boolean; openable: boolean; port: LinkPort | null; rel?: string }) {
  if (!openable) return { rel };
  if (external) return { href: to, target: '_blank', rel: externalRel(rel) };
  return { href: port?.href?.(to) ?? to, rel };
}

interface Follow {
  to: string;
  external: boolean;
  replace: boolean;
  openable: boolean;
  port: LinkPort | null;
}

/**
 * What a click does: a refused scheme goes nowhere; a modified click, or one
 * with no host to take it, is the browser's; otherwise the host router (or,
 * external, the host opener) takes it instead of a page load.
 */
function follow(event: React.MouseEvent<HTMLAnchorElement>, { to, external, replace, openable, port }: Follow): void {
  if (!openable) {
    event.preventDefault();
    return;
  }
  if (event.defaultPrevented || modified(event)) return;
  // Called ON the port, never detached from it: a host's method may read `this`.
  const take = !port ? undefined : external ? (port.openExternal ? () => port.openExternal!(to) : undefined) : () => port.navigate(to, { replace });
  if (take === undefined) return;
  event.preventDefault();
  take();
}

/**
 * A link that moves through the host's router. It renders a real anchor with
 * the real address, so a middle click, a modified click and "copy link" keep
 * working; a plain click goes through `LinkPortProvider`'s `navigate` instead
 * of reloading the page. `external` opens an outside address in a new tab, or
 * through the host's `openExternal` when it has one (an Electron shell).
 * Only a relative path or an `http:`, `https:`, `mailto:` or `tel:` address
 * opens (`isOpenable`); any other scheme renders an inert link.
 */
export const Link = React.forwardRef<HTMLAnchorElement, LinkProps>(function Link(
  { to, external = false, replace = false, underline = 'hover', dataTestId, onClick, rel, children, ...rest },
  ref,
) {
  const port = useLinkPort();
  const openable = isOpenable(to, { external });

  const handle = (event: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    follow(event, { to, external, replace, openable, port });
  };

  return (
    <MuiLink
      ref={ref}
      {...anchorProps({ to, external, openable, port, rel })}
      underline={underline}
      onClick={handle}
      data-testid={dataTestId}
      {...rest}
    >
      {children}
    </MuiLink>
  );
});

Link.displayName = 'Link';
