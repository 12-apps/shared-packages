import type { Theme } from '@mui/material/styles/index.js';
import type { CSSObject } from '@mui/material/styles/index.js';

import { fieldEdge } from '../../../tokens/field-edge';
import { absoluteInk } from '../../../tokens/ink';
import { softSignal, surfaces } from '../../../tokens/surfaces';
import { blockTonePaint, type ScheduleToneGrounds } from './schedule-tones.base';
import type { ScheduleBlockTone } from './ScheduleGrid.types';

export { actualBarColor, blockGround, cellGround, dashedLabelGround, readableInk, signalInk, TONE_TEXT_CONTRAST } from './schedule-tones.base';

/** The grounds this web theme states for itself, or the package's defaults. */
const groundsOf = (theme: Theme): ScheduleToneGrounds => ({
  onduty: () => softSignal(theme, 'success'),
  raised: () => surfaces(theme).raised,
  raisedEdge: () => fieldEdge(theme, surfaces(theme).raised),
  absolutes: () => absoluteInk(theme),
});

/**
 * How a block of each tone is drawn — in the week grid and on the day ruler
 * alike, so one tone reads the same in both views. `dashedPlan` is the ruler's
 * escala block (a dashed outline over a faint ground); the grid's plan block is
 * a raised chip. Never colour alone: every tone also carries its note text.
 */
export function blockToneStyles(theme: Theme, tone: ScheduleBlockTone, dashedPlan = false): CSSObject {
  const paint = blockTonePaint(theme, tone, groundsOf(theme), dashedPlan);
  return {
    backgroundColor: paint.background,
    color: paint.ink,
    border: `1px ${paint.dashed ? 'dashed' : 'solid'} ${paint.border}`,
  };
}

/**
 * A break inside a block (a meal break): the page's own ground with diagonal
 * stripes of a mark, opaque, so the block reads as CUT there in any tone, light
 * or dark. `stripe` / `period` are CSS lengths (a stripe and the stripe plus
 * its gap). The ruler's stripes are the disabled action colour, which its
 * block's own words are read on; the grid passes the quiet mark of the page
 * (`markOnPage`), and keeps the stripes out of the hours where they would read
 * lower there (`readsOnHatch`).
 */
export function breakHatch(theme: Theme, stripe: string, period: string, ink: string = theme.palette.action.disabled): string {
  const ground = theme.palette.background.default;
  return `repeating-linear-gradient(135deg, ${ink} 0, ${ink} ${stripe}, ${ground} ${stripe}, ${ground} ${period}), ${ground}`;
}
