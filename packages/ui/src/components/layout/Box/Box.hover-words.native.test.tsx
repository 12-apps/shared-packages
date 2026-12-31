import * as React from 'react';

import { hoverWordsCases } from './__tests__/Box.hover-words.cases';
import { Box } from './Box.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Text } from '../../typography/Text/Text.native';

hoverWordsCases({
  name: 'native',
  boxed: (theme, bg, kind) => (
    <UiProvider theme={theme}>
      <Box bg="paper">
        <Box {...(kind === 'still' ? { bg } : { bg: 'paper', hover: { bg } })} testID="box"><Text>Plain</Text><Text color="secondary">Quiet</Text></Box>
      </Box>
    </UiProvider>
  ),
});
