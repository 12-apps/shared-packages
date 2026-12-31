import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { muiFilledDisabled, muiFilledStyles, muiFilledTint } from './focused-label';
import { frostedCorners, frostedPaper, paperCorners } from './frosted-paper';
import { activeEdge, disabledWordStyles, errorEdge, errorWordStyles, outlineOnFill, placeholderStyles } from './Input/Input.styles';
import { underlineStyles } from './Input/Input.underline';

import { type DisabledGround, disabledFieldTints } from '../../tokens/disabled-field';
import { fieldEdge } from '../../tokens/field-edge';
import { fieldControlStyles } from '../../tokens/field-height';
import { fieldRadius } from '../../tokens/field-radius';
import { glassOf } from '../../tokens/glass';
import { edgeOnPaint, fillOf, type Paints } from '../../tokens/painted-ground';
import { rem } from '../../tokens/relative';
import { roleGradient, roleHalo } from '../../tokens/role-paint';

/** The frosted outlined field and the menu under it, which AddressAutocomplete and PhoneInput both draw. */

const pane = (corners: readonly string[]): string => roleGradient(135, ...corners);

const blurred = (theme: Theme, px: number): CSSObject => ({
  backdropFilter: `blur(${rem(theme, px)})`,
  WebkitBackdropFilter: `blur(${rem(theme, px)})`,
});

/** Every colour the field paints under its words, in all its states: the panes, MUI's own `filled` grey, or none. */
export const paintsOf = (theme: Theme, field?: string): Paints => {
  if (field === 'frosted') return [[...frostedCorners(theme, 'rest'), ...frostedCorners(theme, 'hover'), frostedPaper(theme)]];
  return field === 'filled' ? [[muiFilledTint(theme, 'rest'), muiFilledTint(theme, 'hover')]] : [];
};

/** What the field lies on while disabled. */
export const disabledGroundOf = (theme: Theme, field?: string): DisabledGround => {
  if (field === 'frosted') return { own: paperCorners(theme, 'rest'), given: frostedCorners(theme, 'rest') };
  return field === 'filled' ? muiFilledDisabled(theme) : { own: [], given: [] };
};

/** The edges inside a filled `Box`, where MUI's own can vanish: all of an outlined field, and the one of a frosted field in error, whose label may have no red left to read in. */
const edgeStyles = (theme: Theme, field?: string): CSSObject => {
  if (!fillOf(theme) || field === 'filled') return {};
  if (field !== 'frosted') return { '& .MuiOutlinedInput-root': outlineOnFill(theme) };
  return { '& .MuiOutlinedInput-root.Mui-error:not(.Mui-disabled)': { borderColor: errorEdge(theme, paintsOf(theme, field)) } };
};

/** The underline of MUI's own `filled` field, on the grey it paints. */
const muiUnderline = (theme: Theme): CSSObject => {
  const tints = (state: 'rest' | 'hover' | 'focused'): string[] => [muiFilledTint(theme, state === 'hover' ? 'hover' : 'rest')];
  return { '& .MuiFilledInput-root': underlineStyles(theme, { tints, disabled: muiFilledDisabled(theme) }) };
};

/** The words a MUI text field draws itself, held on what it paints (and MUI's own grey, where that gives way): its value and placeholder, and its label and helper text. `field` is its MUI variant, or `frosted`. `FieldLabel` holds the focused label. */
export const fieldWordStyles = (theme: Theme, field?: string): CSSObject[] => {
  const paints = paintsOf(theme, field);
  return [...(field === 'filled' ? [muiFilledStyles(theme), muiUnderline(theme)] : []), placeholderStyles(theme, paints), errorWordStyles(theme, paints), edgeStyles(theme, field), disabledWordStyles(theme, disabledGroundOf(theme, field))];
};

/** The pane of a disabled field, where the one of its other states gave way. Written after them. */
const disabledPane = (theme: Theme): CSSObject => {
  const ground = disabledGroundOf(theme, 'frosted');
  return ground.own.join() === ground.given.join() ? {} : { '&.Mui-disabled': { background: pane(disabledFieldTints(theme, ground)) } };
};

export const frostedFieldStyles = (theme: Theme): CSSObject => ({
  ...fieldControlStyles(theme),
  '& .MuiOutlinedInput-root': {
    borderRadius: fieldRadius(theme),
    background: pane(frostedCorners(theme, 'rest')),
    ...blurred(theme, 10),
    border: `1px solid ${edgeOnPaint(theme, fieldEdge(theme), [frostedCorners(theme, 'rest')])}`,
    transition: theme.transitions.create(['border-color', 'box-shadow', 'background']),
    '&:hover': {
      background: pane(frostedCorners(theme, 'hover')),
      borderColor: activeEdge(theme, [frostedCorners(theme, 'hover')]),
    },
    '&.Mui-focused': {
      background: frostedPaper(theme),
      // The resting line, held on this paper: the label lies across it, and a line in the primary would strike the word
      // through in its own colour. The halo and the label's ink mark the focus.
      borderColor: edgeOnPaint(theme, fieldEdge(theme), [frostedPaper(theme)]),
      boxShadow: `0 0 0 ${rem(theme, 2)} ${roleHalo(theme.palette.primary, 0.25)}`,
    },
    ...disabledPane(theme),
    '& fieldset': {
      border: 'none',
    },
  },
});

export const frostedMenuStyles = (theme: Theme): CSSObject => ({
  background: pane(paperCorners(theme, 'menu')),
  ...blurred(theme, 20),
  border: `1px solid ${glassOf({ color: theme.palette.divider, share: 0.18 })}`,
});
