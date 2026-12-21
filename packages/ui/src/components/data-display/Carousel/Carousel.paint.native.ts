/**
 * The colours the native carousel paints itself, with no renderer behind them.
 * A photo can be any colour, so whatever is drawn over one brings its own
 * ground and is held against that ground over a white photo and a black one.
 */
import type { CarouselIndicatorsBaseProps } from './Carousel.base';
import { ARROW_ALPHA, COUNTER_SCRIM_ALPHA, PILL, PILL_ON_PHOTO, THUMBNAIL } from './Carousel.metrics';
import { alpha, blend, darken, getContrastRatio, getLuminance, lighten } from '../../../tokens/color';
import { contrastText } from '../../../tokens/ink-over';
import { BLACK, WHITE } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';

type AccentName = NonNullable<CarouselIndicatorsBaseProps['color']>;
type IndicatorVariant = NonNullable<CarouselIndicatorsBaseProps['variant']>;

const TEXT_CONTRAST = 4.5;
const MARK_CONTRAST = 3;
/** Between the middle greys, where black and white read equally well. */
const LIGHT_GROUND = 0.18;
const STEP = 0.05;
/** How far a pressed arrow's ground moves towards the ink. */
const PRESS_WASH = 0.08;

/** `ink` itself where it reads on every ground, else stepped away from them until it does. */
function holdContrast(ink: string, grounds: readonly string[], minimum: number): string {
  const step = getLuminance(grounds[0] ?? WHITE) > LIGHT_GROUND ? darken : lighten;
  let held = ink;
  for (let amount = STEP; amount <= 1 && grounds.some((ground) => getContrastRatio(held, ground) < minimum); amount += STEP) {
    held = step(ink, amount);
  }
  return held;
}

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
  return flat(isActive ? ink : alpha(ink, onPhoto ? PILL_ON_PHOTO.idleAlpha : PILL.idleAlpha));
}

/** One indicator: filled when it is the current slide's, an outline or a grey when it is not. */
export function markPaint(theme: UiTheme, { variant, color, onPhoto, isActive }: MarkPaintArgs): MarkPaint {
  const { background, text } = theme.palette;
  if (variant === 'pills') return pillPaint(theme, onPhoto, isActive);
  if (variant === 'lines' && !isActive) return flat(alpha(text.primary, PILL.idleAlpha));

  const ground = onPhoto ? background.paper : background.default;
  const grounds = onPhoto ? overAnyPhoto(ground, ARROW_ALPHA.surfaceGround) : [ground];
  const accent = holdContrast(theme.palette[color].main, grounds, variant === 'numbers' ? TEXT_CONTRAST : MARK_CONTRAST);
  return isActive ? { fill: accent, edge: accent, ink: ground } : { fill: 'transparent', edge: accent, ink: accent };
}

export interface ArrowPaint {
  ground: string;
  pressedGround: string;
  ink: string;
}

/** An arrow's disc and glyph; `surface` draws the glyph in the text's ink instead of the accent. */
export function arrowPaint(theme: UiTheme, color: AccentName, surface: boolean): ArrowPaint {
  const { background, text } = theme.palette;
  const pressedGround = blend(background.paper, text.primary, PRESS_WASH);
  const grounds = [...overAnyPhoto(background.paper, ARROW_ALPHA.surfaceGround), pressedGround];
  return {
    ground: alpha(background.paper, ARROW_ALPHA.surfaceGround),
    pressedGround,
    ink: surface ? text.primary : holdContrast(theme.palette[color].main, grounds, MARK_CONTRAST),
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
    edge: holdContrast(primary.main, overAnyPhoto(background.paper, THUMBNAIL.groundAlpha), MARK_CONTRAST),
    tile: grey[300],
    ink: contrastText(grey[300]),
  };
}
