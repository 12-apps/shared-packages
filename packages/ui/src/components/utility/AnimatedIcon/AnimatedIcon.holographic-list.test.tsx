/**
 * The web gradient follows the one holographic stop list: this file changes
 * the list once, before the styles load, and the gradient draws the new one.
 * Its native twin is `AnimatedIcon.holographic-list.native.test.tsx`.
 */
import { createTheme } from '@mui/material/styles/index.js';
import { expect, it, vi } from 'vitest';

import { holographicGradient } from './AnimatedIcon.styles';

vi.mock('./AnimatedIcon.metrics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./AnimatedIcon.metrics')>()),
  HOLOGRAPHIC_STOPS: ['warning', 'danger', 'warning'],
}));

it('draws the stops the shared list names, in its order and at its spacing', () => {
  const theme = createTheme({ palette: { error: { main: '#333333' }, warning: { main: '#444444' } } });
  expect(holographicGradient(theme)).toBe('linear-gradient(45deg,\n      #444444 0%,\n      #333333 50%,\n      #444444 100%)');
});
