import type { NavigateTarget } from '../../navigation/Link/Link.base';

/** When a link's text is underlined. */
export type BoxLinkUnderline = 'none' | 'hover' | 'always' | 'soft';

/** What both kinds of link take. */
export interface BoxLinkLook {
  /**
   * The line under the link's text. `hover` draws it under a pointer alone, and
   * never on native, as `Link`. `soft` draws it always, in the brand's colour
   * let through at 40%, lighter than the words; under a pointer it takes their
   * ink. Left out, the platform's own: the browser
   * underlines a link, native does not.
   */
  underline?: BoxLinkUnderline;
}

/** A link to a screen of the host, through its router (`NavigationProvider`). */
export interface BoxLinkRoute {
  /**
   * A path in the app, or its parts. With no `pathname` the link stays on the
   * current path. An address outside the app (a scheme, `//host`) renders the
   * anchor inert, with no `href`: `href` is for those.
   */
  to: string | NavigateTarget;
  /** Replace the current entry instead of pushing one. Left out, only a link to the current address replaces it. */
  replace?: boolean;
  /** Host state carried with the move. */
  state?: unknown;
  href?: never;
}

/** A plain link: the browser's own, or the OS's on a device. No router and no provider. */
export interface BoxLinkAddress {
  /** Any address, as it is written. `undefined` is an anchor that goes nowhere. */
  href: string | undefined;
  to?: never;
  replace?: never;
  state?: never;
}
