import FullscreenIcon from '@mui/icons-material/Fullscreen';
import LayersIcon from '@mui/icons-material/Layers';
import CenterIcon from '@mui/icons-material/MyLocation';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import ZoomOutIcon from '@mui/icons-material/ZoomOut';
import Box from '@mui/material/Box/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Tooltip from '@mui/material/Tooltip/index.js';
import { styled, useTheme } from '@mui/material/styles/index.js';
import type { FC } from 'react';
import React from 'react';

import { MAX_ZOOM, MIN_ZOOM } from './MapPreview.constants';
import { resolveMapCopy } from './MapPreview.helpers';
import { mapPanes } from './MapPreview.ink';
import { SHORT_MAP } from './MapPreview.metrics';
import type { MapType } from './MapPreview.types';
import type { MapPreviewCopy } from '../../../copy';
import { inkOf } from './mapSurface';
import { heldFocusRing } from '../../form/Button/Button.held';
import { rem } from '../../../tokens/relative';
import { HINT_SLOT } from '../hint-paint';

// Kept module-local: the inferred type of a styled() component cannot be named
// across a module boundary here (TS2742).
const MapControls = styled(Box)(({ theme }) => ({
  position: 'absolute',
  top: theme.spacing(2),
  right: theme.spacing(2),
  zIndex: 1,
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(1),
  [`@container map-preview (height < ${rem(theme, SHORT_MAP.height)})`]: {
    top: rem(theme, SHORT_MAP.edge),
    right: rem(theme, SHORT_MAP.edge),
    gap: rem(theme, SHORT_MAP.gap),
  },
}));

const ControlButton = styled(IconButton, {
  shouldForwardProp: (prop) => prop !== 'glyph',
})<{ glyph: string }>(({ theme, glyph }) => ({
  color: glyph,
  background: mapPanes(theme).solid,
  backdropFilter: `blur(${rem(theme, 10)})`,
  WebkitBackdropFilter: `blur(${rem(theme, 10)})`,
  border: `1px solid ${mapPanes(theme).edge}`,
  boxShadow: theme.shadows[2],
  // Kept clickable while disabled so hover tooltips still work at the limits.
  pointerEvents: 'auto',
  '&:hover': {
    background: theme.palette.background.paper,
    transform: 'scale(1.05)',
  },
  '&.Mui-disabled': {
    opacity: 0.5,
    pointerEvents: 'auto',
    ...heldFocusRing(theme),
  },
}));

/**
 * A zoom button at its limit: named unavailable and drawn so by MUI's class, but
 * not `disabled`, because a browser takes the focus from a disabled button.
 */
const zoomProps = (atLimit: boolean, onClick: () => void) =>
  atLimit ? { 'aria-disabled': true, disableRipple: true, className: 'Mui-disabled' } : { onClick };

export interface MapControlBarProps {
  /**
   * The six controls' names. Every one is a glyph with a `title` AND an
   * `aria-label`, so this object is both the tooltip and what a screen reader
   * reads — REQUIRED, because a default is one language for every adopter.
   */
  copy: MapPreviewCopy;
  zoom: number;
  mapType: MapType;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onCenter: () => void;
  onToggleMapType: () => void;
  onToggleFullscreen: () => void;
}

export const MapControlBar: FC<MapControlBarProps> = ({
  copy,
  zoom,
  mapType,
  onZoomIn,
  onZoomOut,
  onCenter,
  onToggleMapType,
  onToggleFullscreen,
}) => {
  const text = resolveMapCopy(copy);
  const glyph = inkOf(useTheme(), mapType).control;
  return (
  <MapControls data-testid="map-controls">
    <Tooltip title={copy.zoomIn} placement="left" slotProps={HINT_SLOT}>
      <ControlButton
        size="small"
        glyph={glyph}
        {...zoomProps(zoom >= MAX_ZOOM, onZoomIn)}
        aria-label={copy.zoomIn}
        data-testid="zoom-in-button"
      >
        <ZoomInIcon fontSize="small" />
      </ControlButton>
    </Tooltip>
    <Tooltip title={copy.zoomOut} placement="left" slotProps={HINT_SLOT}>
      <ControlButton
        size="small"
        glyph={glyph}
        {...zoomProps(zoom <= MIN_ZOOM, onZoomOut)}
        aria-label={copy.zoomOut}
        data-testid="zoom-out-button"
      >
        <ZoomOutIcon fontSize="small" />
      </ControlButton>
    </Tooltip>
    <Tooltip title={copy.center} placement="left" slotProps={HINT_SLOT}>
      <ControlButton
        size="small"
        glyph={glyph}
        onClick={onCenter}
        aria-label={copy.center}
        data-testid="center-button"
      >
        <CenterIcon fontSize="small" />
      </ControlButton>
    </Tooltip>
    <Tooltip title={text.mapTypeTitle(text.mapTypeNames[mapType])} placement="left" slotProps={HINT_SLOT}>
      <ControlButton
        size="small"
        glyph={glyph}
        onClick={onToggleMapType}
        aria-label={copy.mapType}
        data-testid="map-type-button"
      >
        <LayersIcon fontSize="small" />
      </ControlButton>
    </Tooltip>
    <Tooltip title={copy.fullscreen} placement="left" slotProps={HINT_SLOT}>
      <ControlButton
        size="small"
        glyph={glyph}
        onClick={onToggleFullscreen}
        aria-label={copy.fullscreen}
        data-testid="fullscreen-button"
      >
        <FullscreenIcon fontSize="small" />
      </ControlButton>
    </Tooltip>
  </MapControls>
  );
};
