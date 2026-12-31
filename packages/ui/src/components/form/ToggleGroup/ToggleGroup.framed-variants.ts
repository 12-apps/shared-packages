import type { Theme } from '@mui/material/styles/index.js';

import type { ToggleGroupBaseProps } from './ToggleGroup.base';
import { FRAMED_STACK_GAP } from './ToggleGroup.metrics';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { rem } from '../../../tokens/relative';
import { surfaces } from '../../../tokens/surfaces';

/**
 * What the `framed` look draws differently when asked (FUT-9158): the raised
 * frame, the icon above the label and the parts that never shrink under their
 * label. Every function returns nothing for a prop left
 * unset, so a framed control without them keeps its rules as they were.
 */
type Sx = Record<string, unknown>;

type VariantProps = Pick<ToggleGroupBaseProps, 'look' | 'iconPosition'>;

/**
 * Over `framedFrameSx`: the raised surface and its on-sunken edge
 * (`frame="raised"`), and columns as wide as the widest label in a frame that
 * is never narrower than they are (`partMinWidth="content"`).
 */
export function framedFrameVariantSx(
  theme: Theme,
  frame: ToggleGroupBaseProps['frame'],
  partMinWidth: ToggleGroupBaseProps['partMinWidth'],
): Sx {
  const role = surfaces(theme);
  return {
    ...(frame === 'raised'
      ? { border: `${FIELD_BORDER_WIDTH}px solid ${role.borderOnSunken}`, backgroundColor: role.raised }
      : {}),
    ...(partMinWidth === 'content' ? { gridAutoColumns: 'minmax(max-content, 1fr)', minWidth: 'fit-content' } : {}),
  };
}

/** The icon above the label; the label takes its part's width, so a long one still ends in an ellipsis. */
const stackedSx = (theme: Theme) => ({
  content: { flexDirection: 'column', gap: rem(theme, FRAMED_STACK_GAP) },
  label: { maxWidth: '100%' },
});

const NONE = {} as const;

/** A framed part's stacked label row, spread on it and on its label; empty under another look. */
export function framedVariants(theme: Theme, props: VariantProps): { content: Sx; label: Sx } {
  return props.look === 'framed' && props.iconPosition === 'top' ? stackedSx(theme) : { content: NONE, label: NONE };
}
