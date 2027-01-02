import { controlPaint, type SolidPaint } from '../../../tokens/brand-fill';
import { brandRamp } from '../../../tokens/brand-ramp';
import type { InkLayer, InkTheme } from '../../../tokens/ink-for';
import { type Glass, glassOf } from '../../../tokens/glass';
import { washOnPaint } from '../../../tokens/painted-ground';
import { fillAround, paintedBy, type PartPaint, type SurfaceKeys } from '../../../tokens/page-around';
import { solidGround } from '../../../tokens/palette-role';
import type { RendererPaletteColor, RendererTheme } from '../../../tokens/renderer-theme';
import { maybeOver, roleTyped, roleWord } from '../../../tokens/role-paint';
import { labelHere, markHere, statedWord } from '../../../tokens/words-on-fill';
import { shareOf } from '../../../tokens/color';
import { GLASS, GLOW, ITEM_WASH } from './Menubar.metrics';

/** The bar's colours, for both renderers: each is the theme's, held on what the bar paints, and on what lies around a bar that lets it show. */

type BarTheme = RendererTheme & SurfaceKeys & InkTheme;

/** What of a bar's props says what it paints. */
export interface BarProps {
  variant?: string;
  color?: string;
  transparent?: boolean;
  gradient?: boolean;
  glass?: boolean;
}

export interface BarRequest extends BarProps {
  /** The colour's own role, as the renderer names it; `neutral` borrows the primary's. */
  role: RendererPaletteColor & { hover?: string };
  /** How often the renderer lays the glass over the same place. */
  layers?: number;
  /** The wash the renderer lays under an item that is pointed at or pressed, in the bar's ink. */
  washed: (ink: string) => string;
}

export interface BarPaint {
  ground: string;
  /** The ground of a second box that the renderer lays inside the first. */
  inner: string;
  /** What the ground is painted in, where it is a colour of its own: what stands on the bar is calculated on these. */
  own?: readonly string[];
  /** The one ink of everything the bar writes, at rest and under an item's wash. */
  ink: string;
  /** The ground of an item that is pointed at or pressed. */
  wash: string;
  /** The line under a `bordered` bar, and under a glass one. */
  line: string;
  glow: string;
}

/** How much of the glass's paper is painted: thinner with `glass`. */
const shareOfGlass = (glass = false): number => (glass ? GLASS.thin : GLASS.share);

/** A `gradient` bar is always painted whole, and the glass is the paper's whatever else is asked for. */
const letsThrough = ({ variant, transparent = false }: BarProps): boolean => variant === 'glass' || (transparent && variant !== 'gradient');

/** What the bar puts under everything it holds, its own hooks included: the page's paper, the glass over what lies around, or nothing. */
export const barPart = (props: BarProps, layers = 1): PartPaint => {
  if (!letsThrough(props)) return {};
  return props.variant === 'glass' ? { off: true, paper: [1 - (1 - shareOfGlass(props.glass)) ** layers] } : { off: true };
};

interface PlainInk {
  ink: string;
  /** The colour the store typed for it. */
  typed: string;
  /** The wash the renderer lays under a pointed item. */
  own: string;
  /** What the bar lays on the page under both. */
  laid?: readonly InkLayer[];
}

/** One ink for a word with and without its wash, straight on what lies around; inside a fill the wash is the one that leaves such an ink. */
const plainInk = (theme: BarTheme, { ink, typed, own, laid = [] }: PlainInk): Pick<BarPaint, 'ink' | 'wash'> => {
  const held = (over: readonly InkLayer[]): string => labelHere(theme, typed, over[0], statedWord(theme, ink, [...laid, ...over]));
  const wash = washOnPaint(theme, { own, share: ITEM_WASH, paints: (each) => [maybeOver(each)], ink: held });
  return { ink: held([maybeOver(wash)]), wash };
};

/** The ink straight on a bar that lets the page or a fill show: its own glass, and the wash an item may lay there. */
const seeThrough = (theme: BarTheme, { variant, washed, glass, layers = 1 }: BarRequest): Omit<BarPaint, 'line' | 'glow'> => {
  const onGlass = variant === 'glass';
  const pane: Glass = { color: theme.palette.background.paper, share: shareOfGlass(glass) };
  const around = fillAround(theme);
  // Inside a fill the glass is mixed into it already (barPart); on the page it is laid here.
  const laid: readonly InkLayer[] = onGlass && !around ? [glassOf({ ...pane, layers })] : [];
  const { primary } = theme.palette.text;
  const grounds = onGlass ? { ground: glassOf(pane), inner: glassOf({ ...pane, layers: layers - 1 }) } : { ground: 'transparent', inner: 'transparent' };
  return { ...grounds, ...plainInk(theme, { ink: primary, typed: primary, own: washed(primary), laid }) };
};

/** A brand's fill as the store typed it, under the ink that reads on it; a status is the package's own to move. */
const solidOf = (theme: BarTheme, { color = 'neutral', role }: BarRequest): Pick<SolidPaint, 'fill' | 'ink'> =>
  controlPaint(theme, color === 'neutral' ? 'primary' : color, role, () => {
    const { main, contrastText } = solidGround(theme, role);
    return { fill: main, ink: contrastText, hover: main };
  });

/** The fills of a bar painted in a role: one colour, or the two ends of its gradient, each held under the one ink. */
const filled = (theme: BarTheme, request: BarRequest): Required<Pick<BarPaint, 'ground' | 'own' | 'ink'>> => {
  const { variant, gradient, role } = request;
  if (variant === 'gradient' && gradient) {
    const { light, dark, hover = dark, runInk } = brandRamp(theme, 'primary', role);
    return { ground: light, own: [light, hover], ink: runInk };
  }
  const { fill, ink } = solidOf(theme, request);
  return { ground: fill, own: [fill], ink };
};

const painted = (theme: BarTheme, request: BarRequest): Omit<BarPaint, 'line' | 'glow'> => {
  const { variant, color, washed } = request;
  const { background, text } = theme.palette;
  if (color === 'neutral' && variant !== 'gradient') {
    const wash = washed(text.primary);
    return { ground: background.paper, inner: background.paper, ink: statedWord(theme, text.primary, [background.paper, maybeOver(wash)]), wash };
  }
  const { ground, own, ink } = filled(theme, request);
  const wash = washOnPaint(paintedBy(theme, { own }), { own: washed(ink), share: ITEM_WASH, paints: (each) => [each], ink: () => ink });
  return { ground, inner: ground, own, ink, wash };
};

const lineOf = (theme: BarTheme, request: BarRequest): string => {
  const { variant, color, role } = request;
  const { divider } = theme.palette;
  if (variant === 'glass') return shareOf(divider, GLASS.line);
  if (color === 'neutral') return divider;
  if (letsThrough(request)) return markHere(theme, role);
  return solidGround(theme, role).outline ?? solidOf(theme, request).fill;
};

export const barPaint = (theme: BarTheme, { color = 'neutral', ...props }: BarRequest): BarPaint => {
  const request = { ...props, color };
  return {
    ...(letsThrough(request) ? seeThrough : painted)(theme, request),
    line: lineOf(theme, request),
    glow: roleTyped(request.role, GLOW.alpha),
  };
};

/** A `MenubarGroup`, which stands in the caller's own bar: the primary's word, held on what lies around and under its wash. */
export const groupPaint = (theme: BarTheme, washed: BarRequest['washed']): Pick<BarPaint, 'ink' | 'wash'> => {
  const { primary } = theme.palette;
  const word = roleWord(primary);
  return plainInk(theme, { ink: word, typed: primary.main, own: washed(word) });
};
