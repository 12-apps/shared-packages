import MuiBox from '@mui/material/Box/index.js';
import { useTheme, type SxProps, type Theme } from '@mui/material/styles/index.js';
import React from 'react';

import type { RowButtonProps } from './RowButton.types';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme';
import { sxRem } from '../../../tokens/relative';
import { layoutToSx } from '../Box/Box';
import { resolveBoxLayout, splitBoxProps } from '../Box/box-layout';

/**
 * What a `<button>` brings that a row must not show: its border, padding,
 * ground, font and centring. Written FIRST, so the row's own layout (its
 * padding, the line above it, its ground) lands over it.
 */
const RESETS = {
  appearance: 'none',
  font: 'inherit',
  color: 'inherit',
  textAlign: 'start',
  width: '100%',
  margin: 0,
  padding: 0,
  border: 0,
  backgroundColor: 'transparent',
  cursor: 'pointer',
} as const;

/** The whole row is the target: a hover wash where there is a pointer, a ring for the keyboard. */
const STATES: SxProps<Theme> = {
  '@media (hover: hover)': { '&:hover:not(:disabled)': { bgcolor: 'action.hover' } },
  '&:focus-visible': {
    outline: (theme: Theme) => `${sxRem(2)(theme)} solid ${theme.palette.primary.main}`,
    outlineOffset: sxRem(2),
    borderRadius: 1,
  },
  '&:disabled': { cursor: 'default' },
};

/**
 * A row of a list that is one button: the row's words, its chip and its mark
 * all inside, the whole row the target and one tab stop, named by
 * `aria-label`. Lays out with `Box`'s own props.
 */
export const RowButton: React.FC<RowButtonProps> = (props) => {
  const { onClick, disabled, children, 'aria-label': label, ...boxProps } = props;
  const uiTheme = useUiTheme();
  const muiTheme = useTheme();
  const { layout } = splitBoxProps(boxProps);
  const resolved = layoutToSx(resolveBoxLayout(layout, uiTheme), muiTheme);
  return (
    <MuiBox
      component="button"
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      data-testid={resolveTestId(layout)}
      sx={[RESETS, resolved, STATES] as SxProps<Theme>}
    >
      {children}
    </MuiBox>
  );
};
