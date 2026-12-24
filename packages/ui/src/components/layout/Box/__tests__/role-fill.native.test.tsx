import * as React from 'react';
import { Text as NativeText } from 'react-native';

import { describeRoleFill, type RoleFillParts } from './role-fill.suite';
import { UiProvider } from '../../../../provider/UiProvider.native';
import type { UiTheme } from '../../../../tokens/theme';
import { Button } from '../../../form/Button/Button.native';
import { Text } from '../../../typography/Text/Text.native';
import { AnimatedIcon } from '../../../utility/AnimatedIcon/AnimatedIcon.native';
import { Portal } from '../../../utility/Portal/Portal.native';
import { PortalHost } from '../../../utility/Portal/PortalHost.native';
import { Card } from '../../Card/Card.native';
import { Box } from '../Box.native';

const Provider = ({ theme, children }: { theme: UiTheme; children: React.ReactNode }): React.JSX.Element => (
  <UiProvider theme={theme}>
    <PortalHost>{children}</PortalHost>
  </UiProvider>
);

describeRoleFill('native', { id: 'testID', Box, Text, AnimatedIcon, Button, Card, Portal, glyph: <NativeText>★</NativeText>, holdsWordsOnPaper: true, Provider } as unknown as RoleFillParts);
