/**
 * The ✓ / − marks: two line glyphs of this package's own, drawn by
 * `@12-apps/ui`'s `GlyphIcon`, which paints them on the web and on a device.
 * No icon font and no icon table for two glyphs, and both follow the host's
 * theme.
 *
 * ## The size is a length, never a bare number
 *
 * The mark was once rendered at the browser's replaced-element default, a
 * ~150px tick beside a 14px label, because its size never reached the
 * element. `px(18)` with `inline` states a width and a height, and
 * `marks.test.tsx` asserts the rendered element carries them.
 */
import type { JSX } from 'react';

import { GlyphIcon } from '@12-apps/ui/icons/GlyphIcon';

/** One circle round both marks, as a path: a line glyph is drawn from paths alone. */
const RING = 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z';
const STROKE = 2;

const INCLUDED = {
  name: 'PlanIncluded',
  paths: [RING, 'M8 12.5l2.5 2.5L16 9.5'],
  strokeWidth: STROKE,
};
const EXCLUDED = { name: 'PlanExcluded', paths: [RING, 'M8 12h8'], strokeWidth: STROKE };

interface MarkProps {
  included: boolean;
  /**
   * What the mark SAYS, for a reader who cannot see it — or null where the
   * mark is decoration beside a label that already carries the meaning.
   *
   * Never defaulted either way: a card line reads perfectly with the mark
   * hidden and would be read twice if it were not, while a matrix cell has no
   * other text at all and is empty to a screen reader without one.
   */
  label: string | null;
}

export function IncludedMark({ included, label }: MarkProps): JSX.Element {
  return (
    <GlyphIcon
      glyph={included ? INCLUDED : EXCLUDED}
      size="px(18)"
      inline
      // `neutral` is the secondary text colour, not the disabled one: the −
      // is a graphic that CARRIES meaning in a matrix cell, so it needs 3:1
      // (WCAG 1.4.11); the disabled ink measured 2.65:1 on a shaded column.
      color={included ? 'success' : 'neutral'}
      {...(label === null ? {} : { label })}
      hoverTitle={false}
    />
  );
}
