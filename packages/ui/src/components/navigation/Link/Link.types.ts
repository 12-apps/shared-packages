import type { LinkProps as MuiLinkProps } from '@mui/material/Link/index.js';

import type { LinkBaseProps } from './Link.base';

export type { LinkBaseProps, LinkNavigateOptions, LinkPort, LinkUnderline, OpenLinkOptions } from './Link.base';

/** The web `Link`: the shared contract, plus an anchor's own props through MUI's `Link`. */
export type LinkProps = LinkBaseProps & Omit<MuiLinkProps, keyof LinkBaseProps | 'href'>;
