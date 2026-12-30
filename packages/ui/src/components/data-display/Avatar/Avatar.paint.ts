import type { Theme } from '@mui/material/styles/index.js';

import { type AvatarAccent, brandAccent } from './Avatar.metrics';
import { absoluteInk, controlNeutral } from '../../../tokens/ink';

/** The ground behind the web Avatar's initials and their ink. `Chip` reads it too, for an Avatar inside it. */
export const avatarPaint = (theme: Theme, color: string): AvatarAccent => {
  const { palette } = theme;
  const colorMap: Record<string, { main: string; contrastText?: string }> = {
    secondary: brandAccent(theme, 'secondary', palette.secondary),
    success: palette.success,
    warning: palette.warning,
    info: palette.info,
    // `danger`, not `error`. This map was keyed on MUI's word while the prop
    // took the house one, so `danger` matched nothing and fell through to
    // primary — a red avatar rendering blue, silently.
    danger: palette.error,
    neutral: controlNeutral(theme),
  };
  const { main, contrastText } = colorMap[color] ?? brandAccent(theme, 'primary', palette.primary);
  return { main, contrastText: contrastText ?? absoluteInk(theme).white };
};
