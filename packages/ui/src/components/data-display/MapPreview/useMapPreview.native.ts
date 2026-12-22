import * as React from 'react';

import { useMapGestures } from './mapGestures.native';
import { onGlobe } from './mapPosition.native';
import type { ResolvedMapPreviewProps } from './mapProps';
import type { LatLng } from './MapPreview.types';
import { clickedNear, useAddressSearch, useMapView, useMapViewControls } from './mapState';

/** The host's centre, the same object for as long as it is the same place. */
function useCentre({ center, coordinates }: ResolvedMapPreviewProps): LatLng {
  const { lat, lng } = center ?? coordinates ?? { lat: 0, lng: 0 };
  return React.useMemo(() => ({ lat, lng }), [lat, lng]);
}

/** The map's state, and everything that writes to it: the finger, the controls and the search. */
export function useMapPreview(props: ResolvedMapPreviewProps) {
  const { interactive, onMapClick, onMarkerDrag } = props;
  const coordinates = useCentre(props);
  const view = useMapView({ coordinates, initialZoom: props.zoom, initialMapType: props.mapType });
  const controls = useMapViewControls({ ...view, coordinates });
  const search = useAddressSearch(view);

  const moveMarker = (position: LatLng): void => {
    view.setMarkerPosition(position);
    onMarkerDrag?.(position);
  };

  const gestures = useMapGestures({
    interactive,
    tappable: onMapClick !== undefined,
    markerPosition: view.markerPosition,
    panOffset: view.panOffset,
    onTap: () => {
      const position = onGlobe(clickedNear(coordinates));
      onMapClick?.(position.lat, position.lng);
      if (interactive && onMarkerDrag) moveMarker(position);
    },
    onDrag: moveMarker,
    onPan: view.setPanOffset,
  });

  return { view, controls, search, gestures };
}
