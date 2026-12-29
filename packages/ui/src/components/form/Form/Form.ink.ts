import type { Theme } from '@mui/material/styles/index.js';

import { dialogPaper } from '../../../tokens/dialog-paper';
import { roleWordOver } from '../../../tokens/role-paint';

/** The error's words in a form: a dark dialog lifts its paper, and a red held on the card alone read 3.13:1 there (FUT-7907). */
export const errorTextInk = (theme: Theme): string => roleWordOver(theme, theme.palette.error, dialogPaper(theme));
