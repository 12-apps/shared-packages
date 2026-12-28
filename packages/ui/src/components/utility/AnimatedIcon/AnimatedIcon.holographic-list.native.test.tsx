/**
 * The native holographic face follows the one stop list: this file changes
 * the list once, before the icon loads, and the face draws the new one. Its
 * web twin is `AnimatedIcon.holographic-list.test.tsx`.
 */
import { act, render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { expect, it, vi } from 'vitest';

import { AnimatedIcon } from './AnimatedIcon.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

vi.mock('./AnimatedIcon.metrics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./AnimatedIcon.metrics')>()),
  HOLOGRAPHIC_STOPS: ['warning', 'danger', 'warning'],
}));

it('paints the stops the shared list names, in its order and at its spacing', async () => {
  render(
    <UiProvider theme={{ mode: 'light' }}>
      <AnimatedIcon holographic>
        <Text>★</Text>
      </AnimatedIcon>
    </UiProvider>,
  );
  // The reduced-motion answer arrives a tick after mount.
  await act(async () => {});

  const { palette } = createUiTheme({ mode: 'light' });
  const stops = [...screen.getByTestId('animated-icon-holographic').querySelectorAll('stop')].map((stop) => [stop.getAttribute('stop-color'), stop.getAttribute('offset')]);
  expect(stops).toEqual([
    [palette.warning.main, '0'],
    [palette.danger.main, '0.5'],
    [palette.warning.main, '1'],
  ]);
});
