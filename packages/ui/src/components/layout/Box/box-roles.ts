import type { SxProps, Theme } from '@mui/material/styles/index.js';

import type { BoxBaseProps } from './Box.base';
import { layersOf } from './box-colors';
import { BOX_TRANSITION } from './Box.metrics';
import { BOX_BG_FADE, shadowOf } from './box-look';
import { glassOf, paneOf } from '../../../tokens/glass';
import { shadowInk } from '../../../tokens/ink';
import { roleGradient } from '../../../tokens/role-paint';
import { softSignal, surfaces, type SoftSignal } from '../../../tokens/surfaces';
import type { UiTheme } from '../../../tokens/theme';

/**
 * WHAT ONLY THE HOST'S MUI THEME CAN ANSWER, for the web `Box`: the soft
 * ground a host states (`theme.uiSoftSignal`), the edge it states for a card
 * on its sunken ground (`theme.uiSurfaces.borderOnSunken`), the black of its
 * shadows (`palette.common.black`), and the fading ground and the named
 * transition, which are CSS's alone. `box-colors.ts` resolves the defaults for
 * both renderers; these are written after it, so a host's value wins.
 */

/** Motion only for a reader who has not asked for less: with less, the end state is drawn at once. */
export const MOTION = '@media (prefers-reduced-motion: no-preference)';

/** A soft ground as `softSignal` answers it (`danger` is the theme's `error`); a `tint` still wins, as over every `bg`. */
function softGroundSx({ bg, tint }: BoxBaseProps, theme: Theme) {
  const signal = tint === undefined && bg?.startsWith('soft-') && bg.slice(5).replace('danger', 'error');
  return signal && { backgroundColor: softSignal(theme, signal as SoftSignal) };
}

/** `borderColor="on-sunken"` under `bordered`: the host's edge, the divider when it states none. */
const onSunkenSx = ({ bordered, borderColor }: BoxBaseProps, theme: Theme) =>
  bordered && borderColor === 'on-sunken' && { borderColor: surfaces(theme).borderOnSunken };

/** `transition`: the named properties, eased over one duration. */
function transitionSx(transition: BoxBaseProps['transition']) {
  const { durationMs, properties } = BOX_TRANSITION;
  return transition && { [MOTION]: { transition: properties[transition].map((property) => `${property} ${durationMs}ms ease`).join(', ') } };
}

/** `shadow` in the host's own black, or its body ink. */
export const shadowCssOf = (props: Pick<BoxBaseProps, 'shadow' | 'shadowColor'>, theme: Theme): string | undefined =>
  shadowOf(props, theme, (strength) => shadowInk(theme, strength));

/** The shadow as a rule of its own: `none` is written too, where a box with no `shadow` writes nothing. */
export function shadowSx(props: Pick<BoxBaseProps, 'shadow' | 'shadowColor'>, theme: Theme): SxProps<Theme>[] {
  return props.shadow === undefined ? [] : [{ boxShadow: shadowCssOf(props, theme) ?? 'none' }];
}

/** `raised` and `sunken` as the host's named surfaces, which only the MUI theme carries. */
export const surfaceOf = (bg: BoxBaseProps['bg'], theme: Theme): string | false => (bg === 'raised' || bg === 'sunken') && surfaces(theme)[bg];

/** The grounds `bgFade` fades: the host's surfaces, each one opaque colour. */
function fadingGround({ bg, tint }: BoxBaseProps, theme: Theme): string | false {
  if (tint !== undefined) return false;
  return bg === 'default' || bg === 'paper' ? theme.palette.background[bg] : surfaceOf(bg, theme);
}

/** `bgFade`: the ground as a gradient, over no flat colour, which would show through its clear top. */
function fadeSx(props: BoxBaseProps, theme: Theme) {
  const ground = props.bgFade && fadingGround(props, theme);
  if (!ground) return undefined;
  const { from, middle, middleAt, solidAt } = BOX_BG_FADE;
  const stops = [glassOf(paneOf(ground, from)), `${glassOf(paneOf(ground, middle))} ${middleAt}`, `${ground} ${solidAt}`];
  // From the border's outer edge: sized to the padding box, the image would repeat
  // under the border, its solid end along the top edge and its clear end along the bottom one.
  return { backgroundColor: 'transparent', backgroundImage: roleGradient(180, ...stops), backgroundOrigin: 'border-box' };
}

/** A fill over its `ground`, as two layers: a fill in a colour only the browser reads is laid over it too. */
export function groundSx(props: BoxBaseProps, theme: UiTheme) {
  const layers = layersOf(theme, props);
  return layers !== undefined && { backgroundColor: layers.ground, backgroundImage: roleGradient(180, layers.fill, layers.fill) };
}

export const roleSx = (props: BoxBaseProps, theme: Theme) =>
  [softGroundSx(props, theme), onSunkenSx(props, theme), transitionSx(props.transition), ...shadowSx(props, theme), fadeSx(props, theme)];
