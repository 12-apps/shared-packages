import type { ContrastLevel } from '../../../tokens/contrast.core';
import { inkFor, type InkTheme } from '../../../tokens/ink-for';
import { RAISED_PAPER_LIFT } from '../../../tokens/raised-paper.core';
import { maybeOver } from '../../../tokens/role-paint';

/** `ink` held on a step's card: its paper, lightened or not as MUI draws one by night, at rest and under the hover wash. */
export const onStepCard = (theme: InkTheme & { palette: { action: { hover: string } } }, ink: string, as: ContrastLevel = 'text'): string =>
  inkFor(theme, { ink, as, on: [RAISED_PAPER_LIFT, maybeOver(theme.palette.action.hover)] });
