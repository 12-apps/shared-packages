/**
 * THE ROOM THE LAST SLOT'S COUNT NEEDS (FUT-8916), shared by both bars.
 *
 * A count is centred on the top-right corner of its slot's pill, so half of it
 * hangs outside. Every slot but the last has a neighbour there; past the last
 * one the bar ends, and a "99+" was cut. So the last slot is never narrower
 * than its pill and that count, centred, and the caption under the raised
 * button gives way for it.
 */
import { BADGE_BORDER_WIDTH, BADGE_SIZES } from '../../data-display/Badge/Badge.metrics';

import { shownCount } from './SectionNav.helpers';
import { BADGE_GLYPH_WIDTH, MAX_BADGE_COUNT, SLOT_ICON_SIZE } from './SectionNav.metrics';
import type { SectionNavBadge } from './SectionNav.base';

/**
 * An icon and the count beside it, in design px (the pill's sides are the
 * caller's, in theme units); `undefined` for a count that draws nothing.
 * `textScale` is the reader's text size, on a device.
 */
export function countRoom(count: SectionNavBadge | undefined, textScale = 1): number | undefined {
  const shown = count === '!' ? 0 : shownCount(count);
  if (shown === undefined) return undefined;
  const { minWidth, paddingHorizontal } = BADGE_SIZES.md;
  // A "!" fits the badge's least width; past the cap a badge reads "99+", three glyphs, as 100 does.
  const glyphs = shown && String(Math.min(shown, MAX_BADGE_COUNT + 1)).length;
  const words = glyphs * BADGE_GLYPH_WIDTH * textScale;
  return SLOT_ICON_SIZE + Math.max(minWidth, words + 2 * (paddingHorizontal + BADGE_BORDER_WIDTH));
}

/**
 * The most the raised button's column may take of a bar `bar` wide, on native,
 * where no style can say it: what the last slot's `room` and a `pill` for each
 * of the `others` leave, at most two fifths and never less than the button.
 */
export function raisedCap({ bar, room, others, pill, raised }: Record<'bar' | 'room' | 'others' | 'pill' | 'raised', number>): number {
  return Math.max(raised, Math.min(bar * 0.4, bar - room - others * pill));
}
