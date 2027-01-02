import Box from '@mui/material/Box/index.js';
import type { SxProps, Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { TILE } from './RadioGroup.metrics';
import { DefaultRadios, type VariantProps } from './RadioGroup.variants';
import { inkFor } from '../../../tokens/ink-for';
import { rem } from '../../../tokens/relative';
import { wordHere } from '../../../tokens/words-on-fill';

/**
 * The `tiles` look over the default radios' own DOM, as `rows` does: each
 * option a washed, rounded tile with a small radio, the label and its
 * description one tight block; a disabled option fades whole.
 */
const tilesSx = (color: VariantProps['color']): SxProps<Theme> => (theme: Theme) => ({
  '& .MuiRadioGroup-root': { gap: 1 },
  '& .MuiFormControlLabel-root': {
    m: 0,
    minHeight: rem(theme, TILE.minHeight),
    px: 1,
    py: 0.5,
    borderRadius: 1,
    bgcolor: 'action.hover',
    alignItems: 'center',
  },
  '& .MuiFormControlLabel-label .MuiTypography-root': { display: 'block', lineHeight: TILE.lineHeight, fontSize: rem(theme, TILE.label) },
  '& .MuiFormControlLabel-label .MuiTypography-caption': { fontSize: rem(theme, TILE.note), color: inkFor(theme, { ink: wordHere(theme, 'secondary') }) },
  '& .MuiRadio-root': { p: 0.5, mr: 0.5 },
  '& .MuiRadio-root .MuiSvgIcon-root': { fontSize: rem(theme, TILE.icon) },
  ...(color === 'neutral' ? { '& .MuiRadio-root.Mui-checked': { color: wordHere(theme, 'primary') } } : {}),
  '& .MuiFormControlLabel-root.Mui-disabled': { opacity: TILE.disabledOpacity },
  '& .MuiFormControlLabel-root.Mui-disabled .MuiTypography-root': { color: wordHere(theme, 'primary') },
});

export const TileRadios: React.FC<VariantProps> = (props) => (
  <Box sx={tilesSx(props.color)}>
    <DefaultRadios {...props} />
  </Box>
);
