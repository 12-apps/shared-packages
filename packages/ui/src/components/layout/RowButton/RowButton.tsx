import MuiBox from '@mui/material/Box/index.js';
import { useTheme, type SxProps, type Theme } from '@mui/material/styles/index.js';
import React from 'react';

import type { RowButtonProps } from './RowButton.types';
import { resolveTestId } from '../../../platform/test-id';
import { OnPageTheme } from '../../../provider/PageTheme';
import { useUiTheme } from '../../../provider/use-ui-theme';
import { sxRem } from '../../../tokens/relative';
import { coversTheCard, focusRingSx, groundInk, layoutToSx } from '../Box/Box';
import { boxGround } from '../Box/box-ground';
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

/** The whole row is the target: a hover wash where there is a pointer. */
const HOVER: SxProps<Theme> = { '@media (hover: hover)': { '&:hover:not(:disabled)': { bgcolor: 'action.hover' } } };

/** The row's own keyboard ring, when it is not `plain` and names none. */
const RING: SxProps<Theme> = {
  '&:focus-visible': {
    outline: (theme: Theme) => `${sxRem(2)(theme)} solid ${theme.palette.primary.main}`,
    outlineOffset: sxRem(2),
    borderRadius: 1,
  },
};

const DISABLED: SxProps<Theme> = { '&:disabled': { cursor: 'default' } };

/** The states over the row's layout: `plain` keeps the caller's look, a named `focusRing` replaces the row's own. */
const statesFor = (plain: boolean | undefined, ownRing: boolean): SxProps<Theme>[] => [
  ...(plain ? [] : [HOVER]),
  ...(plain || !ownRing ? [] : [RING]),
  DISABLED,
];

/**
 * A row of a list that is one button: the row's words, its chip and its mark
 * all inside, the whole row the target and one tab stop, named by
 * `aria-label`. Lays out with `Box`'s own props.
 */
export const RowButton: React.FC<RowButtonProps> = (props) => {
  const { onClick, disabled, current, pressed, plain, children, 'aria-label': label, ...boxProps } = props;
  const uiTheme = useUiTheme();
  const muiTheme = useTheme();
  const { layout } = splitBoxProps(boxProps);
  const resolved = layoutToSx(resolveBoxLayout(layout, uiTheme), muiTheme);
  const ground = boxGround(layout, uiTheme);
  return (
    <OnPageTheme {...ground}>
      <MuiBox
        component="button"
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        aria-current={current ? 'true' : undefined}
        aria-pressed={pressed}
        data-testid={resolveTestId(layout)}
        sx={[RESETS, ...(coversTheCard(uiTheme, ground) ? [groundInk] : []), resolved, ...focusRingSx(layout, muiTheme, uiTheme), ...statesFor(plain, layout.focusRing === undefined)] as SxProps<Theme>}
      >
        {children}
      </MuiBox>
    </OnPageTheme>
  );
};
