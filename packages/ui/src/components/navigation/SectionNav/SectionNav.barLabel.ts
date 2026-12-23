import type { Theme } from '@mui/material/styles/index.js';

import { rem } from '../../../tokens/scales';

import { LABEL_LINE_HEIGHT, slotLabelWeight } from './SectionNav.metrics';

/** What a bar slot's label looks like depends on. */
interface SlotLabelState {
  lit: boolean;
  /** Disabled, dimmed or loading: drawn at a regular weight, never faded. */
  notLive: boolean;
  compact: boolean;
  animate: boolean;
}

/**
 * The label folding away in a compact bar: it shrinks to no height and fades
 * while the bar shrinks, rather than leaving in one frame. Never `display:
 * none` — it is still the slot's accessible name. With reduced motion it
 * simply goes.
 */
function labelFoldSx(theme: Theme, compact: boolean, animate: boolean): Record<string, unknown> {
  return {
    maxHeight: compact ? 0 : rem(theme, 24),
    opacity: compact ? 0 : 1,
    transition: animate
      ? theme.transitions.create(['max-height', 'opacity'], { duration: theme.transitions.duration.shorter })
      : 'none',
    '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
  };
}

/** A bar slot's label: one line, ellipsed, its weight saying whether the slot is live. */
export function slotLabelSx(theme: Theme, state: SlotLabelState): Record<string, unknown> {
  return {
    maxWidth: '100%',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    lineHeight: LABEL_LINE_HEIGHT,
    fontWeight: slotLabelWeight(state),
    color: state.lit ? 'text.primary' : 'inherit',
    ...labelFoldSx(theme, state.compact, state.animate),
  };
}
