import type { Theme } from '@mui/material/styles/index.js';

import { paintSx } from './ToggleGroup.chosen';
import { FRAMED_FRAME } from './ToggleGroup.metrics';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { rem } from '../../../tokens/relative';
import type { GroupColours } from '../../../tokens/toggle-group-paint';

/**
 * The `framed` look (FUT-8176): the grouped parts inside one hairline frame.
 * A grid of equal columns, not a flex row: a control that hugs its parts
 * (`fullWidth={false}`) then takes the widest part's width for every one.
 */
export function framedFrameSx(theme: Theme, fullWidth: boolean): Record<string, unknown> {
  return {
    display: fullWidth ? 'grid' : 'inline-grid',
    gridAutoFlow: 'column',
    gridAutoColumns: 'minmax(0, 1fr)',
    boxSizing: 'border-box',
    width: fullWidth ? '100%' : 'auto',
    maxWidth: '100%',
    ...(fullWidth ? {} : { alignSelf: 'flex-start' }),
    padding: rem(theme, FRAMED_FRAME.padding),
    border: `${FIELD_BORDER_WIDTH}px solid ${theme.palette.divider}`,
    borderRadius: rem(theme, FRAMED_FRAME.radius),
    backgroundColor: theme.palette.background.paper,
  };
}

/**
 * One part's box. Its side padding is two spacers, not `padding`: in a narrow
 * part they give their room to the label before it is cut, which padding
 * never does. `gap` is the grouped part's own side margin: MUI takes it away
 * from a chosen part after a chosen one (`multiple`), which would leave the
 * parts unequal.
 */
export function framedPartSx(sidePadding: string, gap: string): Record<string, unknown> {
  const spacer = { content: '""', flex: '0 1 auto', width: sidePadding, minWidth: 0 };
  return {
    minWidth: 0,
    paddingLeft: 0,
    paddingRight: 0,
    whiteSpace: 'nowrap',
    '&::before': spacer,
    '&::after': spacer,
    // One class more than MUI's own rule, so it wins wherever the two are written.
    '.MuiToggleButtonGroup-root > .MuiToggleButton-root.Mui-selected + &.MuiToggleButton-root.Mui-selected': { marginLeft: gap },
  };
}

/** The label row: it never shrinks for the spacers, and never passes its part. */
export const FRAMED_CONTENT_SX = {
  flex: '0 0 auto',
  maxWidth: '100%',
  minWidth: 0,
  overflow: 'hidden',
  // The label is what gives way: an icon keeps its size.
  '& > svg': { flexShrink: 0 },
} as const;

/** The label's own box, so a label too long for its part ends in an ellipsis. */
export const FRAMED_LABEL_SX = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' } as const;

/**
 * An unchosen part: the frame's ground and the text ink, washed in the theme's
 * `action.hover` under a pointer that hovers. A tap leaves `:hover` on, so on
 * a touch screen it repeats the resting paint.
 */
export function framedRestSx({ rest, hover }: GroupColours): Record<string, unknown> {
  const resting = { backgroundColor: rest.ground, color: rest.ink };
  return {
    ...resting,
    '&:hover': resting,
    '@media (hover: hover)': { '&:hover': { backgroundColor: hover.ground, color: hover.ink } },
  };
}

/** A disabled part reads disabled, the chosen one included, as in `segmented` (FUT-3830). */
export function framedDisabledSx({ off, chosenOff }: GroupColours): Record<string, unknown> {
  return {
    // No border: MUI rings a disabled button, which no other part of this frame has.
    '&.Mui-disabled': { border: 0, ...paintSx(off) },
    '&.Mui-selected.Mui-disabled': paintSx(chosenOff),
  };
}
