import type { StyleProp, ViewStyle } from 'react-native';

import type { MapPreviewProps as MapPreviewBaseProps } from './MapPreview.types';

export type { HeatmapPoint, LatLng, MapMarker, MapType } from './MapPreview.types';

/** The native `MapPreview`: the web's contract, and a `style` for the frame. */
export interface MapPreviewProps extends MapPreviewBaseProps {
  style?: StyleProp<ViewStyle>;
}
