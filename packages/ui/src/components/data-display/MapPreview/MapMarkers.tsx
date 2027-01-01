import LocationIcon from '@mui/icons-material/LocationOn';
import Box from '@mui/material/Box/index.js';
import Tooltip from '@mui/material/Tooltip/index.js';
import Typography from '@mui/material/Typography/index.js';
import { styled, useTheme } from '@mui/material/styles/index.js';
import type { FC } from 'react';
import React from 'react';

import { MARKER_PIXELS_PER_DEGREE } from './MapPreview.constants';
import { resolveMapCopy } from './MapPreview.helpers';
import { MARKER } from './MapPreview.metrics';
import { mapPanes } from './MapPreview.ink';
import type { LatLng, MapMarker, MapType } from './MapPreview.types';
import type { MapPreviewCopy } from '../../../copy';
import { bounceKeyframes, inkOf } from './mapSurface';
import { shadowInk } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';
import { HINT_SLOT } from '../hint-paint';

// Kept module-local: styled() components cannot be exported across a module
// boundary here without tripping TS2742.
const CoordinatesDisplay = styled(Box)(({ theme }) => ({
  pointerEvents: 'auto',
  padding: theme.spacing(1, 1.5),
  background: mapPanes(theme).solid,
  backdropFilter: `blur(${rem(theme, 10)})`,
  WebkitBackdropFilter: `blur(${rem(theme, 10)})`,
  border: `1px solid ${mapPanes(theme).edge}`,
  borderRadius: theme.shape.borderRadius,
}));

export interface MapMarkersProps {
  markers: MapMarker[];
  centre: LatLng;
  animated: boolean;
  mapType: MapType;
}

// Markers are placed relative to the current centre, so panning moves them with
// the surface.
export const MapMarkers: FC<MapMarkersProps> = ({ markers, centre, animated, mapType }) => {
  const theme = useTheme();

  return (
    <>
      {markers.map((markerItem, index) => (
        <Box
          key={`${markerItem.position.lat}-${markerItem.position.lng}-${index}`}
          data-testid={`map-marker-${index}`}
          sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: `translate(
              ${rem(theme, (markerItem.position.lng - centre.lng) * MARKER_PIXELS_PER_DEGREE)},
              ${rem(theme, -(markerItem.position.lat - centre.lat) * MARKER_PIXELS_PER_DEGREE)}
            )`,
            zIndex: 3,
            cursor: markerItem.onClick ? 'pointer' : 'default',
          }}
          onClick={markerItem.onClick}
          title={markerItem.title}
        >
          <Tooltip title={markerItem.description || markerItem.title || ''} slotProps={HINT_SLOT}>
            <LocationIcon
              sx={{
                fontSize: rem(theme, MARKER.size),
                color: inkOf(theme, mapType).marker,
                filter: `drop-shadow(${rems(theme, 0, 2, 4)} ${shadowInk(theme, 0.3)})`,
                animation: animated ? 'bounce 2s infinite' : 'none',
                '@keyframes bounce': bounceKeyframes(theme),
              }}
            />
          </Tooltip>
        </Box>
      ))}
    </>
  );
};

export const MapCoordinates: FC<{ position: LatLng; zoom: number; mapType: MapType; copy: MapPreviewCopy }> = ({
  position,
  zoom,
  mapType,
  copy,
}) => {
  const ink = inkOf(useTheme(), mapType).coordinates;
  const text = resolveMapCopy(copy);
  return (
  <CoordinatesDisplay data-testid="coordinates-display">
    <Typography variant="caption" sx={{ color: ink, fontFamily: 'monospace' }}>
      {text.coordinates(position.lat.toFixed(6), position.lng.toFixed(6))}
    </Typography>
    {zoom > 0 && (
      <Typography variant="caption" sx={{ color: ink, fontFamily: 'monospace', display: 'block' }}>
        {text.zoomLevel(zoom)}
      </Typography>
    )}
  </CoordinatesDisplay>
  );
};
