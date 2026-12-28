import type { TextStyle } from 'react-native';

import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

export const captionStyle = (theme: UiTheme, color: string): TextStyle => ({
  ...muiTypeStyle(theme, 'caption'),
  color,
});
