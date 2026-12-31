import Box from '@mui/material/Box/index.js';
import { styled } from '@mui/material/styles/index.js';
import React from 'react';

import { errorWord, paperGlass } from './Textarea.styles';

import { roleWordOnPaint, wordOnPaint } from '../../../tokens/painted-ground';
import { rem, rems } from '../../../tokens/relative';

const Pane = styled(Box)<{ limit?: number; count: number }>(({ theme, limit, count }) => {
  const isWarning = limit && count > limit * 0.8;
  const isError = limit && count > limit;
  const pane = paperGlass(theme, 0.8);

  return {
    position: 'absolute',
    bottom: theme.spacing(1),
    right: theme.spacing(1),
    fontSize: rem(theme, 12),
    color: isError
      ? errorWord(theme, [pane])
      : isWarning
        ? roleWordOnPaint(theme, theme.palette.warning, [pane])
        : wordOnPaint(theme, theme.palette.text.secondary, [pane]),
    padding: rems(theme, 2, 6),
    borderRadius: theme.spacing(0.5),
    backgroundColor: pane,
    backdropFilter: `blur(${rem(theme, 10)})`,
    transition: 'all 0.3s ease' };
});

/** The count of the characters typed, on its pane in the corner of the rich editor. */
export const CharacterCount = ({ limit, count }: { limit: number; count: number }): React.JSX.Element => (
  <Pane limit={limit} count={count}>
    {count}/{limit}
  </Pane>
);
