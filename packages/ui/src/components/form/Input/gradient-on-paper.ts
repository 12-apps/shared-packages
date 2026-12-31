import type { CSSObject, Theme } from '@mui/material/styles';

import { FLOATING_LABEL, gradientStops, INPUT_GRADIENT } from './Input.metrics';

import { fillOf, inkOnPaint, type Paints } from '../../../tokens/painted-ground';
import { rem } from '../../../tokens/relative';
import { roleWord } from '../../../tokens/role-paint';

/**
 * A field on a `Paper` (a dialog, a popover, a card), for a selector of the web. The paper is painted over what a field lays
 * behind itself. A drawer's is not: it is a stacking context of its own.
 */
export const ON_PAPER = '.MuiPaper-root:not(.MuiDrawer-paper) &';

/** Every lifted label but a disabled one, whose faded ink reads better on the ring. */
const LIFTED = '& .MuiInputLabel-shrink:not(.Mui-disabled)';

/**
 * A strip of the field's own ground behind its lifted label, half a pixel past the ring on both sides, so the ring stops at the
 * word as an outline does at its notch. The lift is written here too, through the type scale the ring's width goes through: MUI
 * writes it in plain pixels, and the two would part in a denser theme.
 */
const stripAtTheRing = (theme: Theme): CSSObject => {
  const { scale, shrink } = FLOATING_LABEL;
  const strip = (color: string): string => `linear-gradient(${color} 0 0)`;
  const beside = (px: number): string => rem(theme, (INPUT_GRADIENT.borderWidth + px) / scale);
  return {
    transform: `translate(${rem(theme, shrink.x)}, ${rem(theme, shrink.y)}) scale(${scale})`,
    backgroundImage: [gradientStops(theme, 'rest')[0], theme.palette.background.paper].map(strip).join(', '),
    backgroundSize: `100% ${beside(1)}`,
    backgroundPosition: `0 ${beside(-shrink.y - 0.5)}`,
    backgroundRepeat: 'no-repeat',
  };
};

/**
 * The label of a gradient field. On the page the ring lies over the fill and would cross the lifted word, which brings a
 * {@link stripAtTheRing}; a `floating` one has a paper of its own. On a paper no ring crosses it, and in error it is held on
 * the paper and on the fill it stands half on.
 */
export const gradientLabelStyles = (theme: Theme, paints: Paints, floating?: boolean): CSSObject => {
  const { error } = theme.palette;
  const ringed = !floating && !fillOf(theme);
  return {
    ...(ringed ? { [LIFTED]: stripAtTheRing(theme) } : {}),
    [ON_PAPER]: {
      ...(ringed ? { [LIFTED]: { backgroundImage: 'none' } } : {}),
      '& .MuiInputLabel-root.Mui-error:not(.Mui-disabled)': { color: inkOnPaint(theme, { ink: roleWord(error), paints, typed: error.main, straddles: true }) },
    },
  };
};
