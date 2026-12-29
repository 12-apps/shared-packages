import type { CardBaseProps } from './Card.base';
import { CARD_GLASS, CARD_SECTION_BACKGROUND } from './Card.metrics';
import type { BrandRun } from '../../../tokens/brand-run';
import type { InkTheme } from '../../../tokens/ink-for';
import { paintedBy, type PaintedGrounds, type PartPaint } from '../../../tokens/page-around';
import { wordHere } from '../../../tokens/words-on-fill';
import { wordsAsTyped } from '../Box/box-colors';

type CardDefaultedKeys =
  | 'variant'
  | 'interactive'
  | 'glow'
  | 'pulse'
  | 'borderRadius'
  | 'loading';

/**
 * Generic over the renderer's own props: the web and the native `Card` pass
 * different handler types (and different style props) through, and both come
 * back out untouched.
 */
type ResolvedCardProps<P extends CardBaseProps> = P &
  Required<Pick<CardBaseProps, CardDefaultedKeys>>;

const CARD_DEFAULTS: Required<Pick<CardBaseProps, CardDefaultedKeys>> = {
  variant: 'elevated',
  interactive: false,
  glow: false,
  pulse: false,
  borderRadius: 'md',
  loading: false,
};

// Strips explicitly-undefined props before the merge, so `glow={undefined}` still
// falls back to the default exactly as a destructuring default would.
const definedProps = <P extends CardBaseProps>(props: P): Partial<P> =>
  Object.fromEntries(
    Object.entries(props).filter(([, value]) => value !== undefined),
  ) as Partial<P>;

export const resolveCardProps = <P extends CardBaseProps>(props: P): ResolvedCardProps<P> =>
  ({ ...CARD_DEFAULTS, ...definedProps(props) }) as ResolvedCardProps<P>;

/** Whether a card shows what lies under it, or its own gradient: no paper for the words in it to be back on. */
const isNoPaper = ({ variant, accent, surface }: Pick<CardBaseProps, 'variant' | 'accent' | 'surface'>): boolean =>
  accent ? surface === 'transparent' : variant === 'glass' || variant === 'section' || variant === 'gradient';

const GLASS_SHARES = Object.values(CARD_GLASS.backgroundAlpha);

/** What a card paints under its words, for `OnPage`: its paper, a see-through one, a section's wash, or a gradient it does not describe. */
export const cardGround = (card: Pick<CardBaseProps, 'variant' | 'accent' | 'surface'>, mode: 'light' | 'dark'): PartPaint => ({
  veil: isNoPaper(card),
  paper: card.variant === 'glass' && !card.accent ? GLASS_SHARES : undefined,
  layers: card.variant === 'section' && !card.accent ? [Object.values(CARD_SECTION_BACKGROUND[mode])] : undefined,
  fill: card.variant === 'gradient' && !card.accent,
});

/** What a card hands to what it holds, and what it writes with. */
interface CardInside<T> {
  /** The theme of its content. */
  inside: T;
  /** The ink of the words that name none, where the card paints its own ground: they read it from the theme around the card. */
  ink?: string;
  /** The ink of a gradient, which its own marks (the spinner) are drawn in. */
  mark?: string;
}

/**
 * A gradient says every colour it shows under its words and marks, so each is held on them (FUT-8193); any other card hands
 * on what `paintedBy` answers for its paper. `runOf` is asked for a gradient alone, and `button` is how the web draws one on it.
 */
export const insideCard = <T extends InkTheme & { palette: { text: { primary: string; secondary: string } } }>(theme: T, paint: ReturnType<typeof cardGround>, runOf: (theme: T) => BrandRun, button?: PaintedGrounds['button']): CardInside<T> => {
  if (paint.fill) {
    const { shows, ink } = runOf(theme);
    return { inside: wordsAsTyped(theme, shows, { ink, button }), ink, mark: ink };
  }
  const inside = paintedBy(theme, paint);
  return { inside, ink: inside === theme ? undefined : wordHere(inside, 'primary') };
};
