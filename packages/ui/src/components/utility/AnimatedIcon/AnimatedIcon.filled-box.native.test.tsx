/** A colour typed for the glyph is held on the fill of the `Box` around it, not on the page (FUT-8236). */
import { act, render, screen } from '@testing-library/react';
import Svg from 'react-native-svg';
import { expect, it } from 'vitest';

import { AnimatedIcon } from './AnimatedIcon.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Box } from '../../layout/Box/Box.native';

const NAVY = '#1b2a4a';
const LEVELS = [{ text: 4.5, nonText: 3 }, { text: 7, nonText: 4.5 }];
const cases = (['light', 'dark'] as const).flatMap((mode) => LEVELS.map((contrast) => [mode, contrast.text, contrast] as const));

it.each(cases)('keeps a typed white white inside a dark filled Box, %s at %s', async (mode, _text, contrast) => {
  const icon = (id: string) => (
    <AnimatedIcon variant="none" color="#ffffff">
      <Svg testID={id} viewBox="0 0 24 24" />
    </AnimatedIcon>
  );
  render(
    <UiProvider theme={{ mode, contrast, palette: { primary: { main: NAVY } } }}>
      {icon('page')}
      <Box bg="primary" dataTestId="box">{icon('filled')}</Box>
    </UiProvider>,
  );
  // The reduced-motion answer arrives a tick after mount.
  await act(async () => {});
  const inkOf = (id: string) => screen.getByTestId(id).getAttribute('color');
  expect(getComputedStyle(screen.getByTestId('box')).backgroundColor).toBe('rgb(27, 42, 74)');
  expect(inkOf('filled')).toBe('#ffffff');
  // On a light page the same white is not drawn: the fill is what keeps it.
  expect(inkOf('page') === '#ffffff').toBe(mode === 'dark');
});
