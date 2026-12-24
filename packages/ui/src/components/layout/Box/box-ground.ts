import type { BoxBaseProps, BoxTint } from './Box.base';
import { isSurface, paintsFill, paintsPaper, paintsWash, SURFACE_SLOT } from './box-paper';
import { alpha, blend } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { pageAround, surfaceAround } from '../../../tokens/page-around';
import type { UiTheme } from '../../../tokens/theme';

/** How much of the body ink `inverse-opaque` mixes into the paper. */
const INVERSE_OPAQUE_STRENGTH = 0.9;

/** The body ink a box lays as a ground: the page's, for the ink a filled surface hands down is no ground, and its content is judged on this one. */
const bodyInk = (theme: UiTheme): string => (pageAround(theme) ?? theme).palette.text.primary;

export function background(theme: UiTheme, bg: NonNullable<BoxBaseProps['bg']>): string {
  if (bg === 'transparent') return 'transparent';
  // The body ink as a solid ground: dark by day, light by night (`Text`'s `ink="inverse"` reads on it).
  if (bg === 'inverse') return bodyInk(theme);
  if (bg === 'inverse-opaque') return blend(theme.palette.background.paper, bodyInk(theme), INVERSE_OPAQUE_STRENGTH); // Flat on the paper: nothing shows through.
  // The theme's own action grounds, not a tint that approximates them.
  if (bg === 'selected' || bg === 'hover') return theme.palette.action[bg];
  if (isSurface(bg)) return theme.palette.background[SURFACE_SLOT[bg]];
  return tintOf(theme.palette[bg]); // A surface, not a control: as typed, and what it holds is drawn on that.
}

/** The colour of its own the box lays under its content, or none. */
const ownFill = (props: Pick<BoxBaseProps, 'bg' | 'tint'>, theme: UiTheme): string | null => {
  if (paintsWash(props) && !surfaceAround(theme)) return null;
  if (props.tint) return washOf(theme, props.tint);
  return props.bg !== undefined && (paintsFill(props) || paintsWash(props)) ? background(theme, props.bg) : null;
};

/** The wash the box lays on the page itself, which only what calculates its own colour (a quiet Button) is held on. */
const pageWash = ({ bg, tint }: Pick<BoxBaseProps, 'bg' | 'tint'>, theme: UiTheme): string | undefined => {
  if (!paintsWash({ bg, tint }) || surfaceAround(theme)) return undefined;
  return tint ? washOf(theme, tint) : bg && background(theme, bg);
};

/** What the box lays under its content, as `OnPageTheme` takes it: a surface of the page, or a colour of its own. No `fill` where neither is stated. */
export const boxGround = (props: Pick<BoxBaseProps, 'bg' | 'tint'>, theme: UiTheme): { paper: boolean; fill?: string | null; wash?: string } => ({
  paper: paintsPaper(props), fill: 'bg' in props || 'tint' in props ? ownFill(props, theme) : undefined, wash: pageWash(props, theme),
});

/** The wash's colour at its alpha, the same string on both renderers: the brand as typed, so a fill that moved does not darken it. */
export function washOf(theme: UiTheme, tint: BoxTint): string {
  return alpha(tint.color === 'text' ? bodyInk(theme) : tintOf(theme.palette[tint.color]), tint.alpha);
}
