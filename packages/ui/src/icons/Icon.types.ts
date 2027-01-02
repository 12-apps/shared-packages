import type { IconName } from './paths.generated';
import type { BoxPx } from '../components/layout/Box/box-px';
import type { ColorValue, SizeValue } from '../tokens/vocabulary';

export type { IconName };

/**
 * The glyph sizes, in px. `md` is MUI's `SvgIcon` default (24) and `sm` its
 * `small` (20); the rest continue the house scale in 4px steps either side.
 */
export const ICON_SIZES: Record<SizeValue, number> = {
  xs: 16,
  sm: 20,
  md: 24,
  lg: 32,
  xl: 40,
};

/**
 * One glyph as plain data: what a module under `@12-apps/ui/icons/glyphs/`
 * exports by default, and what `<Icon glyph={…} />` draws on both renderers.
 */
export interface IconGlyph {
  /** The MUI name, without `Icon`: `LockOpenOutlined`. One exception: `ForkKnife`, whose MUI name the vocabulary gate refuses. */
  readonly name: string;
  /** The `d` of every path, in the glyph's box (0 0 24 24 unless `box` says another). */
  readonly paths: readonly string[];
  /**
   * Set, the glyph is a LINE drawing: every path is stroked this wide, in units
   * of its box, with round caps and joins and no fill. Unset, the paths are
   * filled. `<Icon strokeWidth>` draws one line glyph at another width.
   */
  readonly strokeWidth?: number;
  /** The side of the box the glyph is drawn in, when it is not 24: a ring that hugs a 64 px disc is drawn in a box of 64. */
  readonly box?: number;
  /**
   * Circles round the middle of the box, drawn before the paths: a ring (with
   * `strokeWidth`) or a disc. Such a glyph lies over the control it marks, so
   * with no `label` its square box takes no press.
   */
  readonly circles?: readonly IconCircle[];
}

/** One circle of a glyph, in units of its box. */
export interface IconCircle {
  readonly r: number;
  /** How strong its line is drawn, 0 to 1: the faint track under a ring. Omit for the full ink. */
  readonly strength?: number;
  /** How much of the lap is drawn, 0 to 1, clockwise from the top. Omit for the whole circle. Only a line has a lap. */
  readonly share?: number;
}

/** `size="text"`: how much larger than the surrounding text the glyph is drawn. */
export const ICON_TEXT_SCALE = 1.1;

/** `size="text"`: how far under the line the glyph sits, as a part of its own size, so it lines up with the letters. */
export const ICON_TEXT_DROP = 0.15;

/** `inline`: how far under the line a glyph of its own size sits, as a part of the size of the text around it. */
export const ICON_INLINE_DROP = 0.15;

/** The step of an `Icon`'s house colour that is drawn: see {@link IconSharedProps.ink}. */
export type IconInk = 'main' | 'onWash' | 'onFill' | 'onWhite';

export interface IconSharedProps {
  /**
   * A step of the house scale or a px number, both of which grow with the
   * reader's text size on the web; `px(N)`, that very px at any text size, for
   * a glyph inside a ring of a fixed size; or `text`: 1.1 times the size
   * of the text it is written in, sitting on its line, for a glyph inside a
   * sentence. On a device that text is the nearest ui `Text`; outside one it is
   * the `md` body size.
   */
  size?: SizeValue | number | BoxPx | 'text';
  /**
   * For a glyph of its own `size` inside a sentence: it sits under the line by
   * a part of the TEXT's size, wherever `size` leaves it, as the letters
   * around it do. On a device that text is the nearest ui `Text`, and outside
   * one it moves nothing. `size="text"` sits on its line without it.
   * Defaults to `false`.
   */
  inline?: boolean;
  /**
   * A house colour, `inherit` (the surrounding text's colour on the web, the
   * theme's primary text on native, which has no `currentColor`), or any CSS
   * colour string.
   */
  color?: ColorValue | 'inherit' | string;
  /**
   * Which step of a house `color` is drawn. `main` (the default) is the
   * role's `main`. `onWash` is that `main` held at the 3:1 non-text floor
   * (WCAG 1.4.11) on the page, the paper and a popover's raised paper, bare
   * and under the hover, selected and pressed washes: the glyph of a row that
   * is checked or pressed (a checked chip's checkbox), solved like
   * `Text ink="onWash"` and through the same grounds. `onFill` is the ink that
   * reads on that `main` (the role's `contrastText`): a mark drawn over a
   * control filled with the role, which a device cannot inherit. `neutral`,
   * `inherit` and a CSS colour string are drawn as they are. `onWhite` is for a
   * glyph on `Box bg="white"`, white by night too: the role darkened at night,
   * or the day's body ink with no role, as `Text ink="onWhite"`.
   */
  ink?: IconInk;
  /**
   * The name a screen reader gives the glyph. Omit for a decorative icon: it
   * is then hidden from assistive technology on both renderers.
   */
  label?: string;
  /**
   * Whether the web glyph also carries its `label` as an SVG `<title>`, which a
   * browser shows as a tooltip while the mouse rests on it. `false` leaves the
   * `<title>` out, and a screen reader still reads the `label`: for a glyph
   * whose words are already beside it, or under a `Tooltip`. A device draws no
   * `<title>`, so there it changes nothing. Defaults to `true`.
   */
  hoverTitle?: boolean;
  testID?: string;
  dataTestId?: string;
}

/** `<Icon name>`: a built-in glyph. A host may extend it, so it stays an interface with a required `name`. */
export interface IconBaseProps extends IconSharedProps {
  /** Which glyph. The list is `src/icons/glyphs.json`; both renderers draw the same paths. */
  name: IconName;
}

/** `<Icon glyph>`: an imported glyph. */
export interface IconGlyphBaseProps extends IconSharedProps {
  /**
   * A glyph from `@12-apps/ui/icons/glyphs/<Name>`, `<Name>` being its
   * `@mui/icons-material` name (`ForkKnife` is its `Restaurant`). Only the
   * imported glyphs reach the bundle.
   */
  glyph: IconGlyph;
  name?: undefined;
  /**
   * The width of a LINE glyph's stroke (one whose own `strokeWidth` is set), in
   * units of the 24 box, so it grows with `size`. Omit for the glyph's own. A
   * filled glyph has no stroke, and is drawn as it is.
   */
  strokeWidth?: number;
}

/** The `name` form as `Icon` takes it: a `glyph` or a `strokeWidth` beside the name is refused, not ignored. */
export type IconByName<Props extends IconBaseProps> = Props & { glyph?: undefined; strokeWidth?: undefined };

/** Which glyph to draw, in either form. */
export type IconSource = IconByName<IconBaseProps> | IconGlyphBaseProps;

/** The px size of a step or an exact size. `text` has none of its own: each `Icon` reads it from the text. */
export const iconSize = (size: SizeValue | number | undefined): number =>
  typeof size === 'number' ? size : ICON_SIZES[size ?? 'md'];
