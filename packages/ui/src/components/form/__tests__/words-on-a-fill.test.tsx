import * as React from 'react';

import { describeWordsOnAFill, type FilledParts } from './words-on-a-fill.suite';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import type { UiTheme } from '../../../tokens/theme';
import { Avatar } from '../../data-display/Avatar/Avatar';
import { Badge } from '../../data-display/Badge/Badge';
import { Chip } from '../../data-display/Chip/Chip';
import { Box } from '../../layout/Box/Box';
import { Card } from '../../layout/Card/Card';
import { Link } from '../../navigation/Link/Link';
import { Heading } from '../../typography/Heading/Heading';
import { Text } from '../../typography/Text/Text';
import { Button } from '../Button/Button';
import { Toggle } from '../Toggle/Toggle';

const Provider = ({ theme, children }: { theme: UiTheme; children: React.ReactNode }): React.JSX.Element => (
  <ThemeProvider theme={React.useMemo(() => createTheme(muiThemeOptionsFrom(theme)), [theme])}>{children}</ThemeProvider>
);

describeWordsOnAFill('web', { Provider, Box, Card, Button, Chip, Badge, Toggle, Avatar, Text, Heading, Link } as unknown as FilledParts);
