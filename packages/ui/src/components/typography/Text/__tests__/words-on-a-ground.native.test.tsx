import * as React from 'react';

import { describeWordsOnAGround, type WordParts } from './words-on-a-ground.suite';
import { UiProvider } from '../../../../provider/UiProvider.native';
import type { UiTheme } from '../../../../tokens/theme';
import { Box } from '../../../layout/Box/Box.native';
import { Card } from '../../../layout/Card/Card.native';
import { Link, NavigationProvider, type NavigationBinding } from '../../../navigation/Link/index.native';
import { Heading } from '../../Heading/Heading.native';
import { Paragraph } from '../../Paragraph/Paragraph.native';
import { Text } from '../Text.native';

const binding: NavigationBinding = {
  useNavigate: () => () => undefined,
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useParams: () => ({}),
};
const Provider = ({ theme, children }: { theme: UiTheme; children: React.ReactNode }): React.JSX.Element => (
  <UiProvider theme={theme}>
    <NavigationProvider binding={binding}>{children}</NavigationProvider>
  </UiProvider>
);

describeWordsOnAGround('native', { id: 'testID', stops: 1, Box, Card, Text, Heading, Paragraph, Link, Provider } as unknown as WordParts);
