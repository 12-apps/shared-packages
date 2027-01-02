import LocationIcon from '@mui/icons-material/LocationOn';
import NavigationIcon from '@mui/icons-material/Navigation';
import PlaceIcon from '@mui/icons-material/Place';
import Box from '@mui/material/Box/index.js';
import Typography from '@mui/material/Typography/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import type { FC } from 'react';
import React from 'react';

import { getScaleDistance } from './mapProjection';
import {
  COMPASS,
  DECORATIVE_PINS,
  MARKER,
  ROADS,
  SCALE_BAR,
} from './MapPreview.metrics';
import { mapPanes } from './MapPreview.ink';
import type { MapType } from './MapPreview.types';
import { bounceKeyframes, inkOf } from './mapSurface';
import { shadowInk } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';

// Decorative only: these give the mock surface something to look like without
// standing in for real map data.
export const MapRoads: FC = () => {
  const theme = useTheme();

  return (
    <Box sx={{ position: 'absolute', ...ROADS.box }}>
      <svg width="100%" height="100%" style={{ position: 'absolute' }}>
        {ROADS.paths.map((path) => (
          <path key={path.d} {...path} stroke={theme.palette.text.secondary} fill="none" />
        ))}
      </svg>
    </Box>
  );
};

const DecorativePin: FC<{ top: string; left: string; mapType: MapType }> = ({ top, left, mapType }) => {
  const theme = useTheme();

  return (
    <Box sx={{ position: 'absolute', top, left, opacity: DECORATIVE_PINS.opacity }}>
      <PlaceIcon sx={{ fontSize: rem(theme, DECORATIVE_PINS.size), color: inkOf(theme, mapType).pin }} />
    </Box>
  );
};

export const MapDecorativePins: FC<{ mapType: MapType }> = ({ mapType }) => (
  <>
    {DECORATIVE_PINS.places.map((place) => (
      <DecorativePin key={place.top} mapType={mapType} {...place} />
    ))}
  </>
);

export const MapCentreMarker: FC<{ mapType: MapType }> = ({ mapType }) => {
  const theme = useTheme();

  return (
    <Box
      data-testid="map-marker"
      sx={{
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -100%)',
        zIndex: 2,
        filter: `drop-shadow(${rems(theme, 0, 2, 4)} ${shadowInk(theme, 0.3)})`,
      }}
    >
      <LocationIcon
        sx={{
          fontSize: rem(theme, MARKER.centreSize),
          color: inkOf(theme, mapType).marker,
          animation: 'bounce 2s infinite',
          '@keyframes bounce': bounceKeyframes(theme),
        }}
      />
    </Box>
  );
};

export const MapScaleBar: FC<{ zoom: number; mapType: MapType }> = ({ zoom, mapType }) => {
  const theme = useTheme();
  const ink = inkOf(theme, mapType).scale;

  return (
    <Box
      data-testid="map-scale"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 0.5,
        padding: theme.spacing(0.5, 1),
        background: mapPanes(theme).quiet,
        borderRadius: theme.shape.borderRadius,
        fontSize: rem(theme, 12),
        color: ink,
      }}
    >
      <Box
        sx={{
          width: rem(theme, SCALE_BAR.width),
          height: rem(theme, SCALE_BAR.thickness),
          background: ink,
          position: 'relative',
          // The end caps that make the bar read as a measurement.
          '&::before, &::after': {
            content: '""',
            position: 'absolute',
            width: rem(theme, SCALE_BAR.cap.width),
            height: rem(theme, SCALE_BAR.cap.height),
            background: ink,
          },
          '&::before': { left: 0, top: rem(theme, SCALE_BAR.cap.top) },
          '&::after': { right: 0, top: rem(theme, SCALE_BAR.cap.top) },
        }}
      />
      <Typography variant="caption">{getScaleDistance(zoom)}</Typography>
    </Box>
  );
};

export const MapCompass: FC<{ mapType: MapType }> = ({ mapType }) => {
  const theme = useTheme();

  return (
    <Box
      data-testid="map-compass"
      sx={{
        position: 'absolute',
        top: theme.spacing(2),
        left: theme.spacing(2),
        width: rem(theme, COMPASS.size),
        height: rem(theme, COMPASS.size),
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: mapPanes(theme).quiet,
        borderRadius: '50%',
        boxShadow: theme.shadows[2],
      }}
    >
      <NavigationIcon
        sx={{ fontSize: rem(theme, COMPASS.glyph), color: inkOf(theme, mapType).compass, transform: `rotate(${COMPASS.turn})` }}
      />
    </Box>
  );
};
