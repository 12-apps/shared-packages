import Box from '@mui/material/Box/index.js';
import { alpha, type SxProps, type Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { DefaultRadios, type VariantProps } from './RadioGroup.variants';
import { rem } from '../../../tokens/relative';
import { accentFor } from '../../../tokens/scales';

/**
 * The `rows` frame over the default radios' own DOM (MUI's `RadioGroup` of
 * `FormControlLabel`s, so the keyboard and the native radios stay MUI's): each
 * option a bordered row, the label bold, the description at the row's right
 * edge; the chosen row in the brand edge and the selected tint; a disabled
 * row greyed, its description a soft tag. These are the rules the Caixa's
 * register step drew in its own `sx` (FUT-3302, FUT-6792), moved here so a
 * screen draws them with no `sx` of its own.
 */
export const rowsSx = (color: VariantProps['color'], descriptionsFrom: number | undefined): SxProps<Theme> => (theme: Theme) => {
  const main = accentFor(theme, color).main;
  return {
    containerType: 'inline-size',
    '& .MuiRadioGroup-root': { gap: theme.spacing(1.25) },
    '& .MuiFormControlLabel-root': {
      m: 0,
      px: 1.5,
      py: 1,
      border: 1,
      borderColor: 'divider',
      borderRadius: 2,
      alignItems: 'center',
    },
    '& .MuiFormControlLabel-label': { flex: 1, minWidth: 0 },
    '& .MuiFormControlLabel-label > div, & .MuiFormControlLabel-label > div > div': { width: '100%' },
    '& .MuiFormControlLabel-label > div > div': { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 },
    '& .MuiFormControlLabel-label .MuiTypography-body1': { fontWeight: 700, color: 'text.primary' },
    '& .MuiFormControlLabel-root:has(.Mui-checked)': {
      borderColor: main,
      bgcolor: alpha(main, theme.palette.action.selectedOpacity),
    },
    '& .MuiFormControlLabel-root.Mui-disabled': { bgcolor: theme.palette.action.hover },
    '& .MuiFormControlLabel-root.Mui-disabled .MuiTypography-body1': { color: 'text.secondary' },
    '& .MuiFormControlLabel-root.Mui-disabled .MuiTypography-caption': {
      fontWeight: 700,
      bgcolor: theme.palette.action.selected,
      borderRadius: 1,
      px: 1,
    },
    ...(descriptionsFrom === undefined
      ? {}
      : {
          [`@container (width < ${rem(theme, descriptionsFrom)})`]: {
            '& .MuiFormControlLabel-root:not(.Mui-disabled) .MuiTypography-caption': { display: 'none' },
          },
        }),
  };
};

export const RowRadios: React.FC<VariantProps> = (props) => (
  <Box sx={rowsSx(props.color, props.descriptionsFrom)}>
    <DefaultRadios {...props} />
  </Box>
);
