import type React from 'react';
import { useCallback, useRef, useState } from 'react';

import type { LatLng, MapType } from './MapPreview.types';
import { clickedNear, dragFrom, isSlide, useAddressSearch, useMapViewControls } from './mapState';

export { useMapView } from './mapState';

export const useMapControls = ({
  containerRef,
  ...view
}: {
  coordinates: LatLng;
  zoom: number;
  mapType: MapType;
  zoomTo: (zoom: number) => void;
  setMapType: (type: MapType) => void;
  setMarkerPosition: (position: LatLng) => void;
  setPanOffset: (offset: { x: number; y: number }) => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);

  const viewControls = useMapViewControls(view);

  const handleToggleFullscreen = useCallback(() => {
    if (!isFullscreen && containerRef.current) {
      containerRef.current.requestFullscreen?.();
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.();
    }
    setIsFullscreen((prev) => !prev);
  }, [isFullscreen, containerRef]);

  return { isFullscreen, ...viewControls, handleToggleFullscreen };
};

interface DragStart {
  x: number;
  y: number;
  lat: number;
  lng: number;
}

interface PanStart {
  x: number;
  y: number;
  offsetX: number;
  offsetY: number;
}

const isOnMapSurface = (target: HTMLElement): boolean =>
  target.dataset.testid === 'static-map-view' ||
  Boolean(target.closest('[data-testid="static-map-view"]'));

/**
 * Whether an event is the map's own, and not one of the controls or the search
 * field that stand over it, nor of a tooltip React hands up from outside it. The
 * map lets these go by instead of the bars stopping them: a listener of the page,
 * like the one that closes an InteractiveTooltip, still has to hear them.
 */
const isOfTheMap = ({ target, currentTarget }: React.MouseEvent<HTMLElement>): boolean =>
  currentTarget.contains(target as Node) &&
  !(target as Element).closest('[data-testid="map-controls"], [data-testid="map-search"]');

const panTo = (event: React.MouseEvent, start: PanStart) => ({
  x: start.offsetX + (event.clientX - start.x),
  y: start.offsetY + (event.clientY - start.y),
});

const dragTo = (event: React.MouseEvent, start: DragStart): LatLng =>
  dragFrom(start, event.clientX - start.x, event.clientY - start.y);

/** What tells a drag from a click on the map. */
const usePress = () => {
  // A browser ends every press with a click: one that dragged or panned, or began
  // on a control and was let go over the map, is not a click on the map.
  const notAClick = useRef(false);
  // Where the press began, kept when the pointer leaves the map: only then can the
  // place it is let go say how far it went.
  const pressedAt = useRef<{ x: number; y: number } | null>(null);

  // A hand that slips a few px still clicks, and moves nothing. Once past that the
  // press is a drag until the next one, even back where it began.
  const hasSlid = useCallback((event: React.MouseEvent): boolean => {
    const start = pressedAt.current;
    if (start && isSlide(event.clientX - start.x, event.clientY - start.y)) notAClick.current = true;
    return notAClick.current;
  }, []);

  const beginPress = useCallback((event: React.MouseEvent<HTMLElement>, interactive: boolean): boolean => {
    notAClick.current = !isOfTheMap(event);
    const begun = interactive && !notAClick.current;
    pressedAt.current = begun ? { x: event.clientX, y: event.clientY } : null;
    return begun;
  }, []);

  return { notAClick, beginPress, hasSlid };
};

// Shift-drag pans the surface; a plain drag moves the marker.
export const useMapPointer = ({
  interactive,
  markerPosition,
  panOffset,
  onMarkerDrag,
  setMarkerPosition,
  setPanOffset,
}: {
  interactive: boolean;
  markerPosition: LatLng;
  panOffset: { x: number; y: number };
  onMarkerDrag?: (coords: LatLng) => void;
  setMarkerPosition: (position: LatLng) => void;
  setPanOffset: (offset: { x: number; y: number }) => void;
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const dragStartRef = useRef<DragStart | null>(null);
  const panStartRef = useRef<PanStart | null>(null);
  const { notAClick, beginPress, hasSlid } = usePress();

  const handleMouseDown = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!beginPress(event, interactive)) return;
      const { clientX: x, clientY: y } = event;

      if (isOnMapSurface(event.target as HTMLElement) && event.shiftKey) {
        setIsPanning(true);
        panStartRef.current = { x, y, offsetX: panOffset.x, offsetY: panOffset.y };
        return;
      }

      setIsDragging(true);
      dragStartRef.current = { x, y, lat: markerPosition.lat, lng: markerPosition.lng };
    },
    [beginPress, interactive, markerPosition, panOffset],
  );

  const handleMouseMove = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!hasSlid(event)) return;

      const panStart = panStartRef.current;
      if (isPanning && panStart) {
        setPanOffset(panTo(event, panStart));
        return;
      }

      const dragStart = dragStartRef.current;
      if (!isDragging || !dragStart) return;

      const position = dragTo(event, dragStart);
      setMarkerPosition(position);
      onMarkerDrag?.(position);
    },
    [hasSlid, isDragging, isPanning, onMarkerDrag, setMarkerPosition, setPanOffset],
  );

  // Also where the pointer leaves the map.
  const handleMouseUp = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    hasSlid(event);
    setIsDragging(false);
    setIsPanning(false);
    dragStartRef.current = null;
    panStartRef.current = null;
  }, [hasSlid]);

  return { isDragging, isPanning, notAClick, handleMouseDown, handleMouseMove, handleMouseUp };
};

export const useMapSearch = ({
  zoomTo,
  setMarkerPosition,
}: {
  zoomTo: (zoom: number) => void;
  setMarkerPosition: (position: LatLng) => void;
}) => {
  const { search, ...field } = useAddressSearch({ zoomTo, setMarkerPosition });

  const handleSearch = useCallback(
    async (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter') await search();
    },
    [search],
  );

  return { ...field, handleSearch };
};

export const useMapClick = ({
  coordinates,
  interactive,
  notAClick,
  onMapClick,
  onMarkerDrag,
  setMarkerPosition,
}: {
  coordinates: LatLng;
  interactive: boolean;
  notAClick: React.RefObject<boolean>;
  onMapClick?: (lat: number, lng: number) => void;
  onMarkerDrag?: (coords: LatLng) => void;
  setMarkerPosition: (position: LatLng) => void;
}) =>
  useCallback((event: React.MouseEvent<HTMLElement>) => {
    const ignored = notAClick.current || !isOfTheMap(event);
    notAClick.current = false;
    if (ignored) return;

    const coords = clickedNear(coordinates);

    onMapClick?.(coords.lat, coords.lng);

    if (interactive && onMarkerDrag) {
      setMarkerPosition(coords);
      onMarkerDrag(coords);
    }
  }, [coordinates, interactive, notAClick, onMapClick, onMarkerDrag, setMarkerPosition]);
