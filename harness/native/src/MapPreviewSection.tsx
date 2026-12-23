import { MapPreview } from '@12-apps/ui/data-display/MapPreview';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

type Place = { lat: number; lng: number };

const PLACE: Place = { lat: -23.55052, lng: -46.633308 };
const STORES = [
  { position: { lat: -23.56, lng: -46.65 }, title: 'Loja Paulista' },
  { position: { lat: -23.54, lng: -46.62 }, title: 'Loja Brás' },
];
const COPY = {
  zoomIn: 'Aproximar',
  zoomOut: 'Afastar',
  center: 'Centralizar',
  mapType: 'Tipo de mapa',
  fullscreen: 'Tela cheia',
  search: 'Buscar endereço',
};

const words = ({ lat, lng }: Place): string => `${lat.toFixed(6)} ${lng.toFixed(6)}`;

/** A map a finger moves, one that lets the page scroll, one too short for a single column of controls, and one as tall as its parent. */
export function MapPreviewSection(): React.JSX.Element {
  const [place, setPlace] = React.useState(PLACE);
  return (
    <Section title="MapPreview" testID="section-map-preview">
      <Box testID="map-interactive">
        <MapPreview copy={COPY} center={PLACE} interactive animated={false} showSearch onMarkerDrag={setPlace} />
      </Box>
      <Text testID="map-place">{words(place)}</Text>
      <Box testID="map-still">
        <MapPreview copy={COPY} center={PLACE} markers={STORES} animated={false} height="200px" />
      </Box>
      <Box testID="map-share" height={200}>
        <MapPreview copy={COPY} center={PLACE} animated={false} height="100%" showSearch />
      </Box>
    </Section>
  );
}
