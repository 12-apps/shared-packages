import { BOX_SHADOW } from './Box.metrics';
import { drop, shadowListCss } from '../../../tokens/shadow';

/**
 * HOW A BOX IS LIT, FADED AND POINTED AT: the look props that are a closed set
 * of names, with the numbers behind each name, once for both renderers.
 */

/**
 * The shadow under a box, straight down, in the theme's black: `xs` a card that
 * barely lifts, `sm` a control over a photo, and one larger lift at four
 * strengths, `md-faint`, `md-soft`, `md` and `md-strong`, with `md-tight`, as high
 * and closer to the edge, for a small disc or a pill.
 */
export type BoxShadow = keyof typeof BOX_SHADOW;

/** A shadow step as both renderers write it, its ink given by the caller at the step's strength. */
export function shadowOf(step: BoxShadow, inkAt: (strength: number) => string): string {
  const { y, blur, strength } = BOX_SHADOW[step];
  return shadowListCss(drop(y, blur, inkAt(strength)));
}

/** `bgFade`: how much of the ground is there at the top, at 40% of the height, and from where it is solid. */
export const BOX_BG_FADE = { from: 0, middle: 0.93, middleAt: '40%', solidAt: '78%' } as const;

/** `grayscale` as one CSS filter: in greys at full strength, or `faded` with most of the colour. */
export const BOX_GREYS = { greys: 'grayscale(1)', faded: 'opacity(0.4) grayscale(0.6)' } as const;
export type BoxFilter = (typeof BOX_GREYS)[keyof typeof BOX_GREYS];

/** What native draws of `faded`: its opacity, the half React Native has. */
export const BOX_FADED_OPACITY = 0.4;

export interface BoxLookProps {
  /** A shadow under the box (see {@link BoxShadow}), which follows its `radius`. None by default. */
  shadow?: BoxShadow;
  /**
   * Fades the ground in from the top: nothing at the top edge, almost all of it
   * at 40% of the height, solid from 78%. For words over the foot of a photo;
   * keep some `pt`, so the first line is not on the clear part. Only on a surface
   * `bg` (`default`, `paper`, `raised`, `sunken`) with no `tint`. Native has no gradient and draws the ground solid, so the words read there too.
   */
  bgFade?: boolean;
  /** One named 200ms change (web): `colors` eases the border and ground colours, `spacing` the padding, `filter` the `grayscale`, `lift` the colours and what `hover.lift` draws. None for a person who asked for less motion; native draws the end state at once. */
  transition?: 'colors' | 'spacing' | 'filter' | 'lift';
  /**
   * The pointer over the box: `pointer` on what a click acts on, `zoom-in` on what a click enlarges,
   * `default` on what only shows, `help` on what explains itself in a bubble, `not-allowed` on a choice that is drawn but cannot be taken now.
   * It only draws: say why in words and keep the control `disabled`. Native draws `pointer` and `default`.
   */
  cursor?: 'pointer' | 'zoom-in' | 'default' | 'help' | 'not-allowed';
  /**
   * Draws the box and everything in it in greys (web `filter: grayscale(1)`):
   * a screen whose live data has stopped, still readable at full strength.
   * Native draws it unchanged, never faded (NATIVE-NOTES): React Native has no
   * filter, and fading would read as disabled, which this state is not.
   *
   * `'faded'` is the one that does read as out of reach for now: 0.6 grey at
   * 0.4 opacity, as ONE filter, so what overlaps inside the box fades as one
   * picture. It takes the place of `inert`'s dim. Native draws the opacity alone.
   */
  grayscale?: boolean | 'faded';
}
