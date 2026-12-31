import type { Theme } from '@mui/material/styles/index.js';

import { cardColours, type SurfaceFlags } from './RadioGroup.styles';
import type { PartPaint } from '../../../tokens/page-around';

/** What a card paints under what the caller puts inside, for `OnPage`: its paper, or the see-through look of a chosen or a glass one. */
export function radioCardPaint(theme: Theme, flags: SurfaceFlags): PartPaint {
  const { layers } = cardColours(theme, flags);
  return layers ? { veil: true, layers } : {};
}
