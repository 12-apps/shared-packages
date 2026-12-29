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
 * is wider than the whole line, where `nowrap` would run past the edge. The
 * line under or through a text stops at such a box, so the box takes it again.
 */
const HELD = { ...LET_GO, display: 'inline-block', width: 'max-content', maxWidth: '100%', textDecoration: 'inherit' } as const;

/** Under `from` the words are text, which a long word still may not run past; no column is narrowed for it. */
const NOT_YET = { overflowWrap: 'break-word' } as const;

/** A few words held on one line inside a longer text. See KeepTogether.md. */
export function KeepTogether({ children, from, container, held = true }: KeepTogetherProps): JSX.Element {
  const heldFrom = (theme: Theme) => ({ ...NOT_YET, [belowQuery(theme, { from, container })]: HELD });
  const heldLook = from === undefined ? HELD : heldFrom;
  return (
    <MuiBox component="span" sx={held ? heldLook : LET_GO}>
      {children}
    </MuiBox>
  );
}
