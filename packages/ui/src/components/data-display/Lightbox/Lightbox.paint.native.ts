/**
 * The colours the native viewer paints itself, with no renderer behind them.
 * They follow the photo, and take from the theme only its contrast: a photo can be any colour, so whatever
 * is drawn over one brings a dark ground and is held against that ground over
 * a white photo and a black one.
 */
import { SCRIM_ALPHA, SHEEN_ALPHA } from './Lightbox.metrics';
import { alpha, blend } from '../../../tokens/color';
import { BLACK, WHITE } from '../../../tokens/shadow';
import { holdContrast } from '../../../tokens/hold-contrast';
import type { UiTheme } from '../../../tokens/theme';

const ABSOLUTES = { white: WHITE, black: BLACK };

/** What black at `opacity` shows over the darkest and the lightest photo. */
const overAnyPhoto = (opacity: number): string[] => [BLACK, WHITE].map((photo) => blend(photo, BLACK, opacity));

/** The full-screen ground behind the photo. */
export const BACKDROP = alpha(BLACK, SCRIM_ALPHA.backdrop);
/** The ground under a control's glyph and under the filmstrip. */
export const CONTROL_GROUND = alpha(BLACK, SCRIM_ALPHA.control);
/** The ground under words, and under a control while it is pressed. */
export const WORDS_GROUND = alpha(BLACK, SCRIM_ALPHA.strong);
/** The tile of a video's thumbnail, and of a photo that has not come. */
export const THUMBNAIL_TILE = alpha(WHITE, SHEEN_ALPHA.videoThumbnail);

/** A glyph, or the current thumbnail's border: the theme's `nonText`. */
export const glyphInk = ({ contrast }: UiTheme): string => holdContrast(WHITE, overAnyPhoto(SCRIM_ALPHA.control), contrast.nonText, ABSOLUTES);
/** The caption, the counter and what stands in for a photo: the theme's `text`. */
export const wordsInk = ({ contrast }: UiTheme): string => holdContrast(WHITE, overAnyPhoto(SCRIM_ALPHA.strong), contrast.text, ABSOLUTES);
/** The glyph of an arrow at the end of the gallery. */
export const DISABLED_INK = alpha(WHITE, SHEEN_ALPHA.disabled);
