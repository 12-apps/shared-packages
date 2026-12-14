import MuiLink from '@mui/material/Link/index.js';
import * as React from 'react';

import { useLinkPort } from './Link.port';
import type { LinkProps } from './Link.types';

const modified = (event: React.MouseEvent): boolean =>
  event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey;

/**
 * A link that moves through the host's router. It renders a real anchor with
 * the real address, so a middle click, a modified click and "copy link" keep
 * working; a plain click goes through `LinkPortProvider`'s `navigate` instead
 * of reloading the page. `external` opens an outside address in a new tab, or
 * through the host's `openExternal` when it has one (an Electron shell).
 */
export const Link = React.forwardRef<HTMLAnchorElement, LinkProps>(function Link(
  { to, external = false, replace = false, underline = 'hover', dataTestId, onClick, children, ...rest },
  ref,
) {
  const port = useLinkPort();
  const href = external ? to : (port?.href?.(to) ?? to);

  const handle = (event: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || modified(event)) return;
    if (external) {
      if (!port?.openExternal) return;
      event.preventDefault();
      port.openExternal(to);
      return;
    }
    if (!port) return;
    event.preventDefault();
    port.navigate(to, { replace });
  };

  return (
    <MuiLink
      ref={ref}
      href={href}
      underline={underline}
      onClick={handle}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
      data-testid={dataTestId}
      {...rest}
    >
      {children}
    </MuiLink>
  );
});

Link.displayName = 'Link';
