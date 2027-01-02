import * as React from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import { MARKER_PIXELS_PER_DEGREE } from './MapPreview.constants';
import { MARKER } from './MapPreview.metrics';
import type { LatLng, MapMarker, MapType } from './MapPreview.types';
import { degreesEast } from './mapPosition.native';
import { inkOf } from './mapType.native';
import type { MapPreviewCopy } from '../../../copy/data-display';
import { Icon } from '../../../icons/Icon.native';
import LocationOn from '../../../icons/glyphs/LocationOn';
import { useLoopedProgress } from '../../../platform/animation';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

const PRESS_SIZE = 44;

const ease = Easing.bezier(0.25, 0.1, 0.25, 1);
/** CSS eases each half of the keyframes, not the whole lap. */
const easedHalves = (t: number): number => (t < 0.5 ? ease(t * 2) / 2 : 0.5 + ease(t * 2 - 1) / 2);

export type Bounce = Animated.AnimatedInterpolation<number> | 0;

/** One bounce for every marker, as the web's start together. */
export function useBounce(enabled: boolean): Bounce {
  const progress = useLoopedProgress(enabled, { durationMs: MARKER.bounceMs, easing: easedHalves });
  const lift = React.useMemo(
    () => progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, MARKER.bounce, 0] }),
    [progress],
  );
  return enabled ? lift : 0;
}

const Pin = ({ size, bounce, mapType }: { size: number; bounce: Bounce; mapType: MapType }): React.JSX.Element => {
  const theme = useUiTheme();
  return (
    <Animated.View style={{ transform: [{ translateY: bounce }] }}>
      <Icon glyph={LocationOn} size={size} color={inkOf(theme, mapType).marker} />
    </Animated.View>
  );
};

/** The map's own marker, its foot on the centre. The map's name already says where it is. */
export const CentreMarker = ({ bounce, mapType }: { bounce: Bounce; mapType: MapType }): React.JSX.Element => (
  <View testID="map-marker" style={styles.centre}>
    <Pin size={MARKER.centreSize} bounce={bounce} mapType={mapType} />
  </View>
);

interface MarkerProps {
  marker: MapMarker;
  centre: LatLng;
  bounce: Bounce;
  mapType: MapType;
  copy: Required<MapPreviewCopy>;
  testID: string;
}

/** What a marker is, or where it is when the host names it nothing. */
const markerName = ({ title, description, position }: MapMarker, copy: Required<MapPreviewCopy>): string =>
  [title, description].filter(Boolean).join(', ') ||
  copy.coordinates(position.lat.toFixed(6), position.lng.toFixed(6));

function Marker({ marker, centre, bounce, mapType, copy, testID }: MarkerProps): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const { position, onClick } = marker;
  const place = {
    transform: [
      { translateX: degreesEast(centre.lng, position.lng) * MARKER_PIXELS_PER_DEGREE },
      { translateY: -(position.lat - centre.lat) * MARKER_PIXELS_PER_DEGREE },
    ],
  };
  const shared = { testID, 'aria-label': markerName(marker, copy) };
  const pin = <Pin size={MARKER.size} bounce={bounce} mapType={mapType} />;
  if (!onClick) {
    return (
      <View {...shared} accessible role="img" style={[styles.marker, styles.still, place]}>
        {pin}
      </View>
    );
  }
  const ring = focused ? { outlineColor: inkOf(theme, mapType).ring, outlineWidth: 2 } : { outlineWidth: 0 };
  return (
    <Pressable {...shared} {...handlers} role="button" onPress={() => onClick()} style={[styles.marker, styles.ring, place, ring]}>
      {pin}
    </Pressable>
  );
}

export interface MapMarkersProps {
  markers: MapMarker[];
  centre: LatLng;
  bounce: Bounce;
  mapType: MapType;
  copy: Required<MapPreviewCopy>;
}

/** The host's markers, each where it lies from the current centre, so a drag moves them with the ground. */
export function MapMarkers({ markers, ...rest }: MapMarkersProps): React.JSX.Element {
  return (
    <>
      {markers.map((marker, index) => (
        <Marker
          key={`${marker.position.lat}-${marker.position.lng}-${index}`}
          marker={marker}
          testID={`map-marker-${index}`}
          {...rest}
        />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  centre: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -MARKER.centreSize / 2,
    marginTop: -MARKER.centreSize,
  },
  // The press reaches 44 px round the pin, and the pin's foot stands on the point.
  marker: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: PRESS_SIZE,
    height: PRESS_SIZE,
    marginLeft: -PRESS_SIZE / 2,
    marginTop: -PRESS_SIZE,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  still: { pointerEvents: 'none' },
  ring: { outlineStyle: 'solid', borderRadius: PRESS_SIZE / 2 },
});
