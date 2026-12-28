/**
 * The web metallic and gradient faces read their shared sources and still
 * write the same CSS, byte for byte, as the rules they replace.
 */
import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { metallicGreys } from './AnimatedIcon.base';
import { iconSx } from './AnimatedIcon.styles';

const FLAGS = { $size: 48, $fontSize: 24, $animationVariant: 'pulse', $duration: 2, $delay: 0, $loop: true, $glow: false, $glass: false } as const;

describe.each(['light', 'dark'] as const)('AnimatedIcon web surface CSS, %s', (mode) => {
  const theme = createTheme({ palette: { mode, primary: { main: '#1a2b3c' }, secondary: { main: '#4d5e6f' } } });

  it('paints the metallic face in the greys native paints', () => {
    const [track, muted, subtle, emphasis, last] = metallicGreys(theme);
    const written = `linear-gradient(145deg,
      ${track} 0%,
      ${muted} 25%,
      ${subtle} 50%,
      ${emphasis} 75%,
      ${last} 100%)`;
    expect(iconSx(theme, { ...FLAGS, $metallic: true }).background).toBe(written);
  });

  it('paints the gradient face from the primary to the secondary', () => {
    const written = `linear-gradient(135deg,
      #1a2b3c 0%,
      #4d5e6f 100%)`;
    expect(iconSx(theme, { ...FLAGS, $gradient: true }).background).toBe(written);
  });
});
