import type { Theme } from '@mui/material/styles/index.js';

import { rem } from '../../../tokens/scales';

import { NOT_LIVE_LABEL_WEIGHT } from './SectionNav.parts';

/** What a bar slot's label looks like depends on. */
interface SlotLabelState {
  lit: boolean;
  /** Disabled, dimmed or loading: drawn at a regular weight, never faded. */
  notLive: boolean;
  compact: boolean;
  animate: boolean;
}

/** A bar slot's label weight: regular when not live, bold when lit, semibold otherwise. */
function slotLabelWeight({ lit, notLive }: SlotLabelState): number {
  if (notLive) return NOT_LIVE_LABEL_WEIGHT;
  return lit ? 700 : 600;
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
    lineHeight: 1.3,
    fontWeight: slotLabelWeight(state),
    color: state.lit ? 'text.primary' : 'inherit',
    ...labelFoldSx(theme, state.compact, state.animate),
  };
}
