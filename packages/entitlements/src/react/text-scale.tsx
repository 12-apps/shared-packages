/**
 * How much larger than normal the reader's text is, on the web and on a device.
 *
 * The comparison's floors are px, and a table that fits at normal text size
 * breaks its feature names inside words at twice that. So the floors grow with
 * this scale, and the comparison stacks sooner for a reader with large text.
 *
 * It is MEASURED, off a box that follows the text size: no window is read.
 */
import type { JSX } from 'react';

import { Box } from '@12-apps/ui/layout/Box';
import { useMeasure } from '@12-apps/ui/layout/WidthQuery';

/** The ruler's width at normal text size, in px. */
const RULER_PX = 16;

/**
 * Up to here the text counts as normal. A theme's `comfortable` density draws
 * the ruler about a tenth wider with no larger text asked for; the first step
 * a browser offers over its default is a quarter larger.
 */
const NORMAL_TEXT_MAX = 1.2;

/** The scale a ruler that wide reads: 1 at normal text, smaller text or no measure. */
export function textScaleFor(rulerWidth: number | null): number {
  const scale = (rulerWidth ?? 0) / RULER_PX;
  return scale > NORMAL_TEXT_MAX ? scale : 1;
}

/** The text's scale, and the ruler it is read off: an empty box to mount, which takes no room. */
export function useTextScale(): { scale: number; ruler: JSX.Element } {
  const { measureProps, width } = useMeasure();
  return {
    scale: textScaleFor(width),
    ruler: (
      <Box
        {...measureProps}
        position="absolute"
        width={RULER_PX}
        height={0}
        dataTestId="plan-matrix-text-ruler"
      />
    ),
  };
}
