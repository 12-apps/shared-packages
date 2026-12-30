import type { LabelBaseProps } from './Label.base';
import { LABEL_ALPHA, LABEL_PULSE } from './Label.metrics';
import { glassOf } from '../../../tokens/glass';
import type { InkTheme } from '../../../tokens/ink-for';
import { edgeOnPaint, inkOnPaint, type Paints, wordOnPaint } from '../../../tokens/painted-ground';
import {
  maybeOver,
  type PaintedRole,
  roleEdge,
  roleLine,
  roleSelectedWord,
  roleWash,
  roleWord,
  roleWordOnWash,
} from '../../../tokens/role-paint';
import { wordHere } from '../../../tokens/words-on-fill';

/**
 * WHAT A `Label` PAINTS UNDER ITS OWN WORDS, AND THE INKS THAT READ ON IT, for both renderers (FUT-8240). Every ink is
 * held on the tint the variant lays at its own share, and a pulsing one at the faintest point of its beat.
 */

type LabelTheme = InkTheme & { palette: { text: { primary: string; secondary: string; disabled: string }; background: { paper: string } } };

/** What the inks of a label depend on. */
export interface LabelPaint extends Required<Pick<LabelBaseProps, 'variant' | 'disabled' | 'pulse'>> {
  /** The role the label speaks in, if any. A disabled or neutral one speaks in none. */
  role?: PaintedRole;
  /** Whether it has a tint of its own under the pointer. */
  hovers: boolean;
}

/** The label's faint ground: its role's tint, or that share of its own ink. */
export const labelTint = (theme: LabelTheme, { role, disabled }: LabelPaint, share: number): string =>
  role ? roleWash(role, share) : glassOf({ color: disabled ? theme.palette.text.disabled : wordHere(theme, 'primary'), share });

/** The paper of a `glass` label. */
export const labelGlass = ({ palette }: LabelTheme, share: number): string => glassOf({ color: palette.background.paper, share });

/** What the variant paints at rest, and under the pointer where the words keep their ink there. */
const paintsOf = (theme: LabelTheme, paint: LabelPaint): Paints => {
  const { variant, hovers } = paint;
  if (variant === 'filled') return [labelTint(theme, paint, LABEL_ALPHA.filled)];
  if (variant === 'glass') return [[LABEL_ALPHA.glass, ...(hovers ? [LABEL_ALPHA.glassHover] : [])].map((share) => labelGlass(theme, share))];
  return variant === 'outlined' && hovers ? [maybeOver(labelTint(theme, paint, LABEL_ALPHA.outlinedHover))] : [];
};

const held = (theme: LabelTheme, { pulse }: LabelPaint, ink: string, paints: Paints, typed: string): string =>
  pulse ? inkOnPaint(theme, { ink, paints, typed, fades: LABEL_PULSE.lowOpacity }) : wordOnPaint(theme, ink, paints, typed);

/** The colour of the words at rest. A disabled label keeps the theme's disabled ink. */
export const labelWord = (theme: LabelTheme, paint: LabelPaint): string => {
  const { role, variant, disabled } = paint;
  if (!role && disabled) return theme.palette.text.disabled;
  const plain = wordHere(theme, 'primary');
  if (!role) return held(theme, paint, plain, paintsOf(theme, paint), plain);
  const ink = variant === 'filled' ? roleWordOnWash(theme, role, LABEL_ALPHA.filled) : roleWord(role);
  return held(theme, paint, ink, paintsOf(theme, paint), role.main);
};

/** The colour of the words under the pointer, on `share` of the label's tint. */
export const labelHoverWord = (theme: LabelTheme, paint: LabelPaint, share: number): string => {
  const { role, disabled } = paint;
  if (!role && disabled) return theme.palette.text.disabled;
  const plain = wordHere(theme, 'primary');
  return held(theme, paint, role ? roleWordOnWash(theme, role, share) : plain, [labelTint(theme, paint, share)], role?.main ?? plain);
};

/** A word straight on what lies around the label, in `role`: what `minimal` turns to under the pointer. */
export const labelBareWord = (theme: LabelTheme, paint: LabelPaint, role: PaintedRole): string => held(theme, paint, roleWord(role), [], role.main);

/** The two stops of a `gradient` label, which paints the glyphs themselves: each one is a word. */
export const labelStops = (theme: LabelTheme, paint: LabelPaint, role: PaintedRole & { light: string }): [string, string] => [
  held(theme, paint, roleWord(role), [], role.light),
  held(theme, paint, roleSelectedWord(role), [], role.main),
];

/** The required mark, in the ink of an error. On a tint of the label's own role it takes the ink of the words, which is held there. */
export const labelMark = (theme: LabelTheme, paint: LabelPaint, error: PaintedRole): string =>
  paint.variant === 'filled' ? labelWord(theme, paint) : held(theme, paint, roleWord(error), paintsOf(theme, paint), error.main);

/** The line round an `outlined` label. */
export const labelEdge = (theme: LabelTheme, paint: LabelPaint): string => {
  const { role, disabled } = paint;
  const share = LABEL_ALPHA.outline;
  if (role) return edgeOnPaint(theme, roleEdge(theme, role, share), [], glassOf({ color: role.main, share }));
  const line = labelTint(theme, paint, share);
  return disabled ? line : edgeOnPaint(theme, line);
};

/** The same line under the pointer, at its full strength. */
export const labelHoverEdge = (theme: LabelTheme, paint: LabelPaint): string => {
  const { role } = paint;
  return role ? edgeOnPaint(theme, roleLine(theme, role), [labelTint(theme, paint, LABEL_ALPHA.outlinedHover)], role.main) : labelWord(theme, paint);
};
