/**
 * The web gradient follows the one gradient stop list: this file changes the
 * list once, before the styles load, and the gradient draws the new one. Its
 * native twin is `AnimatedIcon.gradient-list.native.test.tsx`.
 */
import { createTheme } from '@mui/material/styles/index.js';
import { expect, it, vi } from 'vitest';

import { gradientGradient, iconSx } from './AnimatedIcon.styles';

vi.mock('./AnimatedIcon.metrics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./AnimatedIcon.metrics')>()),
  GRADIENT_STOPS: ['secondary', 'primary'],
}));

it('draws the stops the shared gradient list names, in its order', () => {
  const theme = createTheme({ palette: { primary: { main: '#111111' }, secondary: { main: '#222222' } } });
  expect(gradientGradient(theme)).toBe('linear-gradient(135deg,\n      #222222 0%,\n      #111111 100%)');
});

it('paints the gradient face with that same list', () => {
  const theme = createTheme({ palette: { primary: { main: '#111111' }, secondary: { main: '#222222' } } });
  const flags = { $size: 48, $fontSize: 24, $animationVariant: 'none', $duration: 1, $delay: 0, $loop: false, $glow: false, $glass: false, $gradient: true } as const;
  expect(iconSx(theme, flags).background).toBe(gradientGradient(theme));
  expect(String(iconSx(theme, flags).background)).toMatch(/#222222 0%,\s+#111111 100%/);
});
