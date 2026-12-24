import type { BoxBaseProps, BoxTint } from './Box.base';
import { isSurface, paintsFill, paintsPaper, paintsWash, SURFACE_SLOT } from './box-paper';
import { alpha, blend } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { surfaceAround } from '../../../tokens/page-around';
import type { UiTheme } from '../../../tokens/theme';

/** How much of the body ink `inverse-opaque` mixes into the paper. */
const INVERSE_OPAQUE_STRENGTH = 0.9;

export function background(theme: UiTheme, bg: NonNullable<BoxBaseProps['bg']>): string {
  if (bg === 'transparent') return 'transparent';
  // The body ink as a solid ground: dark by day, light by night (`Text`'s `ink="inverse"` reads on it).
  if (bg === 'inverse') return theme.palette.text.primary;
  if (bg === 'inverse-opaque') return blend(theme.palette.background.paper, theme.palette.text.primary, INVERSE_OPAQUE_STRENGTH); // Flat on the paper: nothing shows through.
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

/** What the box lays under its content, as `OnPageTheme` takes it: a surface of the page, or a colour of its own. No `fill` where neither is stated. */
export const boxGround = (props: Pick<BoxBaseProps, 'bg' | 'tint'>, theme: UiTheme): { paper: boolean; fill?: string | null } => ({
  paper: paintsPaper(props), fill: 'bg' in props || 'tint' in props ? ownFill(props, theme) : undefined,
});

/** The wash's colour at its alpha, the same string on both renderers: the brand as typed, so a fill that moved does not darken it. */
export function washOf(theme: UiTheme, tint: BoxTint): string {
  return alpha(tint.color === 'text' ? theme.palette.text.primary : tintOf(theme.palette[tint.color]), tint.alpha);
}
