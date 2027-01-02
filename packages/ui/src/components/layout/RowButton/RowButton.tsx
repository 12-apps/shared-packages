import { ThemeContext } from '@emotion/react';
import MuiBox from '@mui/material/Box/index.js';
import { useTheme, type SxProps, type Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { useUnnamedRowWarning } from './RowButton.name';
import { rowState } from './RowButton.state';
import type { RowButtonProps } from './RowButton.types';
import { useInside } from '../../../platform/on-page';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme';
import { sxRem } from '../../../tokens/relative';
import { hoverUnderWords, markHere, roleWordHere, wordHere } from '../../../tokens/words-on-fill';
import { focusRingSx, layoutToSx } from '../Box/Box';
import { contentTheme } from '../Box/box-colors';
import { resolveBoxLayout, splitBoxProps } from '../Box/box-layout';
import { shadowSx } from '../Box/box-roles';
import { inheritedInkSx } from '../Box/box-words';
import { dataAttributes } from '../ChoiceRow/ChoiceRow.metrics';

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
const hoverSx = (wash: string): SxProps<Theme> => ({ '@media (hover: hover)': { '&:hover:not(:disabled)': { bgcolor: wash } } });

/** `hover="ink"`: what the row holds turns primary under the pointer, and no ground is washed. */
const hoverInkSx = (inside: Theme): SxProps<Theme> => ({
  color: wordHere(inside, 'primary'),
  '@media (hover: hover)': { '&:hover:not(:disabled)': { color: roleWordHere(inside, inside.palette.primary) } },
});

/** `cover`: the button's hit area, stretched over the positioned box around it. With no `content` it draws no box, and with no `inset` one of no size. */
const COVER: SxProps<Theme> = { '&::after': { content: '""', position: 'absolute', inset: 0 } };

/** `inline`: the row keeps its own flex layout, in the line of the words around it. */
const INLINE: SxProps<Theme> = { display: 'inline-flex' };

/** The row's own keyboard ring, when it is not `plain` and names none. */
const RING: SxProps<Theme> = {
  '&:focus-visible': {
    outline: (theme: Theme) => `${sxRem(2)(theme)} solid ${markHere(theme, theme.palette.primary)}`,
    outlineOffset: sxRem(2),
    borderRadius: 1,
  },
};

const DISABLED: SxProps<Theme> = { '&:disabled': { cursor: 'default' } };

/** The states over the row's layout: `plain` keeps the caller's look, a named `focusRing` replaces the row's own, `cursor="not-allowed"` stays while disabled. */
const statesFor = ({ plain, hover, cover, inline }: Pick<RowButtonProps, 'plain' | 'hover' | 'cover' | 'inline'>, inside: Theme, wash: string, ownRing: boolean, refuses: boolean): SxProps<Theme>[] => [
  ...(plain || hover === 'ink' ? [] : [hoverSx(wash)]),
  ...(hover === 'ink' ? [hoverInkSx(inside)] : []),
  ...(cover ? [COVER] : []),
  ...(inline ? [INLINE] : []),
  ...(plain || !ownRing ? [] : [RING]),
  ...(refuses ? [] : [DISABLED]),
];

/**
 * A row of a list that is one button: the row's words, its chip and its mark
 * all inside, the whole row the target and one tab stop, named by
 * `aria-label` or, without one, by its content. Lays out with `Box`'s own props.
 */
export const RowButton: React.FC<RowButtonProps> = (props) => {
  const { onClick, disabled, current, pressed, role, checked, plain, cover, hover, inline, children, 'aria-label': label, 'aria-describedby': describedBy, ...boxProps } = props;
  const uiTheme = useUiTheme();
  const muiTheme = useTheme();
  useUnnamedRowWarning(label, children);
  const { layout } = splitBoxProps(boxProps);
  const box = resolveBoxLayout(layout, uiTheme, muiTheme);
  // The words stand on the row's own ground, as in a `Box` of the same `bg`.
  const contents = contentTheme(muiTheme, layout, box.backgroundColor);
  const inside = useInside(contents, muiTheme);
  const wash = hoverUnderWords(muiTheme, contents, box.backgroundColor);
  return (
    <MuiBox
      component="button"
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-describedby={describedBy}
      aria-current={current ? 'true' : undefined}
      {...rowState({ role, checked, pressed })}
      {...dataAttributes(boxProps)}
      data-testid={resolveTestId(layout)}
      sx={[RESETS, layoutToSx(box, muiTheme), ...inheritedInkSx(muiTheme, contents), ...shadowSx(layout, muiTheme), ...focusRingSx(layout, muiTheme, uiTheme), ...statesFor({ plain, hover, cover, inline }, contents, wash, layout.focusRing === undefined, layout.cursor === 'not-allowed')] as SxProps<Theme>}
    >
      <ThemeContext.Provider value={inside}>{children}</ThemeContext.Provider>
    </MuiBox>
  );
};
