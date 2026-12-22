import { Platform, type TextStyle } from 'react-native';

import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

/** The host's monospace, or the platform's own. */
export const monoFamily = (theme: UiTheme): string | undefined =>
  theme.typography.monospaceFontFamily ?? Platform.select({ ios: 'Menlo', default: 'monospace' });

export const captionStyle = (theme: UiTheme, color: string): TextStyle => ({
  ...muiTypeStyle(theme, 'caption'),
  color,
});
