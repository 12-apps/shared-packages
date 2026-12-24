import Box from '@mui/material/Box/index.js';
import Paper from '@mui/material/Paper/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import { alpha, styled, useTheme } from '@mui/material/styles/index.js';
import type { FC } from 'react';
import React from 'react';

import { glassStyles, resolveMapCopy, resolveMapPreviewProps } from './MapPreview.helpers';
import { DEFAULT_MAP_HEIGHT, SHORT_MAP, TIGHT_MAP } from './MapPreview.metrics';
import type { MapPreviewProps } from './MapPreview.types';
import { MapScaleBar } from './MapDecorations';
import { MapLayers } from './MapLayers';
import { MapCoordinates, MapMarkers } from './MapMarkers';
import { clearOfControls, surfaceBackground } from './mapSurface';
import { StaticMapView } from './StaticMapView';
import { useMapPreview } from './useMapPreview';
import { rem } from '../../../tokens/relative';

// Kept module-local: styled() components cannot be exported across a module
// boundary here without tripping TS2742.
const MapContainer = styled(Paper)(({ theme }) => ({
  position: 'relative',
  width: '100%',
  borderRadius: theme.shape.borderRadius * 2,
  overflow: 'hidden',
  background: `linear-gradient(135deg, ${alpha(theme.palette.background.paper, 0.9)} 0%, ${alpha(theme.palette.background.paper, 0.8)} 100%)`,
  border: `1px solid ${alpha(theme.palette.divider, 0.18)}`,
}));

const MapWrapper = styled(Box)<{ height: string }>(({ height }) => ({
  width: '100%',
  height,
  position: 'relative',
  container: 'map-preview / size',
}));

const tightMap = (theme: Theme): string => {
  const { height, narrow } = TIGHT_MAP;
  return `(height < ${rem(theme, height)}) or ((width < ${rem(theme, narrow.width)}) and (height < ${rem(theme, narrow.height)}))`;
};

// The coordinates and the scale. Where both do not fit side by side, the scale
// goes above. A press between them, or on the scale, is the map's. It comes after
// the route and the heatmap, at their level, so they pass behind its words.
const BottomRow = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'besideControls',
})<{ besideControls: boolean }>(({ theme, besideControls }) => ({
  position: 'absolute',
  bottom: theme.spacing(2),
  left: theme.spacing(2),
  right: theme.spacing(2),
  display: 'flex',
  flexWrap: 'wrap-reverse',
  justifyContent: 'space-between',
  alignItems: 'flex-start',
  gap: theme.spacing(1),
  pointerEvents: 'none',
  zIndex: 1,
  [`@container map-preview ${tightMap(theme)}`]:
    besideControls ? { right: clearOfControls(theme) } : {},
  // As close to the edges as the controls are there, or the scale goes under the search field.
  [`@container map-preview (height < ${rem(theme, SHORT_MAP.height)})`]: {
    bottom: rem(theme, SHORT_MAP.edge),
    left: rem(theme, SHORT_MAP.edge),
    ...(besideControls ? {} : { right: rem(theme, SHORT_MAP.edge) }),
    gap: rem(theme, SHORT_MAP.gap),
  },
}));

const cursorFor = (grabbing: boolean, interactive: boolean): string => {
  if (grabbing) return 'grabbing';
  return interactive ? 'grab' : 'default';
};

export const MapPreview: FC<MapPreviewProps> = (componentProps) => {
  const props = resolveMapPreviewProps(componentProps);
  const theme = useTheme();
  const { containerRef, view, controls, pointer, search, handleMapClick } = useMapPreview(props);

  const height = controls.isFullscreen ? '100vh' : (props.height ?? rem(theme, DEFAULT_MAP_HEIGHT));
  const grabbing = pointer.isDragging || pointer.isPanning;

  return (
    <MapContainer
      ref={containerRef}
      elevation={props.variant === 'glass' ? 0 : 2}
      data-testid="map-preview-container"
      role="img"
      aria-label={resolveMapCopy(props.copy).viewDescription(
        view.markerPosition.lat.toFixed(4),
        view.markerPosition.lng.toFixed(4),
        view.zoom,
      )}
      tabIndex={0}
      aria-live="polite"
      aria-atomic="true"
      sx={glassStyles(props.variant, theme)}
    >
      <MapWrapper
        height={height}
        onClick={handleMapClick}
        onMouseDown={pointer.handleMouseDown}
        onMouseMove={pointer.handleMouseMove}
        onMouseUp={pointer.handleMouseUp}
        onMouseLeave={pointer.handleMouseUp}
        style={{
          cursor: cursorFor(grabbing, props.interactive),
          transition: props.animated ? 'all 0.3s ease' : 'none',
        }}
      >
        <StaticMapView
          height={height}
          zoom={view.zoom}
          mapType={view.mapType}
          background={surfaceBackground(view.mapType, theme)}
          // The built-in centre marker steps aside for an explicit marker list.
          marker={props.marker && props.markers.length === 0}
          markerPosition={view.markerPosition}
          panOffset={view.panOffset}
        />

        <MapMarkers markers={props.markers} centre={view.markerPosition} animated={props.animated} />

        <MapLayers
          settings={props}
          zoom={view.zoom}
          mapType={view.mapType}
          search={search}
          controls={controls}
        />

        <BottomRow besideControls={props.showControls}>
          <MapCoordinates position={view.markerPosition} zoom={view.zoom} copy={props.copy} />
          <MapScaleBar zoom={view.zoom} />
        </BottomRow>
      </MapWrapper>
    </MapContainer>
  );
};

export default MapPreview;
