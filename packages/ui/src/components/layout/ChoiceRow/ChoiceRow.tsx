import MuiBox from '@mui/material/Box/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { equalColumns, useChoiceLayout } from './ChoiceRow.measure';
import { CHOICE_ROW_GAP, choiceColumns, choiceRowMaxWidth, dataAttributes, type ChoiceLayout } from './ChoiceRow.metrics';
import type { ChoiceRowProps } from './ChoiceRow.types';
import { flatChildren } from '../../../platform/flat-children';
import { resolveTestId } from '../../../platform/test-id';
import { rem } from '../../../tokens/relative';

/**
 * What an option is given beyond its cell. A column measured to hold its label
 * keeps it on one line, so a fraction of a px cannot break it; a stacked option
 * wraps, inside a word when one word is wider than the row.
 */
function optionStyles(stacked: boolean, layout: ChoiceLayout) {
  if (stacked) return { justifySelf: 'stretch', overflowWrap: 'anywhere' } as const;
  return { justifySelf: 'stretch', ...(layout === 'columns' ? { whiteSpace: 'nowrap' } : {}) } as const;
}

/**
 * The web `ChoiceRow`: a grid whose items are the options themselves, once
 * each. A column for each or one for all, by what the options measure in the
 * row's own width (`useChoiceLayout`). Where nothing can measure, two sit side
 * by side and more stack, where no label is cut.
 */
export const ChoiceRow: React.FC<ChoiceRowProps> = ({ children, label, oneLineWhenAllFit, maxWidth, gap = CHOICE_ROW_GAP, ...others }) => {
  const theme = useTheme();
  const row = React.useRef<HTMLDivElement | null>(null);
  const options = flatChildren(children);
  const count = options.length;
  const columns = choiceColumns(count, oneLineWhenAllFit);
  const layout = useChoiceLayout(row, columns);
  if (count === 0) return null;

  const cap = choiceRowMaxWidth(count, maxWidth, columns);
  const stacked = columns === 1 || (count === 2 ? layout === 'stacked' : layout !== 'columns');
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
        gridTemplateColumns: stacked ? 'minmax(0, 1fr)' : equalColumns(columns),
        gap: theme.spacing(gap),
        '& > *': optionStyles(stacked, layout),
      }}
    >
      {children}
    </MuiBox>
  );
};
