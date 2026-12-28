/**
 * The web holographic gradient, built from the one stop list both renderers
 * draw (`HOLOGRAPHIC_STOPS`), is the CSS main wrote by hand, byte for byte.
 */
import { createTheme, type Theme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { holographicGradient } from './AnimatedIcon.styles';

/** The gradient as main wrote it, before the stops became one list. */
const writtenByHand = (theme: Theme): string => `linear-gradient(45deg,
      ${theme.palette.primary.main} 0%,
      ${theme.palette.secondary.main} 25%,
      ${theme.palette.error.main} 50%,
      ${theme.palette.warning.main} 75%,
      ${theme.palette.primary.main} 100%)`;

describe('holographicGradient', () => {
  it.each(['light', 'dark'] as const)('writes the gradient main wrote, byte for byte, %s', (mode) => {
    const theme = createTheme({ palette: { mode } });
    expect(holographicGradient(theme)).toBe(writtenByHand(theme));
  });

  it('reads each stop from the host theme, the danger stop from its error slot', () => {
    const theme = createTheme({
      palette: { primary: { main: '#111111' }, secondary: { main: '#222222' }, error: { main: '#333333' }, warning: { main: '#444444' } },
    });
    expect(holographicGradient(theme)).toBe('linear-gradient(45deg,\n      #111111 0%,\n      #222222 25%,\n      #333333 50%,\n      #444444 75%,\n      #111111 100%)');
  });
});
