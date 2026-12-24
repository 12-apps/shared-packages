import * as ReactNative from 'react-native';
import { vi } from 'vitest';

import { describeOpenInkOnAFill, type OpenParts } from './open-ink-on-a-fill.suite';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { useUiTheme } from '../../../../provider/use-ui-theme.native';
import { Box } from '../../Box/Box.native';
import { Card } from '../../Card/Card.native';
import { SettingsLayout } from '../SettingsLayout.native';

const setWidth = (width: number): unknown => vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width, height: 800, scale: 1, fontScale: 1 });

describeOpenInkOnAFill('native', { Provider: UiProvider, Box, Card, SettingsLayout, usePressTheme: useUiTheme, setWidth } as unknown as OpenParts);
