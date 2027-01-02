import type { TextStyle } from 'react-native';

import { mapInk } from './MapPreview.ink';
import type { MapType } from './MapPreview.types';
import { MAP_SURFACE } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

export const captionStyle = (theme: UiTheme, color: string): TextStyle => ({
  ...muiTypeStyle(theme, 'caption'),
  color,
});

/** The inks on a map of `mapType`. */
export const inkOf = (theme: UiTheme, mapType: MapType): ReturnType<typeof mapInk> => mapInk(theme, mapType, MAP_SURFACE, theme.palette.danger);
