import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { fillInk } from './Avatar.ink';
import { brandAccent, statusAccent } from './Avatar.metrics';
import { absoluteInk, controlNeutral } from '../../../tokens/ink';
import type { PaintedRole } from '../../../tokens/role-paint';

const STATUS = { success: 'success', warning: 'warning', info: 'info', danger: 'error' } as const;

/**
 * The ground behind the web Avatar's initials and the words on it, a colour it has not being `primary`. `Chip` reads it
 * too, for an Avatar inside it.
 */
export const avatarPaint = (theme: Theme, color: string): { ground: string; words: string } => {
  const { palette } = theme;
  const status = STATUS[color as keyof typeof STATUS];
  const brand = color === 'secondary' ? color : 'primary';
  const held = color === 'neutral' ? controlNeutral(theme) : status && palette[status];
  const { main, contrastText } = held ? statusAccent(theme, held) : brandAccent(theme, brand, palette[brand]);
  return { ground: main, words: contrastText ?? absoluteInk(theme).white };
};

/** The role an avatar's glow and focus ring are drawn in. The grey has the body ink for a word. */
export const avatarRole = (theme: Theme, color: string): PaintedRole => {
  const { palette } = theme;
  if (color === 'neutral') return { main: controlNeutral(theme).main, ink: palette.text.primary };
  return palette[STATUS[color as keyof typeof STATUS] ?? (color === 'secondary' ? color : 'primary')];
};

/**
 * The disc at rest and its ink. The accent is declared before the host's `fill`: a browser drops a colour it cannot
 * read, and the accent then stays, as it does under an inline style. The ink is the one that reads on the `fill`.
 */
export const avatarRest = (theme: Theme, { ground, words }: ReturnType<typeof avatarPaint>, fill: string | undefined): CSSObject => ({
  backgroundColor: fill ? [ground, fill] : ground,
  color: fillInk(theme, words, fill),
});
