import { useCallback, useEffect, useRef, useState } from 'react';

import { geocode } from './mapProjection';
import {
  CITY_ZOOM,
  CLICK_JITTER_DEGREES,
  DRAG_DEGREES_PER_PIXEL,
  MAP_TYPES,
  MAX_ZOOM,
  MIN_ZOOM,
  TAP_SLOP,
} from './MapPreview.constants';
import type { LatLng, MapType } from './MapPreview.types';

/**
 * THE MAP'S STATE, FOR BOTH RENDERERS (FUT-7843).
 *
 * What the map shows and how each control moves it. How a press, a drag or a
 * key reaches it is each renderer's own (`./MapPreview.hooks`, `./mapGestures.native`).
 */

const ORIGIN = { x: 0, y: 0 };

export const useMapView = ({
  coordinates,
  initialZoom,
  initialMapType,
}: {
  coordinates: LatLng;
  initialZoom: number;
  initialMapType: MapType;
}) => {
  const [zoom, setZoom] = useState(initialZoom);
  const [mapType, setMapType] = useState<MapType>(initialMapType);
  const [markerPosition, setMarkerPosition] = useState(coordinates);
  const [panOffset, setPanOffset] = useState(ORIGIN);

  useEffect(() => {
    setMarkerPosition(coordinates);
  }, [coordinates]);

  // Panning is relative to the tile grid, so a zoom change invalidates it.
  const zoomTo = useCallback((next: number) => {
    setZoom(next);
    setPanOffset(ORIGIN);
  }, []);

  return {
    zoom,
    zoomTo,
    mapType,
    setMapType,
    markerPosition,
    setMarkerPosition,
    panOffset,
    setPanOffset,
  };
};

export const useMapViewControls = ({
  coordinates,
  zoom,
  mapType,
  zoomTo,
  setMapType,
  setMarkerPosition,
  setPanOffset,
}: {
  coordinates: LatLng;
  zoom: number;
  mapType: MapType;
  zoomTo: (zoom: number) => void;
  setMapType: (type: MapType) => void;
  setMarkerPosition: (position: LatLng) => void;
  setPanOffset: (offset: { x: number; y: number }) => void;
}) => {
  const handleZoomIn = useCallback(() => zoomTo(Math.min(zoom + 1, MAX_ZOOM)), [zoom, zoomTo]);
  const handleZoomOut = useCallback(() => zoomTo(Math.max(zoom - 1, MIN_ZOOM)), [zoom, zoomTo]);

  const handleCenter = useCallback(() => {
    setMarkerPosition({ ...coordinates });
    setPanOffset(ORIGIN);
  }, [coordinates, setMarkerPosition, setPanOffset]);

  const handleToggleMapType = useCallback(() => {
    const nextIndex = (MAP_TYPES.indexOf(mapType) + 1) % MAP_TYPES.length;
    setMapType(MAP_TYPES[nextIndex] as MapType);
  }, [mapType, setMapType]);

  return { handleZoomIn, handleZoomOut, handleCenter, handleToggleMapType };
};

/** Whether a press that slipped this far is a drag, and no longer a tap or a click. */
export const isSlide = (dx: number, dy: number): boolean => Math.hypot(dx, dy) > TAP_SLOP;

/** The position a drag of `dx`, `dy` px takes a marker that started at `start` to: down the screen is south. */
export const dragFrom = (start: LatLng, dx: number, dy: number): LatLng => ({
  lat: start.lat - dy * DRAG_DEGREES_PER_PIXEL,
  lng: start.lng + dx * DRAG_DEGREES_PER_PIXEL,
});

// Without a real projection there is nothing to convert a click position
// into, so the mock jitters around the centre instead.
export const clickedNear = (centre: LatLng): LatLng => ({
  lat: centre.lat + (Math.random() - 0.5) * CLICK_JITTER_DEGREES,
  lng: centre.lng + (Math.random() - 0.5) * CLICK_JITTER_DEGREES,
});

export const useAddressSearch = ({
  zoomTo,
  setMarkerPosition,
}: {
  zoomTo: (zoom: number) => void;
  setMarkerPosition: (position: LatLng) => void;
}) => {
  const [searchValue, setValue] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  // The field keeps the focus while it looks, so it still hears keys: neither a
  // second Enter nor a letter does anything until the answer is in.
  const inFlight = useRef(false);

  const setSearchValue = useCallback((value: string) => {
    if (!inFlight.current) setValue(value);
  }, []);

  const search = useCallback(async () => {
    if (!searchValue || inFlight.current) return;

    inFlight.current = true;
    setIsSearching(true);
    try {
      const result = await geocode(searchValue);
      // An unknown place leaves the map where it is; a production build would
      // surface an error here.
      if (!result) return;

      setMarkerPosition({ ...result });
      zoomTo(CITY_ZOOM);
    } finally {
      inFlight.current = false;
      setIsSearching(false);
    }
  }, [searchValue, zoomTo, setMarkerPosition]);

  return { searchValue, setSearchValue, isSearching, search };
};
