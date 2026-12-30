import * as React from 'react';

import { hoverWordsCases } from './__tests__/Box.hover-words.cases';
import { FreshStyles } from './__tests__/FreshStyles';
import { Box } from './Box';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { Text } from '../../typography/Text/Text';

hoverWordsCases({
  name: 'web',
  boxed: (theme, bg, kind) => (
    <FreshStyles>
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
        <Box bg="paper">
          <Box {...(kind === 'still' ? { bg } : { bg: 'paper', hover: { bg } })} dataTestId="box"><Text>Plain</Text><Text color="secondary">Quiet</Text></Box>
        </Box>
      </ThemeProvider>
    </FreshStyles>
  ),
});
