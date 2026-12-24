import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import * as React from 'react';

import { describeWordsOnAGround, type WordParts } from './words-on-a-ground.suite';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import type { UiTheme } from '../../../../tokens/theme';
import { Box } from '../../../layout/Box/Box';
import { Card } from '../../../layout/Card/Card';
import { Link, NavigationProvider, type NavigationBinding } from '../../../navigation/Link';
import { Heading } from '../../Heading/Heading';
import { Paragraph } from '../../Paragraph/Paragraph';
import { Text } from '../Text';

const binding: NavigationBinding = {
  useNavigate: () => () => undefined,
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useParams: () => ({}),
};
const Provider = ({ theme, children }: { theme: UiTheme; children: React.ReactNode }): React.JSX.Element => (
  <ThemeProvider theme={React.useMemo(() => createTheme(muiThemeOptionsFrom(theme)), [theme])}>
    <NavigationProvider binding={binding}>{children}</NavigationProvider>
  </ThemeProvider>
);

describeWordsOnAGround('web', { id: 'dataTestId', Box, Card, Text, Heading, Paragraph, Link, Provider } as unknown as WordParts);
