import * as React from 'react';

import { describeSeeThroughCards, type CardParts } from './see-through-cards.suite';
import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import type { UiTheme } from '../../../../tokens/theme';
import { Text } from '../../../typography/Text/Text';
import { Box } from '../../Box/Box';
import { Card } from '../Card';
import type { CardVariant } from '../Card.base';
import { cardWashes } from '../Card.styles';

const muiOf = (theme: UiTheme) => createTheme(muiThemeOptionsFrom(theme));
const Provider = ({ theme, children }: { theme: UiTheme; children: React.ReactNode }): React.JSX.Element => (
  <ThemeProvider theme={muiOf(theme)}>{children}</ThemeProvider>
);

describeSeeThroughCards('web', {
  id: 'dataTestId', Box, Card, Text, Provider,
  washes: (theme: UiTheme, variant: CardVariant, interactive: boolean) => cardWashes(muiOf(theme), variant, interactive),
} as unknown as CardParts);
