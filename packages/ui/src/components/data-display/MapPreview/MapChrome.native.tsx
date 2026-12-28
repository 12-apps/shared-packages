import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { clearOf, columnsAtBottom, controlColumns, EDGE, LAYOUT } from './chromeLayout.native';
import { MapControlBar, type MapControlBarProps } from './MapControlBar.native';
import { getScaleDistance } from './mapProjection';
import { COMPASS, SCALE_BAR, SEARCH_MAX_WIDTH } from './MapPreview.metrics';
import type { LatLng } from './MapPreview.types';
import { captionStyle } from './mapType.native';
import { Icon } from '../../../icons/Icon.native';
import Navigation from '../../../icons/glyphs/Navigation';
import Search from '../../../icons/glyphs/Search';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { monoFamily } from '../../../platform/mono-family.native';
import { alpha } from '../../../tokens/color';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { InputInternalsContext } from '../../form/Input/Input.internal.native';
import { Input } from '../../form/Input/Input.native';

const Compass = (): React.JSX.Element => {
  const { palette } = useUiTheme();
  return (
    <View
      testID="map-compass"
      aria-hidden
      style={[styles.compass, { backgroundColor: alpha(palette.background.paper, 0.9) }]}
    >
      <Icon
        glyph={Navigation}
        size={COMPASS.glyph}
        color={palette.primary.main}
        style={{ transform: [{ rotate: COMPASS.turn }] }}
      />
    </View>
  );
};

const ScaleBar = ({ zoom }: { zoom: number }): React.JSX.Element => {
  const theme = useUiTheme();
  const { background, text } = theme.palette;
  const ink = { backgroundColor: text.secondary };
  return (
    <View
      testID="map-scale"
      style={[
        styles.scale,
        {
          gap: theme.spacing(0.5),
          paddingVertical: theme.spacing(0.5),
          paddingHorizontal: theme.spacing(1),
          backgroundColor: alpha(background.paper, 0.9),
        },
      ]}
    >
      <View style={[styles.rule, ink]}>
        <View style={[styles.cap, styles.capStart, ink]} />
        <View style={[styles.cap, styles.capEnd, ink]} />
      </View>
      <Text style={captionStyle(theme, text.secondary)}>{getScaleDistance(zoom)}</Text>
    </View>
  );
};

type MapWords = MapControlBarProps['copy'];

const Coordinates = ({
  position,
  zoom,
  copy,
}: {
  position: LatLng;
  zoom: number;
  copy: MapWords;
}): React.JSX.Element => {
  const theme = useUiTheme();
  const { background, divider, text } = theme.palette;
  const line = [captionStyle(theme, text.primary), { fontFamily: monoFamily(theme) }];
  return (
    <View
      testID="coordinates-display"
      style={[
        styles.coordinates,
        {
          paddingVertical: theme.spacing(1),
          paddingHorizontal: theme.spacing(1.5),
          borderRadius: theme.radius.md,
          backgroundColor: alpha(background.paper, 0.95),
          borderColor: alpha(divider, 0.2),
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
  const { palette, radius } = useUiTheme();
  return (
    <View
      style={[
        styles.search,
        { borderRadius: radius.field, backgroundColor: alpha(palette.background.paper, 0.95) },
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
        <Coordinates position={position} zoom={bar.zoom} copy={bar.copy} />
        <ScaleBar zoom={bar.zoom} />
      </View>
      <Compass />
      {showControls ? <MapControlBar {...bar} /> : null}
      {search ? (
        <View testID="map-search" style={[LAYOUT.search, clearOf(showControls ? controlColumns(height) : 0), known]}>
          <SearchBar label={bar.copy.search} search={search} />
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
