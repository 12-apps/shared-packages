import type { CardBaseProps } from './Card.base';
import { CARD_GLASS, CARD_LOADING, CARD_SECTION_ALPHA, CARD_SECTION_BACKGROUND } from './Card.metrics';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { isReadable } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { fadedRatio, glassOf } from '../../../tokens/glass';
import { paintedOver, worstRatio } from '../../../tokens/hold-contrast';
import { fillAround, type PartPaint, paintedBy } from '../../../tokens/page-around';
import { RAISED_PAPER_LIFT } from '../../../tokens/raised-paper.core';
import { wordHere } from '../../../tokens/words-on-fill';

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

type Ground = Pick<CardBaseProps, 'variant' | 'accent' | 'surface'>;
type Mode = 'light' | 'dark';
type CardTheme = Parameters<typeof paintedBy>[0] & Parameters<typeof wordHere>[0];

/** What lies over a section's wash: the white MUI gives a dark paper, there or not. */
const overSection = (mode: Mode): readonly (readonly string[])[] => (mode === 'dark' ? [RAISED_PAPER_LIFT] : []);

/**
 * A section's wash, at rest and lifted: a recess, in black. Inside a filled `Box` whose words that black would take under the
 * theme's number it is the same share of white, where they read better on that.
 */
export const sectionWashes = (theme: CardTheme, mode: Mode): readonly string[] => {
  const recess = Object.values(CARD_SECTION_BACKGROUND[mode]);
  if (!fillAround(theme)) return recess;
  const { text } = resolveContrast(theme.contrast);
  const reads = (washes: readonly string[]): number => {
    const inside = paintedBy(theme, { veil: true, layers: [washes, ...overSection(mode)] });
    return worstRatio(wordHere(inside, 'primary'), fillAround(inside) ?? [], text);
  };
  const raised = Object.values(CARD_SECTION_ALPHA[mode]).map((share) => glassOf({ color: ABSOLUTE_INK.white, share }));
  return reads(recess) >= text || reads(recess) >= reads(raised) ? recess : raised;
};

const GLASS_SHARES = Object.values(CARD_GLASS.backgroundAlpha);

/** What a card paints under its words, for `OnPage`: its paper, a see-through one, a section's wash, or a gradient, whose words stay as typed and whose `stops` a control's label is calculated on. */
export const cardGround = (card: Ground, theme: CardTheme, mode: Mode, stops: readonly string[]): PartPaint => ({
  veil: isNoPaper(card),
  paper: card.variant === 'glass' && !card.accent ? GLASS_SHARES : undefined,
  layers: card.variant === 'section' && !card.accent ? [sectionWashes(theme, mode), ...overSection(mode)] : undefined,
  fill: card.variant === 'gradient' && !card.accent,
  stops: card.variant === 'gradient' && !card.accent ? stops : undefined,
});

/** How opaque a loading card may be, the faintest first. */
const LOADING_STEPS = [CARD_LOADING.opacity, 0.7, 0.8, 0.9, 1];

/**
 * How opaque a loading card that paints `paint` is: faint, and inside a filled `Box`, which then shows through the card and
 * its words alike, no fainter than lets those words read at the theme's number.
 */
export const loadingOpacity = (theme: CardTheme, paint: PartPaint): number => {
  const around = fillAround(theme);
  const inside = paintedBy(theme, paint);
  const own = fillAround(inside) ?? (paint.veil || paint.fill ? [] : paintedOver(RAISED_PAPER_LIFT, [theme.palette.background.paper]));
  const word = wordHere(inside, 'primary');
  if (!around || own.length === 0 || ![word, ...own, ...around].every(isReadable)) return CARD_LOADING.opacity;
  const { text } = resolveContrast(theme.contrast);
  const reads = (share: number): boolean => own.every((color) => fadedRatio(around, word, { color, share }, text) >= text);
  return LOADING_STEPS.find(reads) ?? 1;
};
