import type { Theme } from '@mui/material/styles/index.js';

import { brandAccent } from './Avatar.metrics';
import { absoluteInk, controlNeutral } from '../../../tokens/ink';

const STATUS = { success: 'success', warning: 'warning', info: 'info', danger: 'error' } as const;

/**
 * The ground behind the web Avatar's initials and the words on it, a colour it has not being `primary`. `Chip` reads it
 * too, for an Avatar inside it.
 */
export const avatarPaint = (theme: Theme, color: string): { ground: string; words: string } => {
  const { palette } = theme;
  const status = STATUS[color as keyof typeof STATUS];
  const brand = color === 'secondary' ? color : 'primary';
  const { main, contrastText } = status ? palette[status] : color === 'neutral' ? controlNeutral(theme) : brandAccent(theme, brand, palette[brand]);
  return { ground: main, words: contrastText ?? absoluteInk(theme).white };
};
