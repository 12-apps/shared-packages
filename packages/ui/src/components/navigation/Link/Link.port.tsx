import { createContext, useContext, type ReactElement, type ReactNode } from 'react';

import type { LinkPort } from './Link.base';

const LinkPortContext = createContext<LinkPort | null>(null);

/** Gives every `Link` below it the host's router. Without one, a link is a plain address. */
export function LinkPortProvider({ port, children }: { port: LinkPort; children?: ReactNode }): ReactElement {
  return <LinkPortContext.Provider value={port}>{children}</LinkPortContext.Provider>;
}

/** The host's router, or null when no `LinkPortProvider` is above. */
export function useLinkPort(): LinkPort | null {
  return useContext(LinkPortContext);
}
