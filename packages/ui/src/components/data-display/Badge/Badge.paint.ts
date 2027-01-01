import type { BadgeVariant } from './Badge.base';
import { type ChipColours, chipColours, type ChipLook, type ChipRole, type ChipTheme } from '../Chip/Chip.paint';
import { paintedOver, worstRatio } from '../../../tokens/hold-contrast';
import { controlFill } from '../../../tokens/page-around';
import { fillOf } from '../../../tokens/painted-ground';

/**
 * WHAT A BADGE IS PAINTED IN, for both renderers (FUT-8232).
 *
 * A badge is a chip that hangs over something else, so it reads the chip's own colours (`chipColours`) and paints no
 * see-through ground: what it hangs over (an icon, a picture, a button) is no ground the theme knows, and a word is held
 * only on one it does. A tint is laid over the card, or over the fill of the `Box` around, and an `outline` badge takes
 * that ground itself. Neither stands out from what is around it, so each is drawn inside a line that does.
 */

export interface BadgeColours {
  /** The badge's own ground, always opaque. */
  ground: string;
  /** Where a `gradient` runs to. None where the words held on `ground` are not held there too: the run is then flat. */
  end?: string;
  /** The words, the icon and the close glyph. */
  words: string;
  /** The line round the badge; none where it keeps the ring of the card every badge is cut out with. */
  line?: string;
}

/** The chip each variant is; one that names no chip is filled. */
const CHIP: Partial<Record<BadgeVariant, ChipLook['variant']>> = { glass: 'soft', secondary: 'soft', outline: 'outlined' };

/** The variants that are a signal whatever `color` says. */
const SIGNAL: Partial<Record<BadgeVariant, ChipLook['color']>> = { destructive: 'danger', success: 'success', warning: 'warning' };

/**
 * What a badge paints. `shades` is the grey a `neutral` one is filled with: its shades alone, since the web's theme states
 * no ink for it and both renderers draw the one answer.
 */
export const badgeColours = (theme: ChipTheme, variant: BadgeVariant | undefined, color: ChipLook['color'], shades: ChipRole): BadgeColours => {
  const grey: ChipRole = { ...shades, ink: undefined };
  const look = chipOf(variant, color);
  const { ground, words, mark, edge }: ChipColours = chipColours(theme, look, 'rest', grey);
  const under = groundUnder(theme);
  if (look.variant === 'outlined') return { ground: under, words, line: mark };
  const [opaque = under] = paintedOver([ground ?? under], [under]);
  if (look.variant === 'soft') return { ground: opaque, words, line: edge ?? mark };
  return { ground: opaque, words, line: ringOf(theme, edge), end: variant === 'gradient' ? runEnd(theme, look, grey, words) : undefined };
};

/** Every colour a badge is filled with. */
export const stopsOf = ({ ground, end }: BadgeColours): string[] => (end ? [ground, end] : [ground]);

/** `edge`, which the theme states for the page; on the fill of a `Box` or a gradient `Card` only where it reads better there than the card's ring. */
const ringOf = (theme: ChipTheme, edge: string | undefined): string | undefined => {
  const around = theme.grounds ?? controlFill(theme);
  if (!edge || !around) return edge;
  const reads = (ring: string): number => worstRatio(ring, around, 1);
  return reads(edge) > reads(theme.palette.background.paper) ? edge : undefined;
};

/** The chip a badge is, in the colour it is painted in. */
const chipOf = (variant: BadgeVariant | undefined, color: ChipLook['color']): ChipLook => ({
  variant: CHIP[variant as BadgeVariant] ?? 'filled',
  color: SIGNAL[variant as BadgeVariant] ?? color,
});

/** What a badge is laid over: the fill of the `Box` around, or the card. */
const groundUnder = (theme: ChipTheme): string => fillOf(theme)?.[0] ?? theme.palette.background.paper;

/** Where a `gradient` runs to: the pressed chip's ground, only where it holds the same words. */
const runEnd = (theme: ChipTheme, look: ChipLook, grey: ChipRole, words: string): string | undefined => {
  const run = chipColours(theme, look, 'pressed', grey);
  return run.words === words ? run.ground : undefined;
};
