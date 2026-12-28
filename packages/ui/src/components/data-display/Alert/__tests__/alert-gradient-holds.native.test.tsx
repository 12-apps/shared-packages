import { describeHeldInGradient, type HeldParts } from './alert-gradient-holds.suite';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { Button } from '../../../form/Button/Button.native';
import { Box } from '../../../layout/Box/Box.native';
import { Card } from '../../../layout/Card/Card.native';
import { Text } from '../../../typography/Text/Text.native';
import { Alert } from '../Alert.native';

describeHeldInGradient('native', {
  Provider: UiProvider, Box, Card, Alert, Text, Button, id: 'testID', moving: false,
  painted: (alert) => [getComputedStyle(alert).backgroundColor],
} as unknown as HeldParts);
