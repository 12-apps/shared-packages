/** A filled and a soft Chip read at the contrast the theme declares, on native (FUT-8232). */
import { screen } from '@testing-library/react';

import { solidInkCases } from './chip-solid-ink.cases';
import { Box } from '../../../layout/Box/Box.native';
import { Chip } from '../Chip.native';
import { UiProvider } from '../../../../provider/UiProvider.native';

solidInkCases({
  Chip,
  Box,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
  glyph: (id) => screen.getByTestId(`${id}-delete`).querySelector('svg')?.getAttribute('fill') ?? '',
  edge: (id) => screen.queryByTestId(`${id}-edge`)?.style.borderTopColor,
});
