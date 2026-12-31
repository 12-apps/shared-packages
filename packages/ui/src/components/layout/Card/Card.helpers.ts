import type { CardBaseProps } from './Card.base';
import { CARD_GLASS, CARD_SECTION_BACKGROUND } from './Card.metrics';
import type { PartPaint } from '../../../tokens/page-around';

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

/** What a card paints under its words, for `OnPage`: its paper, a see-through one, a section's wash, or a gradient, whose words stay as typed and whose `stops` a control's label is calculated on. */
export const cardGround = (card: Pick<CardBaseProps, 'variant' | 'accent' | 'surface'>, mode: 'light' | 'dark', stops: readonly string[]): PartPaint => ({
  veil: isNoPaper(card),
  paper: card.variant === 'glass' && !card.accent ? GLASS_SHARES : undefined,
  layers: card.variant === 'section' && !card.accent ? [Object.values(CARD_SECTION_BACKGROUND[mode])] : undefined,
  fill: card.variant === 'gradient' && !card.accent,
  stops: card.variant === 'gradient' && !card.accent ? stops : undefined,
});
