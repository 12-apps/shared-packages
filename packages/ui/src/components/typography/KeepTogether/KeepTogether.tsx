import MuiBox from '@mui/material/Box/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import type { JSX } from 'react';

import { belowQuery } from '../../layout/Box/box-query';

import type { KeepTogetherProps } from './KeepTogether.types';

/** Text as any other, which may break inside a word sooner than it widens a box sized from its content. */
const LET_GO = { overflowWrap: 'anywhere' } as const;

/**
 * One box in the line, so it goes down whole where it does not fit beside what
 * is before it, and its full width counts where a box is sized from its
 * content, as a table's column is. `maxWidth` lets it wrap inside only when it
 * is wider than the whole line, where `nowrap` would run past the edge.
 */
const HELD = { ...LET_GO, display: 'inline-block', width: 'max-content', maxWidth: '100%' } as const;

/** A few words held on one line inside a longer text. See KeepTogether.md. */
export function KeepTogether({ children, from, container, held = true }: KeepTogetherProps): JSX.Element {
  const look = held ? HELD : LET_GO;
  return (
    <MuiBox component="span" sx={from === undefined ? look : (theme: Theme) => ({ [belowQuery(theme, { from, container })]: look })}>
      {children}
    </MuiBox>
  );
}
