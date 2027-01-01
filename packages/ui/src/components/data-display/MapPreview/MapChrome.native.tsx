import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { clearOf, columnsAtBottom, controlColumns, EDGE, LAYOUT } from './chromeLayout.native';
import { MapControlBar, type MapControlBarProps } from './MapControlBar.native';
import { getScaleDistance } from './mapProjection';
import { mapPanes } from './MapPreview.ink';
import { COMPASS, SCALE_BAR, SEARCH_MAX_WIDTH } from './MapPreview.metrics';
import type { LatLng, MapType } from './MapPreview.types';
import { captionStyle, inkOf } from './mapType.native';
import { Icon } from '../../../icons/Icon.native';
import Navigation from '../../../icons/glyphs/Navigation';
import Search from '../../../icons/glyphs/Search';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { monoFamily } from '../../../platform/mono-family.native';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { OnPage } from '../../../platform/on-page.native';
import { InputInternalsContext } from '../../form/Input/Input.internal.native';
import { Input } from '../../form/Input/Input.native';

const Compass = ({ mapType }: { mapType: MapType }): React.JSX.Element => {
  const theme = useUiTheme();
  return (
    <View
      testID="map-compass"
      aria-hidden
      style={[styles.compass, { backgroundColor: mapPanes(theme).quiet }]}
    >
      <Icon
        glyph={Navigation}
        size={COMPASS.glyph}
        color={inkOf(theme, mapType).compass}
        style={{ transform: [{ rotate: COMPASS.turn }] }}
      />
    </View>
  );
};

const ScaleBar = ({ zoom, mapType }: { zoom: number; mapType: MapType }): React.JSX.Element => {
  const theme = useUiTheme();
  const { scale } = inkOf(theme, mapType);
  const ink = { backgroundColor: scale };
  return (
    <View
      testID="map-scale"
      style={[
        styles.scale,
        {
          gap: theme.spacing(0.5),
          paddingVertical: theme.spacing(0.5),
          paddingHorizontal: theme.spacing(1),
          backgroundColor: mapPanes(theme).quiet,
        },
      ]}
    >
      <View style={[styles.rule, ink]}>
        <View style={[styles.cap, styles.capStart, ink]} />
        <View style={[styles.cap, styles.capEnd, ink]} />
      </View>
      <Text style={captionStyle(theme, scale)}>{getScaleDistance(zoom)}</Text>
    </View>
  );
};

type MapWords = MapControlBarProps['copy'];

const Coordinates = ({
  position,
  zoom,
  mapType,
  copy,
}: {
  position: LatLng;
  zoom: number;
  mapType: MapType;
  copy: MapWords;
}): React.JSX.Element => {
  const theme = useUiTheme();
  const panes = mapPanes(theme);
  const line = [captionStyle(theme, inkOf(theme, mapType).coordinates), { fontFamily: monoFamily(theme) }];
  return (
    <View
      testID="coordinates-display"
      style={[
        styles.coordinates,
        {
          paddingVertical: theme.spacing(1),
          paddingHorizontal: theme.spacing(1.5),
          borderRadius: theme.radius.md,
          backgroundColor: panes.solid,
          borderColor: panes.edge,
        },
      ]}
    >
      <Text style={line}>{copy.coordinates(position.lat.toFixed(6), position.lng.toFixed(6))}</Text>
      {zoom > 0 ? <Text style={line}>{copy.zoomLevel(zoom)}</Text> : null}
    </View>
  );
};

export interface MapSearch {
  value: string;
  placeholder: string;
  busy: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

const KEEPS_FOCUS = { keepsFocus: true };

const SearchBar = ({ label, search }: { label: string; search: MapSearch }): React.JSX.Element => {
  const theme = useUiTheme();
  const { palette, radius } = theme;
  return (
    <View
      style={[
        styles.search,
        { borderRadius: radius.field, backgroundColor: mapPanes(theme).solid },
      ]}
    >
      <InputInternalsContext.Provider value={KEEPS_FOCUS}>
        <Input
          size="sm"
          fullWidth
          aria-label={label}
          placeholder={search.placeholder}
          value={search.value}
          onChangeText={search.onChange}
          onSubmitEditing={search.onSubmit}
          returnKeyType="search"
          disabled={search.busy}
          aria-busy={search.busy}
          startAdornment={
            <Icon
              glyph={Search}
              size="sm"
              color={palette.text.secondary}
              style={search.busy ? styles.busy : undefined}
            />
          }
        />
      </InputInternalsContext.Provider>
    </View>
  );
};

export interface MapChromeProps extends MapControlBarProps {
  position: LatLng;
  showControls: boolean;
  search: MapSearch | null;
}

/** What stands over the map and stays while it moves. The map's own name says the bottom row's words. */
export function MapChrome({
  position,
  showControls,
  search,
  ...bar
}: MapChromeProps): React.JSX.Element {
  const { height } = bar;
  // Placed by the height, so not seen before it is known.
  const known = height === undefined ? styles.unseen : null;
  return (
    <>
      <View aria-hidden style={[styles.bottom, clearOf(showControls ? columnsAtBottom(height) : 0), known]}>
        <Coordinates position={position} zoom={bar.zoom} mapType={bar.mapType} copy={bar.copy} />
        <ScaleBar zoom={bar.zoom} mapType={bar.mapType} />
      </View>
      <Compass mapType={bar.mapType} />
      {showControls ? <MapControlBar {...bar} /> : null}
      {search ? (
        <View testID="map-search" style={[LAYOUT.search, clearOf(showControls ? controlColumns(height) : 0), known]}>
          <OnPage>
            <SearchBar label={bar.copy.search} search={search} />
          </OnPage>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  compass: {
    position: 'absolute',
    top: EDGE,
    left: EDGE,
    width: COMPASS.size,
    height: COMPASS.size,
    borderRadius: COMPASS.size / 2,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: ELEVATION_SHADOWS[2],
    pointerEvents: 'none',
  },
  // Where both do not fit side by side, the scale goes above the coordinates.
  bottom: {
    position: 'absolute',
    bottom: EDGE,
    left: EDGE,
    flexDirection: 'row',
    flexWrap: 'wrap-reverse',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: EDGE / 2,
    pointerEvents: 'none',
  },
  // A place longer than the map is wide goes to a second line.
  coordinates: { borderWidth: 1, maxWidth: '100%' },
  scale: { flexDirection: 'row', alignItems: 'center', borderRadius: EDGE },
  rule: { width: SCALE_BAR.width, height: SCALE_BAR.thickness },
  cap: {
    position: 'absolute',
    top: SCALE_BAR.cap.top,
    width: SCALE_BAR.cap.width,
    height: SCALE_BAR.cap.height,
  },
  capStart: { left: 0 },
  capEnd: { right: 0 },
  busy: { opacity: 0.5 },
  unseen: { opacity: 0 },
  search: { width: '100%', maxWidth: SEARCH_MAX_WIDTH },
});
