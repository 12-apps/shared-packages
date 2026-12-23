import type { Theme } from '@mui/material/styles/index.js';

import type { BadgePalette } from './Badge.styles';
import { absoluteInk } from '../../../tokens/ink';
import { solidRole } from '../../../tokens/palette-role';

/**
 * The `gradient` badge: from the role's `main` to its `hover`, in the role's own
 * ink. It ran to `dark` under white, which a dark theme's lighter fill does not
 * carry (FUT-8028).
 */
export function badgeGradient(theme: Theme, { main, dark = main, contrastText, hover, declared }: BadgePalette): { run: string; ink: string } {
  const role = solidRole(theme, { main, dark, contrastText: contrastText || absoluteInk(theme).white, hover, declared });
  return { run: `linear-gradient(135deg, ${role.main} 0%, ${role.hover} 100%)`, ink: role.contrastText };
}
