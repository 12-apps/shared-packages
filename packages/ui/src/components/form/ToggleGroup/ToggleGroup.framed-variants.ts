import type { Theme } from '@mui/material/styles/index.js';

import type { ToggleGroupBaseProps } from './ToggleGroup.base';
import { chosenSx } from './ToggleGroup.chosen';
import { FRAMED_STACK_GAP } from './ToggleGroup.metrics';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { rem } from '../../../tokens/relative';
import { surfaces } from '../../../tokens/surfaces';

/**
 * What the `framed` look draws differently when asked (FUT-9158): the raised
 * frame, the inverse choice, the icon above the label and the parts that never
 * shrink under their label. Every function returns nothing for a prop left
 * unset, so a framed control without them keeps its rules as they were.
 */
type Sx = Record<string, unknown>;

type VariantProps = Pick<ToggleGroupBaseProps, 'look' | 'frame' | 'iconPosition'> & { selection?: unknown };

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

/** An unchosen part on the raised surface; `framedRestSx`'s wash under a hovering pointer stays over it. */
function raisedRestSx(theme: Theme): Sx {
  const rest = { backgroundColor: surfaces(theme).raised, color: theme.palette.text.primary };
  return { ...rest, '&:hover': rest };
}

/**
 * The inverse choice: the body ink as the ground and the page ground as the
 * ink, the pair `Box bg="inverse"` and `Text ink="inverseDefault"` draw, held
 * under the pointer and under keyboard focus. A focused part, chosen or not,
 * is outlined in the body ink, and MUI's focus ripple is not drawn: it washed
 * out the chosen label.
 */
function inverseChosenSx(theme: Theme): Sx {
  const { palette } = theme;
  return {
    ...chosenSx(theme, palette.text.primary, { backgroundColor: palette.text.primary, color: palette.background.default }),
    '&.Mui-focusVisible .MuiTouchRipple-root': { display: 'none' },
  };
}

/** The icon above the label; the label takes its part's width, so a long one still ends in an ellipsis. */
const stackedSx = (theme: Theme) => ({
  content: { flexDirection: 'column', gap: rem(theme, FRAMED_STACK_GAP) },
  label: { maxWidth: '100%' },
});

const NONE = {} as const;

/**
 * A framed part's variants, each spread where the part's own rule is: `rest`
 * after the paper ground, `chosen` after the selection's rules and before the
 * disabled ones, `content` and `label` on the label row. All empty under
 * another look.
 */
export function framedVariants(theme: Theme, props: VariantProps): { rest: Sx; chosen: Sx; content: Sx; label: Sx } {
  if (props.look !== 'framed') return { rest: NONE, chosen: NONE, content: NONE, label: NONE };
  const stacked = props.iconPosition === 'top' ? stackedSx(theme) : undefined;
  return {
    rest: props.frame === 'raised' ? raisedRestSx(theme) : NONE,
    chosen: props.selection === 'inverse' ? inverseChosenSx(theme) : NONE,
    content: stacked?.content ?? NONE,
    label: stacked?.label ?? NONE,
  };
}
