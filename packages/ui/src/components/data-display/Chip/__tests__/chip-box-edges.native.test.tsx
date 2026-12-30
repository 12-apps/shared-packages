/** Where a Chip ends inside a filled Box, on native (FUT-8232): at rest and held down. */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { expect } from 'vitest';

import { boxEdgeCases } from './chip-box-edges.cases';
import { Box } from '../../../layout/Box/Box.native';
import { Chip } from '../Chip.native';
import { UiProvider } from '../../../../provider/UiProvider.native';

boxEdgeCases({
  Chip,
  Box,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
  bounds: async (state) => {
    const { style } = screen.getByTestId('chip');
    const rest = style.backgroundColor;
    if (state === 'pressed') {
      fireEvent.mouseDown(screen.getByTestId('chip'), { button: 0 });
      await waitFor(() => expect(style.backgroundColor).not.toBe(rest));
    }
    const border = style.borderTopStyle === 'solid' ? style.borderTopColor : undefined;
    const inside = screen.queryByTestId('chip-edge')?.style.borderTopColor;
    expect(border === undefined || inside === undefined, 'one line, never a border and a line inside it').toBe(true);
    return { ground: style.backgroundColor, line: border ?? inside };
  },
});
