import type { BoxBaseProps } from './Box.base';

/** The background slot each surface paints; the web Box paints `raised`/`sunken` from the host's surfaces instead. */
export const SURFACE_SLOT = { default: 'default', paper: 'paper', raised: 'paper', sunken: 'default' } as const;

export const isSurface = (bg: string): bg is keyof typeof SURFACE_SLOT => bg in SURFACE_SLOT;

/** Whether the box paints a paper of its own, so what it holds reads on that paper and not on what is behind the box. */
export const paintsPaper = ({ bg, tint }: Pick<BoxBaseProps, 'bg' | 'tint'>): boolean =>
  tint === undefined && bg !== undefined && (bg === 'inverse' || bg === 'inverse-opaque' || isSurface(bg));

/** Backgrounds that are no palette role: a surface, a wash or an ink ground. */
const NO_ROLE: ReadonlySet<string> = new Set(['transparent', 'selected', 'hover', 'inverse', 'inverse-opaque']);

/** The palette role the box is filled with; null while it is filled with none, and nothing at all where no `bg` is stated. */
export const paintedRole = (props: Pick<BoxBaseProps, 'bg' | 'tint'>): string | null | undefined => {
  if (!('bg' in props)) return undefined;
  const { bg, tint } = props;
  return tint !== undefined || bg === undefined || NO_ROLE.has(bg) || isSurface(bg) ? null : bg;
};
