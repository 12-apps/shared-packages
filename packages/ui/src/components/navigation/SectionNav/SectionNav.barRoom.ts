import type { Theme } from '@mui/material/styles';

import { rem } from '../../../tokens/scales';

import { menuCount } from './SectionNav.helpers';
import { RAISED_SIDE_UNITS, SLOT_ICON_SIZE, SLOT_PILL, sectionNavBarMetrics } from './SectionNav.metrics';
import { countRoom } from './SectionNav.room';
import type { SectionNavProps } from './SectionNav.types';

/**
 * The widths that keep the last slot's count inside the bar; none where it has
 * no count, and nothing moves where the count already fits. Beside a raised
 * button the other slots keep a pill's width, or an equal share of a bar too
 * narrow for that, and the button's column (the bar's one `div`) may shrink to
 * the button, so its caption is what gives way.
 */
export function countRoomSx(
  theme: Theme,
  { destinations, primary, more, compact }: Pick<SectionNavProps, 'destinations' | 'primary' | 'more'> & { compact: boolean },
): Record<string, unknown> {
  const room = countRoom(more ? menuCount(more) : destinations.at(-1)?.badge);
  if (room === undefined) return {};
  const others = destinations.length - (more ? 0 : 1);
  const sides = theme.spacing(2 * SLOT_PILL.sideUnits);
  const last = `${sides} + ${rem(theme, room)}`;
  const button = `${theme.spacing(2 * RAISED_SIDE_UNITS)} + ${rem(theme, sectionNavBarMetrics(compact).raisedSize)}`;
  return {
    ...(primary ? { '& > div': { flexShrink: 1, boxSizing: 'border-box', minWidth: `calc(${button})` } } : {}),
    ...(primary && others > 0
      ? { '& > :not(div)': { minWidth: `min(${sides} + ${rem(theme, SLOT_ICON_SIZE)}, (100% - (${last} + ${button})) / ${others})` } }
      : {}),
    '& > :last-child': { minWidth: `calc(${last})` },
  };
}
