import * as React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { tileGround, type Ground } from './mapGround';
import { GroundFill } from './GroundFill.native';
import { getTileCoordinates, TILE_WORLD_UNITS } from './mapProjection';
import { DECORATIVE_PINS, ROADS, TILES } from './MapPreview.metrics';
import type { LatLng, MapType } from './MapPreview.types';
import { Icon } from '../../../icons/Icon.native';
import LocationOn from '../../../icons/glyphs/LocationOn';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { monoFamily } from '../../../platform/mono-family.native';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { MAP_SURFACE } from '../../../tokens/ink.core';

const HALF = Math.floor(TILES.perSide / 2);
const CELLS = Array.from({ length: TILES.perSide }, (_, index) => index - HALF);
/** A tile's gradient is drawn small and scaled up: 36 at full size would each hold a bitmap of their own. */
const TILE_SCALE = 8;

const Tile = ({ label, mapType }: { label: string | null; mapType: MapType }): React.JSX.Element => {
  const theme = useUiTheme();
  return (
    <View style={styles.tile}>
      <View style={styles.tileGround}>
        <GroundFill ground={tileGround(mapType, theme, MAP_SURFACE)} />
      </View>
      <View style={[styles.edge, { borderColor: alpha(theme.palette.divider, TILES.borderOpacity[theme.mode]) }]} />
      {label === null ? null : (
        <Text
          style={{
            fontFamily: monoFamily(theme),
            fontSize: TILES.labelFontSize,
            color: alpha(theme.palette.text.secondary, TILES.labelOpacity),
            userSelect: 'none',
          }}
        >
          {label}
        </Text>
      )}
    </View>
  );
};

/** Kept as it is while the ground pans under the finger and the marker moves inside its tile. */
const TileGrid = React.memo(function TileGrid({
  x,
  y,
  zoom,
  mapType,
}: {
  x: number;
  y: number;
  zoom: number;
  mapType: MapType;
}): React.JSX.Element {
  return (
    <>
      {CELLS.map((row) => (
        <View key={row} style={styles.row}>
          {CELLS.map((column) => (
            <Tile
              key={column}
              mapType={mapType}
              label={zoom > TILES.labelMinZoom ? `${x + column},${y + row}` : null}
            />
          ))}
        </View>
      ))}
    </>
  );
});

const Roads = (): React.JSX.Element => {
  const theme = useUiTheme();
  return (
    <View style={[styles.roads, ROADS.box]}>
      <Svg width="100%" height="100%">
        {ROADS.paths.map((path) => (
          <Path key={path.d} {...path} stroke={theme.palette.text.secondary} fill="none" />
        ))}
      </Svg>
    </View>
  );
};

export interface MapSurfaceProps {
  zoom: number;
  mapType: MapType;
  /** What the map stands on, chosen on what is around its card. */
  ground: Ground;
  position: LatLng;
  panOffset: { x: number; y: number };
}

/** The stand-in map: tiles at the right coordinates for the position and the zoom, and the streets over them. */
export function MapSurface({ zoom, mapType, ground, position, panOffset }: MapSurfaceProps): React.JSX.Element {
  const theme = useUiTheme();
  const origin = getTileCoordinates(position.lat, position.lng, zoom);
  return (
    <View testID="static-map-view" style={[StyleSheet.absoluteFill, styles.surface]}>
      <GroundFill ground={ground} style={StyleSheet.absoluteFill} />
      <View
        testID="map-tiles"
        style={[styles.grid, { transform: [{ translateX: panOffset.x }, { translateY: panOffset.y }] }]}
      >
        <TileGrid x={origin.x} y={origin.y} zoom={zoom} mapType={mapType} />
      </View>
      <Roads />
      {DECORATIVE_PINS.places.map((place) => (
        <View key={place.top} style={[styles.pin, place]}>
          <Icon glyph={LocationOn} size={DECORATIVE_PINS.size} color={tintOf(theme.palette.primary)} />
        </View>
      ))}
    </View>
  );
}

const GRID = TILE_WORLD_UNITS * TILES.perSide;

const styles = StyleSheet.create({
  surface: { overflow: 'hidden' },
  grid: { position: 'absolute', top: '50%', left: '50%', width: GRID, height: GRID, marginTop: -GRID / 2, marginLeft: -GRID / 2 },
  row: { flexDirection: 'row' },
  tile: {
    width: TILE_WORLD_UNITS,
    height: TILE_WORLD_UNITS,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  // Over the ground, not around it: a CSS background goes on under its border.
  edge: { ...StyleSheet.absoluteFill, borderWidth: 1 },
  tileGround: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: TILE_WORLD_UNITS / TILE_SCALE,
    height: TILE_WORLD_UNITS / TILE_SCALE,
    transform: [{ scale: TILE_SCALE }],
    transformOrigin: 'top left',
  },
  roads: { position: 'absolute' },
  pin: { position: 'absolute', opacity: DECORATIVE_PINS.opacity },
});
