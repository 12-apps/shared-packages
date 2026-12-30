import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { focusedLabelStyles, type LabelledField } from './focused-label';
import { errorWordStyles, placeholderStyles } from './Input/Input.styles';

import { fieldEdge } from '../../tokens/field-edge';
import { fieldControlStyles } from '../../tokens/field-height';
import { fieldRadius } from '../../tokens/field-radius';
import { glassOf } from '../../tokens/glass';
import { rem } from '../../tokens/relative';
import { roleGradient, roleHalo, roleMark } from '../../tokens/role-paint';

/** The frosted outlined field and the menu under it, which AddressAutocomplete and PhoneInput both draw. */

/** How much of the paper each pane keeps, from its first corner to its last. */
const PANES = { rest: [0.8, 0.6], hover: [0.9, 0.7], menu: [0.98, 0.95] } as const;

const pane = (theme: Theme, of: keyof typeof PANES): string =>
  roleGradient(135, ...PANES[of].map((share) => glassOf({ color: theme.palette.background.paper, share })));

const blurred = (theme: Theme, px: number): CSSObject => ({
  backdropFilter: `blur(${rem(theme, px)})`,
  WebkitBackdropFilter: `blur(${rem(theme, px)})`,
});

/** The words a MUI text field draws itself: its value and placeholder, held on the pane where it hides least, and its label and helper text. */
export const fieldWordStyles = (theme: Theme, variant?: LabelledField): CSSObject[] => [
  placeholderStyles(theme, glassOf({ color: theme.palette.background.paper, share: PANES.rest[1] })),
  focusedLabelStyles(theme, variant),
  errorWordStyles(theme),
];

export const frostedFieldStyles = (theme: Theme): CSSObject => ({
  ...fieldControlStyles(theme),
  '& .MuiOutlinedInput-root': {
    borderRadius: fieldRadius(theme),
    background: pane(theme, 'rest'),
    ...blurred(theme, 10),
    border: `1px solid ${fieldEdge(theme)}`,
    transition: theme.transitions.create(['border-color', 'box-shadow', 'background']),
    '&:hover': {
      background: pane(theme, 'hover'),
      borderColor: roleMark(theme, theme.palette.primary),
    },
    '&.Mui-focused': {
      background: theme.palette.background.paper,
      // The halo is decoration: this line is what marks the focus.
      borderColor: roleMark(theme, theme.palette.primary),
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
