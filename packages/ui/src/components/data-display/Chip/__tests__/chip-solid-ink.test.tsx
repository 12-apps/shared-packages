/** A filled and a soft Chip read at the contrast the theme declares, on the web (FUT-8232). */
import { screen } from '@testing-library/react';

import { solidInkCases } from './chip-solid-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { Chip } from '../Chip';
import { UiProvider } from '../../../../provider/UiProvider';

solidInkCases({
  Chip,
  Box,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
  glyph: (id) => getComputedStyle(screen.getByTestId(`${id}-delete`)).color,
  edge: (id) => /inset .*?(#[\da-f]+|rgba?\([^)]*\))/iu.exec(getComputedStyle(screen.getByTestId(id)).boxShadow)?.[1],
});
