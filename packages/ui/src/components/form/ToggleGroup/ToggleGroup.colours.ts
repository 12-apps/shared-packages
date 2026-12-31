import type { Theme } from '@mui/material/styles/index.js';

import type { ToggleGroupProps } from './ToggleGroup.types';
import type { FillRole } from '../../../tokens/brand-fill';
import { controlNeutral } from '../../../tokens/ink';
import { surfaces } from '../../../tokens/surfaces';
import { type GroupColours, type GroupRequest, toggleGroupColours } from '../../../tokens/toggle-group-paint';

/** The role `color` names; one the theme does not know is `primary`. */
export function roleOf(theme: Theme, color: ToggleGroupProps['color'] = 'primary'): Pick<GroupRequest, 'color' | 'role'> {
  if (color === 'neutral') return { color, role: controlNeutral(theme) };
  const known = theme.palette[color === 'danger' ? 'error' : (color as 'primary')] as FillRole | undefined;
  const role = known ?? theme.palette.primary;
  return { color: known ? color : 'primary', role: { ...role, dark: role.dark ?? role.main, light: role.light ?? role.main } };
}

/** A tint is the grouped look's; another draws it filled. */
const tintOf = (look: ToggleGroupProps['look']): GroupRequest['selection'] => (look === 'grouped' ? 'outlined' : 'fill');

type LookProps = Pick<ToggleGroupProps, 'color' | 'look' | 'tone' | 'frame' | 'glass' | 'gradient' | 'selection'>;

/** Every colour of the group on what lies around it. */
export function coloursOf(theme: Theme, { color, look = 'grouped', tone, frame, glass, gradient, selection }: LookProps): GroupColours {
  return toggleGroupColours(theme, {
    ...roleOf(theme, color),
    look,
    tone,
    glass,
    gradient,
    selection: typeof selection === 'function' ? tintOf(look) : selection,
    frame: frame === 'raised' ? surfaces(theme).raised : undefined,
    // MUI writes a bare button of this kind in the icon ink.
    word: look === 'grouped' ? theme.palette.action.active : undefined,
  });
}
