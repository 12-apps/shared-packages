import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { muiFilledTint } from './focused-label';
import { frostedPaper } from './frosted-paper';
import { activeEdge, errorWordStyles, placeholderStyles } from './Input/Input.styles';

import { fieldEdge } from '../../tokens/field-edge';
import { fieldControlStyles } from '../../tokens/field-height';
import { fieldRadius } from '../../tokens/field-radius';
import { glassOf } from '../../tokens/glass';
import { edgeOnPaint, type Paints } from '../../tokens/painted-ground';
import { rem } from '../../tokens/relative';
import { roleGradient, roleHalo } from '../../tokens/role-paint';

/** The frosted outlined field and the menu under it, which AddressAutocomplete and PhoneInput both draw. */

/** How much of the paper each pane keeps, from its first corner to its last. */
const PANES = { rest: [0.8, 0.6], hover: [0.9, 0.7], menu: [0.98, 0.95] } as const;

const corners = (theme: Theme, of: keyof typeof PANES): string[] => PANES[of].map((share) => glassOf({ color: theme.palette.background.paper, share }));

const pane = (theme: Theme, of: keyof typeof PANES): string => roleGradient(135, ...corners(theme, of));

const blurred = (theme: Theme, px: number): CSSObject => ({
  backdropFilter: `blur(${rem(theme, px)})`,
  WebkitBackdropFilter: `blur(${rem(theme, px)})`,
});

/** Every colour the field paints under its words, in all its states: the panes, MUI's own `filled` grey, or none. */
export const paintsOf = (theme: Theme, field?: string): Paints => {
  if (field === 'frosted') return [[...corners(theme, 'rest'), ...corners(theme, 'hover'), frostedPaper(theme)]];
  return field === 'filled' ? [[muiFilledTint(theme, 'rest'), muiFilledTint(theme, 'hover')]] : [];
};

/** The words a MUI text field draws itself, held on what it paints: its value and placeholder, and its label and helper text. `field` is its MUI variant, or `frosted`. `FieldLabel` holds the focused label. */
export const fieldWordStyles = (theme: Theme, field?: string): CSSObject[] => {
  const paints = paintsOf(theme, field);
  return [placeholderStyles(theme, paints), errorWordStyles(theme, paints)];
};

export const frostedFieldStyles = (theme: Theme): CSSObject => ({
  ...fieldControlStyles(theme),
  '& .MuiOutlinedInput-root': {
    borderRadius: fieldRadius(theme),
    background: pane(theme, 'rest'),
    ...blurred(theme, 10),
    border: `1px solid ${edgeOnPaint(theme, fieldEdge(theme), [corners(theme, 'rest')])}`,
    transition: theme.transitions.create(['border-color', 'box-shadow', 'background']),
    '&:hover': {
      background: pane(theme, 'hover'),
      borderColor: activeEdge(theme, [corners(theme, 'hover')]),
    },
    '&.Mui-focused': {
      background: frostedPaper(theme),
      // The halo is decoration: this line is what marks the focus.
      borderColor: activeEdge(theme, [frostedPaper(theme)], fieldEdge(theme)),
      boxShadow: `0 0 0 ${rem(theme, 2)} ${roleHalo(theme.palette.primary, 0.25)}`,
    },
    '& fieldset': {
      border: 'none',
    },
  },
});

export const frostedMenuStyles = (theme: Theme): CSSObject => ({
  background: pane(theme, 'menu'),
  ...blurred(theme, 20),
  border: `1px solid ${glassOf({ color: theme.palette.divider, share: 0.18 })}`,
});
