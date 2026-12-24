import type { BoxBaseProps } from './Box.base';

/** The background slot each surface paints; the web Box paints `raised`/`sunken` from the host's surfaces instead. */
export const SURFACE_SLOT = { default: 'default', paper: 'paper', raised: 'paper', sunken: 'default' } as const;

export const isSurface = (bg: string): bg is keyof typeof SURFACE_SLOT => bg in SURFACE_SLOT;

/** Whether the box paints a surface of the page, so what it holds reads on that and not on what is behind the box. */
export const paintsPaper = ({ bg, tint }: Pick<BoxBaseProps, 'bg' | 'tint'>): boolean => tint === undefined && bg !== undefined && isSurface(bg);

/** Backgrounds that let what is behind the box through: its content is drawn as it is around the box. */
const SEEN_THROUGH: ReadonlySet<string> = new Set(['transparent', 'selected', 'hover']);

/** Whether the box fills itself with a colour that is no surface: a palette role, or the page's ink. */
export const paintsFill = ({ bg, tint }: Pick<BoxBaseProps, 'bg' | 'tint'>): boolean => tint === undefined && bg !== undefined && !isSurface(bg) && !SEEN_THROUGH.has(bg);
