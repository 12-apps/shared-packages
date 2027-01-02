import type { InkTheme } from '../../../tokens/ink-for';
import { RAISED_PAPER_LIFT } from '../../../tokens/raised-paper.core';
import { maybeOver } from '../../../tokens/role-paint';
import { statedMark, statedWord } from '../../../tokens/words-on-fill';

/** `ink` held on a step's card: its paper, lightened or not as MUI draws one by night, at rest and under the hover wash. */
export const onStepCard = (theme: InkTheme & { palette: { action: { hover: string } } }, ink: string, as: 'text' | 'nonText' = 'text'): string => {
  const over = [theme.palette.background.paper, RAISED_PAPER_LIFT, maybeOver(theme.palette.action.hover)];
  return as === 'nonText' ? statedMark(theme, ink, over) : statedWord(theme, ink, over);
};
