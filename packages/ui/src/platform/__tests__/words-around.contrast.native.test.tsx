import * as React from 'react';

import { contrastCases, type Renderer } from './words-around.contrast.cases';
import { Box } from '../../components/layout/Box/Box.native';
import { Text } from '../../components/typography/Text/Text.native';
import { UiProvider } from '../../provider/UiProvider.native';
import { createUiTheme } from '../../tokens/theme';

contrastCases({
  Box: Box as Renderer['Box'],
  Text: Text as Renderer['Text'],
  themed: (mode) => {
    const theme = createUiTheme({ mode });
    return { page: theme.palette.background.default, wrap: (children) => <UiProvider theme={theme}>{children}</UiProvider> };
  },
});
