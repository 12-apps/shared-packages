import type { Theme } from '@mui/material/styles/index.js';

import type { BadgePalette } from './Badge.styles';
import { themeHoverFill } from '../../../tokens/contrast';
import { absoluteInk } from '../../../tokens/ink';

/**
 * The `gradient` badge: from the role's `main` to its `hover`, in the role's own
 * ink. It ran to `dark` under white, which a dark theme's lighter fill does not
 * carry (FUT-8028).
 */
export function badgeGradient(theme: Theme, { main, dark = main, contrastText, hover }: BadgePalette): { run: string; ink: string } {
  const ink = contrastText || absoluteInk(theme).white;
  const end = themeHoverFill(theme, { main, dark, contrastText: ink, hover });
  return { run: `linear-gradient(135deg, ${main} 0%, ${end} 100%)`, ink };
}
