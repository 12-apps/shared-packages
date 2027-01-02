import type { SizeValue } from '../../../tokens/vocabulary';
import type { TextAlign, TextOwnSize, TextWeight } from './Text.base';
import { FONT_WEIGHTS, TYPE_SIZES, type UiTypeStep } from '../../../tokens/type-tables';
import { parsePx } from '../../layout/Box/box-px';

/**
 * THE NUMBERS BOTH `Text` RENDERERS DRAW WITH.
 *
 * `Text.tsx` used to hold these as rem strings and `Text.native.tsx` would have
 * held them again as numbers — two tables, one of which drifts. Now there is
 * one, in px, and the web derives its rem from it (see `px()` in the theme).
 * Ratios stay ratios; the native side multiplies them out because React
 * Native's `lineHeight` and `letterSpacing` are absolute.
 */
export const TEXT_SIZES = TYPE_SIZES;
/**
 * The theme's weights plus the two display weights only `Text` draws:
 * `extrabold` (800) and `black` (900), for a count or a title read from
 * across a room. They stay off the theme's shared table, so a component that
 * reads it (`Heading`) keeps its own set.
 */
export const TEXT_WEIGHTS = { ...FONT_WEIGHTS, extrabold: 800, black: 900 } as const satisfies Record<TextWeight, number>;

/**
 * The line height of a size given in px, where no step of the scale names
 * one: the scale's tightest ratio (`xs`'s), since a px size is a display size
 * — a count or a title on a screen read from afar.
 */
export const TEXT_NUMERIC_LINE_HEIGHT = 1.2;

/** The size and line height a `size` draws at: its scale step, or a px size at the display ratio. */
export const textStepOf = (size: TextOwnSize): UiTypeStep => {
  const px = typeof size === 'number' ? size : parsePx(size);
  return px === null ? TEXT_SIZES[size as SizeValue] : { fontSize: px, lineHeight: TEXT_NUMERIC_LINE_HEIGHT };
};

/** The `heading` variant: heavier by default, tighter tracking. */
export const HEADING_DEFAULT_WEIGHT = 600;
export const HEADING_LETTER_SPACING_EM = -0.01;

/** The `caption` variant: a step down at the default size, quieter and looser. */
export const CAPTION_FONT_SIZE = 12;
export const CAPTION_LETTER_SPACING_EM = 0.02;

/**
 * The `overline` variant: a section title at the caption's size, in capitals,
 * tracked out so the capitals do not crowd, semibold unless a weight is given.
 * It keeps its full ink: only a caption is drawn quieter.
 */
export const OVERLINE_FONT_SIZE = CAPTION_FONT_SIZE;
export const OVERLINE_LETTER_SPACING_EM = 0.04;
export const OVERLINE_DEFAULT_WEIGHT = 600;

/** The `figure` variant: a tile's number, large and bold on a tight line. */
export const FIGURE_FONT_SIZE = 28;
export const FIGURE_LINE_HEIGHT = 1.1;
export const FIGURE_DEFAULT_WEIGHT = 700;

/** The `code` variant: a step down, on a faint primary wash inside a hairline. */
export const CODE_FONT_SIZE = 14;
export const CODE_BACKGROUND_ALPHA = 0.08;
export const CODE_BORDER_ALPHA = 0.12;
export const CODE_PADDING = { vertical: 2, horizontal: 6 } as const;
/** Half the theme's `md` radius, as `Text.tsx` has always drawn it. */
export const CODE_RADIUS_FACTOR = 0.5;

/**
 * `align` on native. React Native's `textAlign` has no `start` or `end`, so
 * they are its `left` and `right`; the web keeps CSS's own `start` and `end`.
 * `Heading` reads the same table.
 */
export const NATIVE_TEXT_ALIGN: Readonly<Record<TextAlign, 'left' | 'center' | 'right'>> = {
  start: 'left',
  center: 'center',
  end: 'right',
};
