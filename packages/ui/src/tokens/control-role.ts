import type { Theme } from '@mui/material/styles/index.js';

import type { FillRole } from './brand-fill';
import { controlNeutral } from './ink';
import type { ControlRole } from './toggle-paint';

/** The role `color` names on MUI's theme: `danger` is its `error`, `neutral` the controls' greys, and one it does not know is `primary`. */
export function controlRole(theme: Theme, color: string = 'primary'): ControlRole {
  if (color === 'neutral') return { color, role: controlNeutral(theme) };
  const known = theme.palette[color === 'danger' ? 'error' : (color as 'primary')] as FillRole | undefined;
  const role = known ?? theme.palette.primary;
  return { color: known ? color : 'primary', role: { ...role, dark: role.dark ?? role.main, light: role.light ?? role.main } };
}
