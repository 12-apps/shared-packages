import Box from '@mui/material/Box/index.js';
import type { FC } from 'react';
import React, { useMemo } from 'react';

import { getTileCoordinates } from './mapProjection';
import type { LatLng, MapType } from './MapPreview.types';
import {
  MapCentreMarker,
  MapCompass,
  MapDecorativePins,
  MapRoads,
} from './MapDecorations';
import { MapTiles } from './MapTiles';

export interface StaticMapViewProps {
  height: string;
  zoom: number;
  mapType: MapType;
  /** The map's ground, chosen by what lies around the map: in here the theme is the paper's. */
  background: string;
  marker?: boolean;
  markerPosition?: LatLng;
  panOffset?: { x: number; y: number };
}

// A stand-in map surface: a tile grid at the right coordinates for the current
// position and zoom, with the usual furniture drawn over it.
export const StaticMapView: FC<StaticMapViewProps> = ({
  height,
  zoom,
  mapType,
  background,
  marker,
  markerPosition,
  panOffset = { x: 0, y: 0 },
}) => {
  const tileOrigin = useMemo(
    () =>
      markerPosition ? getTileCoordinates(markerPosition.lat, markerPosition.lng, zoom) : null,
    [markerPosition, zoom],
  );

  return (
    <Box
      data-testid="static-map-view"
      sx={{
        width: '100%',
        height,
        position: 'relative',
        background,
        overflow: 'hidden',
      }}
    >
      <MapTiles origin={tileOrigin} zoom={zoom} mapType={mapType} panOffset={panOffset} />
      <MapRoads />
      {marker && <MapCentreMarker />}
      <MapDecorativePins />
      <MapCompass />
    </Box>
  );
};
