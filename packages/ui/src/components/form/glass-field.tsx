import type { TextFieldProps } from '@mui/material/TextField/index.js';
import TextField from '@mui/material/TextField/index.js';
import { alpha, styled, useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { OnPageTheme } from '../../provider/PageTheme';
import { fieldEdge } from '../../tokens/field-edge';
import { fieldControlStyles } from '../../tokens/field-height';
import { fieldRadius } from '../../tokens/field-radius';
import { rem } from '../../tokens/relative';

/** The two ends of the glass, over whatever the field stands on. */
const glass = ({ palette }: Theme, from: number, to: number): string[] => [alpha(palette.background.paper, from), alpha(palette.background.paper, to)];
const wash = (ends: string[]): string => `linear-gradient(135deg, ${ends.join(', ')})`;

/** What the field writes outside its glass, the raised label and the line under it, in the inks of what is around it. */
const outsideTheGlass = ({ palette }: Theme) => ({
  '& .MuiFormHelperText-root': {
    color: palette.text.secondary,
    '&.Mui-error': { color: palette.error.main },
    '&.Mui-disabled': { color: palette.text.disabled },
  },
  '& .MuiInputLabel-root.MuiInputLabel-shrink': {
    color: palette.text.secondary,
    '&.Mui-focused': { color: palette.primary.main },
    '&.Mui-error': { color: palette.error.main },
    '&.Mui-disabled': { color: palette.text.disabled },
  },
});

const Glass = styled(TextField, { shouldForwardProp: (prop) => prop !== 'around' })<{ around: Theme }>(({ theme, around }) => ({
  ...fieldControlStyles(theme),
  '& .MuiOutlinedInput-root': {
    borderRadius: fieldRadius(theme),
    background: wash(glass(theme, 0.8, 0.6)),
    backdropFilter: `blur(${rem(theme, 10)})`,
    WebkitBackdropFilter: `blur(${rem(theme, 10)})`,
    border: `1px solid ${fieldEdge(theme)}`,
    transition: theme.transitions.create(['border-color', 'box-shadow', 'background']),
    '&:hover': {
      background: wash(glass(theme, 0.9, 0.7)),
      borderColor: theme.palette.primary.main,
    },
    '&.Mui-focused': {
      background: theme.palette.background.paper,
      boxShadow: `0 0 0 ${rem(theme, 2)} ${alpha(theme.palette.primary.main, 0.25)}`,
    },
    '& fieldset': {
      border: 'none',
    },
  },
  ...outsideTheGlass(around),
}));

/** MUI's outlined field behind frosted glass: what it holds reads on that glass. */
export function GlassTextField(props: TextFieldProps): React.JSX.Element {
  const around = useTheme();
  return (
    <OnPageTheme paper={false} fill={{ fills: glass(around, 0.8, 0.6) }}>
      <Glass {...props} around={around} />
    </OnPageTheme>
  );
}
