import type { BoxBaseProps } from './Box.base';

/** The background slot each surface paints; the web Box paints `raised`/`sunken` from the host's surfaces instead. */
export const SURFACE_SLOT = { default: 'default', paper: 'paper', raised: 'paper', sunken: 'default' } as const;

export const isSurface = (bg: string): bg is keyof typeof SURFACE_SLOT => bg in SURFACE_SLOT;

/** Whether the box paints a paper of its own, so what it holds reads on that paper and not on what is behind the box. */
export const paintsPaper = ({ bg, tint }: Pick<BoxBaseProps, 'bg' | 'tint'>): boolean =>
  tint === undefined && bg !== undefined && (bg === 'inverse' || bg === 'inverse-opaque' || isSurface(bg));
