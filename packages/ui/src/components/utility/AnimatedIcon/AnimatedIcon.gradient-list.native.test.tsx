/**
 * The native gradient face and the glyph's default ink follow the one
 * gradient stop list: this file changes the list once, before the icon loads,
 * and both read the new one. Its web twin is `AnimatedIcon.gradient-list.test.tsx`.
 */
import { act, render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { expect, it, vi } from 'vitest';

import { defaultGlyphColor } from './AnimatedIcon.base';
import { AnimatedIcon } from './AnimatedIcon.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { inkOver } from '../../../tokens/ink-over';
import { createUiTheme } from '../../../tokens/theme';

vi.mock('./AnimatedIcon.metrics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./AnimatedIcon.metrics')>()),
  GRADIENT_STOPS: ['warning', 'danger'],
}));

it('paints the stops the shared gradient list names, in its order', async () => {
  render(
    <UiProvider theme={{ mode: 'light' }}>
      <AnimatedIcon gradient>
        <Text>★</Text>
      </AnimatedIcon>
    </UiProvider>,
  );
  // The reduced-motion answer arrives a tick after mount.
  await act(async () => {});

  const { palette } = createUiTheme({ mode: 'light' });
  const stops = [...screen.getByTestId('animated-icon-gradient').querySelectorAll('stop')].map((stop) => stop.getAttribute('stop-color'));
  expect(stops).toEqual([palette.warning.main, palette.danger.main]);
});

it('picks the default ink for the stops the shared gradient list names', () => {
  const theme = createUiTheme({ mode: 'light' });
  const { palette } = theme;
  expect(defaultGlyphColor({ gradient: true }, theme)).toBe(inkOver([palette.warning.main, palette.danger.main], palette.primary.contrastText));
});
