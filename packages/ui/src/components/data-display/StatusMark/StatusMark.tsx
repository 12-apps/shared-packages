import Box from '@mui/material/Box/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import {
  STATUS_MARK_GLYPH_WEIGHT,
  isSignalTone,
  statusMarkGlyphSize,
  statusMarkSize,
} from './StatusMark.metrics';
import type { StatusMarkProps, StatusMarkTone } from './StatusMark.types';
import { resolveTestId } from '../../../platform/test-id';
import { rem } from '../../../tokens/relative';
import { roleBannerWash, roleWashWord } from '../../../tokens/role-paint';
import { softSignal } from '../../../tokens/surfaces';
import { markHere, statedWord } from '../../../tokens/words-on-fill';

/** Without a signal: the secondary text for `neutral`, the surrounding colour for `inherit`. */
const plainInk = (theme: Theme, tone: StatusMarkTone, over: readonly string[] = []): string => (tone === 'neutral' ? statedWord(theme, theme.palette.text.secondary, over) : 'currentColor');

/** The glyph: the signal as a word on its soft ground. */
const ink = (theme: Theme, tone: StatusMarkTone): string => 
  isSignalTone(tone) ? statedWord(theme, roleWashWord(theme.palette[tone]), [ground(theme, tone)]) : plainInk(theme, tone, [theme.palette.action.hover]);

/** The solid dot: the signal as a mark. */
const dot = (theme: Theme, tone: StatusMarkTone): string => (isSignalTone(tone) ? markHere(theme, theme.palette[tone]) : plainInk(theme, tone));

/** The ground of a mark with a glyph: the signal's soft ground, the hover wash for `neutral`. */
function ground(theme: Theme, tone: StatusMarkTone): string {
  if (isSignalTone(tone)) return roleBannerWash(theme.palette[tone], 1, softSignal(theme, tone));
  return tone === 'neutral' ? theme.palette.action.hover : 'transparent';
}

/**
 * A round mark beside an item: done, missing, optional, in its tone's soft
 * ground with a glyph, or a solid dot in the tone's ink. With `label` it is an
 * image with that name; without, decoration.
 */
export const StatusMark: React.FC<StatusMarkProps> = ({ tone, glyph, label, size, className, ...testIdProps }) => {
  const hasGlyph = glyph !== undefined && glyph !== '';
  const diameter = statusMarkSize(size, glyph);
  return (
    <Box
      component="span"
      className={className}
      role={label === undefined ? undefined : 'img'}
      aria-label={label}
      aria-hidden={label === undefined ? true : undefined}
      data-testid={resolveTestId(testIdProps)}
      sx={(theme: Theme) => ({
        width: rem(theme, diameter),
        height: rem(theme, diameter),
        borderRadius: '50%',
        flex: 'none',
        display: 'grid',
        placeItems: 'center',
        boxSizing: 'border-box',
        ...(hasGlyph
          ? {
              fontSize: rem(theme, statusMarkGlyphSize(diameter)),
              fontWeight: STATUS_MARK_GLYPH_WEIGHT,
              lineHeight: 1,
              bgcolor: ground(theme, tone),
              color: ink(theme, tone),
            }
          : { bgcolor: dot(theme, tone) }),
      })}
    >
      {hasGlyph ? glyph : null}
    </Box>
  );
};
