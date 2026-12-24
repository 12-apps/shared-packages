/**
 * The colours the native carousel paints itself, with no renderer behind them.
 * A photo can be any colour, so whatever is drawn over one brings its own
 * ground and is held against that ground over a white photo and a black one.
 */
import type { CarouselIndicatorsBaseProps } from './Carousel.base';
import { ARROW_ALPHA, COUNTER_SCRIM_ALPHA, PILL, PILL_ON_PHOTO, THUMBNAIL } from './Carousel.metrics';
import { alpha, blend } from '../../../tokens/color';
import { heldEdge } from '../../../tokens/held-line';
import { contrastText } from '../../../tokens/ink-over';
import { onGrounds } from '../../../tokens/palette-role';
import { BLACK, WHITE } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { holdContrast } from '../../form/Button/Button.hover';
import { faintInk } from '../../../tokens/faint-mark';

type AccentName = NonNullable<CarouselIndicatorsBaseProps['color']>;
type IndicatorVariant = NonNullable<CarouselIndicatorsBaseProps['variant']>;

/** The two ends a colour is stepped towards where it would not read. */
const ABSOLUTES = { white: WHITE, black: BLACK };
/** How far a pressed arrow's ground moves towards the ink. */
const PRESS_WASH = 0.08;

/** What `ground` at `opacity` shows over the darkest and the lightest photo. */
const overAnyPhoto = (ground: string, opacity: number): string[] => [BLACK, WHITE].map((photo) => blend(photo, ground, opacity));

/** The dark ground of white words and pills over a photo. */
export const PHOTO_SCRIM = alpha(BLACK, COUNTER_SCRIM_ALPHA);

/** The ground a row of indicators brings when it sits over a photo. */
export const indicatorGround = (theme: UiTheme, variant: IndicatorVariant): string =>
  variant === 'pills' ? PHOTO_SCRIM : alpha(theme.palette.background.paper, ARROW_ALPHA.surfaceGround);

export interface MarkPaint {
  fill: string;
  /** The outline of a dot or a number. */
  edge: string;
  /** The number's own ink. */
  ink: string;
}

export interface MarkPaintArgs {
  variant: IndicatorVariant;
  color: AccentName;
  /** Drawn over the photo rather than on the page. */
  onPhoto: boolean;
  isActive: boolean;
}

const flat = (fill: string): MarkPaint => ({ fill, edge: fill, ink: fill });

/** Ink on the page; light on the scrim over a photo. */
function pillPaint(theme: UiTheme, onPhoto: boolean, isActive: boolean): MarkPaint {
  const ink = onPhoto ? WHITE : theme.palette.text.primary;
  if (isActive) return flat(ink);
  return flat(onPhoto ? alpha(ink, PILL_ON_PHOTO.idleAlpha) : faintInk(theme, ({ text }) => alpha(text.primary, PILL.idleAlpha)));
}

/** One indicator: filled when it is the current slide's, an outline or a grey when it is not. */
export function markPaint(theme: UiTheme, { variant, color, onPhoto, isActive }: MarkPaintArgs): MarkPaint {
  const { background } = theme.palette;
  if (variant === 'pills') return pillPaint(theme, onPhoto, isActive);
  if (variant === 'lines' && !isActive) return flat(faintInk(theme, (palette) => alpha(palette.text.primary, PILL.idleAlpha)));

  // The page, or the stops of the gradient Card the row stands on.
  const under = onGrounds(theme).heldOn ?? [background.default];
  const grounds = onPhoto ? overAnyPhoto(background.paper, ARROW_ALPHA.surfaceGround) : under;
  const accent = holdContrast(theme.palette[color].main, grounds, variant === 'numbers' ? theme.contrast.text : theme.contrast.nonText, ABSOLUTES);
  // The number of the current mark stands on the accent itself.
  const number = onPhoto ? background.paper : holdContrast(background.default, [accent], theme.contrast.text, ABSOLUTES);
  return isActive ? { fill: accent, edge: accent, ink: number } : { fill: 'transparent', edge: accent, ink: accent };
}

export interface ArrowPaint {
  ground: string;
  /** The disc's own edge, drawn on the stops of a gradient Card; none on the page. */
  edge?: string;
  pressedGround: string;
  ink: string;
}

/** An arrow's disc and glyph, `around` the theme outside it; `surface` draws the glyph in the text's ink instead of the accent. */
export function arrowPaint(theme: UiTheme, color: AccentName, surface: boolean, around = theme): ArrowPaint {
  const { background, text } = theme.palette;
  const pressedGround = blend(background.paper, text.primary, PRESS_WASH);
  const grounds = [...overAnyPhoto(background.paper, ARROW_ALPHA.surfaceGround), pressedGround];
  return {
    ground: alpha(background.paper, ARROW_ALPHA.surfaceGround),
    edge: heldEdge(around, background.paper),
    pressedGround,
    ink: surface ? text.primary : holdContrast(theme.palette[color].main, grounds, theme.contrast.nonText, ABSOLUTES),
  };
}

export interface ThumbnailPaint {
  ground: string;
  /** The current thumbnail's border. */
  edge: string;
  /** The tile of a slide with no photo, and its number. */
  tile: string;
  ink: string;
}

export function thumbnailPaint(theme: UiTheme): ThumbnailPaint {
  const { background, grey, primary } = theme.palette;
  return {
    ground: alpha(background.paper, THUMBNAIL.groundAlpha),
    edge: holdContrast(primary.main, overAnyPhoto(background.paper, THUMBNAIL.groundAlpha), theme.contrast.nonText, ABSOLUTES),
    tile: grey[300],
    ink: contrastText(grey[300], theme.contrast.large),
  };
}
