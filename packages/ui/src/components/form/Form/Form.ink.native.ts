import { dialogPaper } from '../../../tokens/dialog-paper';
import { wordOnPaint } from '../../../tokens/painted-ground';
import { roleWordOver } from '../../../tokens/role-paint';
import type { UiTheme } from '../../../tokens/theme';

/** The danger's words in a form, over the paper `Form.ink.ts` holds the web's on: one colour on both renderers. */
export const errorTextInk = (theme: UiTheme): string =>
  wordOnPaint(theme, roleWordOver(theme, theme.palette.danger, dialogPaper(theme)), [], theme.palette.danger.main);
