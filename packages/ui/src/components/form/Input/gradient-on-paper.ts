import type { CSSObject, Theme } from '@mui/material/styles';

import { inkOnPaint, type Paints } from '../../../tokens/painted-ground';
import { roleWord } from '../../../tokens/role-paint';

/**
 * A field on a `Paper` (a dialog, a popover, a card), for a selector of the web. The paper is painted over what a field lays
 * behind itself. A drawer's is not: it is a stacking context of its own.
 */
export const ON_PAPER = '.MuiPaper-root:not(.MuiDrawer-paper) &';

/** The label of a gradient field in error on a paper, where no ring crosses it: held on the paper and on the fill it stands half on. */
export const errorLabelOnPaper = (theme: Theme, paints: Paints): CSSObject => {
  const { error } = theme.palette;
  return {
    [ON_PAPER]: {
      '& .MuiInputLabel-root.Mui-error:not(.Mui-disabled)': { color: inkOnPaint(theme, { ink: roleWord(error), paints, typed: error.main, straddles: true }) },
    },
  };
};
