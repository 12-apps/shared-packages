/** The native half of `restated-role.test.tsx`: a role spread with a new `main` paints the new one (FUT-8028). */
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { exactSeen } from './measure';
import { Button } from '../../components/form/Button/Button.native';
import { Box } from '../../components/layout/Box/Box.native';
import { UiProvider } from '../../provider/UiProvider.native';
import { createUiTheme } from '../theme';

const PANE = 'rgb(46, 46, 46)';

it('paints the solid Button and the Box of a role spread with a new `main` in that colour', () => {
  const page = createUiTheme({ palette: { secondary: '#A7F3D0' } });
  const theme = { ...page, palette: { ...page.palette, secondary: { ...page.palette.secondary, main: PANE } } };
  render(
    <UiProvider theme={theme}>
      <Button color="secondary" testID="button">Ler</Button>
      <Box bg="secondary" testID="box" />
    </UiProvider>,
  );
  expect([screen.getByTestId('button').style.backgroundColor, screen.getByTestId('box').style.backgroundColor]).toEqual([PANE, PANE]);
  expect(exactSeen(screen.getByText('Ler').style.color, PANE)).toBeGreaterThanOrEqual(page.contrast.text);
});
