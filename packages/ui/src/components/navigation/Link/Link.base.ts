import type { ReactNode } from 'react';

/** How a link's text is underlined. */
export type LinkUnderline = 'hover' | 'always' | 'none';

/** How the host moves inside the app; `replace` swaps the current history entry. */
export interface LinkNavigateOptions {
  replace: boolean;
}

/**
 * The host's router, given to this package through `LinkPortProvider`.
 *
 * The package never imports a router: a web app passes its router's navigate
 * (react-router, TanStack Router, a hash router), a React Native app its
 * navigator's, an Electron shell its own way of opening an outside address.
 */
export interface LinkPort {
  /** Go to an in-app path. */
  navigate: (to: string, options: LinkNavigateOptions) => void;
  /** The address an in-app path is served at on the web (a basename, a hash). Defaults to the path. */
  href?: (to: string) => string;
  /** Open an address outside the app. Defaults to a new tab on the web and the OS handler on native. */
  openExternal?: (url: string) => void;
}

/** What opening a destination needs to know besides the destination. */
export interface OpenLinkOptions {
  /** An address outside the app: it opens away from the app, never through `navigate`. */
  external?: boolean;
  /** Swap the current history entry instead of pushing one. */
  replace?: boolean;
}

/** The props both renderers take. */
export interface LinkBaseProps extends OpenLinkOptions {
  /** The in-app path, or the outside address when `external`. */
  to: string;
  children?: ReactNode;
  /** Defaults to `hover`. */
  underline?: LinkUnderline;
  /** Root test id. */
  dataTestId?: string;
}
