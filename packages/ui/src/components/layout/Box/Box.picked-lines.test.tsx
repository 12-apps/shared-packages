import * as React from 'react';
import { screen } from '@testing-library/react';
import { afterEach } from 'vitest';

import { pickedLineCases } from './__tests__/Box.picked-lines.cases';
import { clearStyles, FreshStyles } from './__tests__/FreshStyles';
import { Box } from './Box';
import { ThemeProvider, createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { Text } from '../../typography/Text/Text';
import { emittedCss } from '../SettingCard/__tests__/emitted-css';
import { RowButton } from '../RowButton/RowButton';

afterEach(clearStyles);

const word = <Text dataTestId="word">Pix</Text>;

pickedLineCases({
  name: 'web',
  around: (theme, part, fill) => (
    <FreshStyles>
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
        <Box {...fill} dataTestId="around">{part}</Box>
      </ThemeProvider>
    </FreshStyles>
  ),
  parts: {
    Box: (look) => <Box {...look} dataTestId="part">{word}</Box>,
    RowButton: (look) => <RowButton {...look} aria-label="Pix" onClick={() => undefined} dataTestId="part">{word}</RowButton>,
  },
  focused: {
    'a Box that names one': <Box component="button" focusRing={{ width: 2 }} dataTestId="part">Pix</Box>,
    "RowButton's own": <RowButton aria-label="Pix" onClick={() => undefined} dataTestId="part">Pix</RowButton>,
    'a RowButton that names one': <RowButton focusRing={{ width: 2, color: 'secondary' }} aria-label="Pix" onClick={() => undefined} dataTestId="part">Pix</RowButton>,
  },
  pointedGround: () => /:hover:not\(:disabled\)\s*\{[^}]*background-color:\s*([^;}]+)/u.exec(emittedCss(screen.getByTestId('part')))?.[1] ?? 'no wash',
});
