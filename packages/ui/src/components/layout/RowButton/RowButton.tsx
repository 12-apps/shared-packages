import MuiBox from '@mui/material/Box/index.js';
import { useTheme, type SxProps, type Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { useUnnamedRowWarning } from './RowButton.name';
import { rowState } from './RowButton.state';
import type { RowButtonProps } from './RowButton.types';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme';
import { sxRem } from '../../../tokens/relative';
import { focusRingSx, layoutToSx } from '../Box/Box';
import { resolveBoxLayout, splitBoxProps } from '../Box/box-layout';
import { shadowSx } from '../Box/box-roles';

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

/** The states over the row's layout: `plain` keeps the caller's look, a named `focusRing` replaces the row's own, `cursor="not-allowed"` stays while disabled. */
const statesFor = (plain: boolean | undefined, ownRing: boolean, refuses: boolean): SxProps<Theme>[] => [
  ...(plain ? [] : [HOVER]),
  ...(plain || !ownRing ? [] : [RING]),
  ...(refuses ? [] : [DISABLED]),
];

/**
 * A row of a list that is one button: the row's words, its chip and its mark
 * all inside, the whole row the target and one tab stop, named by
 * `aria-label` or, without one, by its content. Lays out with `Box`'s own props.
 */
export const RowButton: React.FC<RowButtonProps> = (props) => {
  const { onClick, disabled, current, pressed, role, checked, plain, children, 'aria-label': label, ...boxProps } = props;
  const uiTheme = useUiTheme();
  const muiTheme = useTheme();
  useUnnamedRowWarning(label, children);
  const { layout } = splitBoxProps(boxProps);
  const resolved = layoutToSx(resolveBoxLayout(layout, uiTheme), muiTheme);
  return (
    <MuiBox
      component="button"
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-current={current ? 'true' : undefined}
      {...rowState({ role, checked, pressed })}
      data-testid={resolveTestId(layout)}
      sx={[RESETS, resolved, ...shadowSx(layout, muiTheme), ...focusRingSx(layout, muiTheme, uiTheme), ...statesFor(plain, layout.focusRing === undefined, layout.cursor === 'not-allowed')] as SxProps<Theme>}
    >
      {children}
    </MuiBox>
  );
};
