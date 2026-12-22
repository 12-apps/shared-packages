import MuiBox from '@mui/material/Box/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { EQUAL_COLUMNS, useChoiceLayout } from './ChoiceRow.measure';
import { CHOICE_ROW_GAP, choiceRowMaxWidth, dataAttributes, type ChoiceLayout } from './ChoiceRow.metrics';
import type { ChoiceRowProps } from './ChoiceRow.types';
import { flatChildren } from '../../../platform/flat-children';
import { resolveTestId } from '../../../platform/test-id';
import { rem } from '../../../tokens/relative';

/**
 * What an option is given beyond its cell. A column measured to hold its label
 * keeps it on one line, so a fraction of a px cannot break it; a stacked option
 * wraps, inside a word when one word is wider than the row.
 */
function optionStyles(count: number, layout: ChoiceLayout) {
  if (count !== 2 || layout === 'stacked') return { justifySelf: 'stretch', overflowWrap: 'anywhere' } as const;
  return { justifySelf: 'stretch', ...(layout === 'columns' ? { whiteSpace: 'nowrap' } : {}) } as const;
}

/**
 * The web `ChoiceRow`: a grid whose items are the options themselves, once
 * each. Two equal columns or one, by what the options measure in the row's own
 * width (`useChoiceLayout`); where nothing can measure they sit side by side.
 */
export const ChoiceRow: React.FC<ChoiceRowProps> = ({ children, label, maxWidth, gap = CHOICE_ROW_GAP, ...others }) => {
  const theme = useTheme();
  const row = React.useRef<HTMLDivElement | null>(null);
  const options = flatChildren(children);
  const count = options.length;
  const layout = useChoiceLayout(row, count === 2);
  if (count === 0) return null;

  const cap = choiceRowMaxWidth(count, maxWidth);
  return (
    <MuiBox
      {...dataAttributes(others)}
      ref={row}
      role={label === undefined ? undefined : 'group'}
      aria-label={label}
      data-testid={resolveTestId(others)}
      sx={{
        display: 'grid',
        width: '100%',
        minWidth: 0,
        maxWidth: cap === undefined ? undefined : rem(theme, cap),
        gridTemplateColumns: count === 2 && layout !== 'stacked' ? EQUAL_COLUMNS : 'minmax(0, 1fr)',
        gap: theme.spacing(gap),
        '& > *': optionStyles(count, layout),
      }}
    >
      {children}
    </MuiBox>
  );
};
