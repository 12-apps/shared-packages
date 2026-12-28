import { RegionMap, type RegionMapCenter, type RegionMapCopy, type RegionMapRegion } from '@12-apps/ui/data-display/RegionMap';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const STORE: RegionMapCenter = { latitude: -19.8157, longitude: -43.9542 };

/** Two areas either side of the store, a third of the map each. */
const AREAS: readonly RegionMapRegion[] = [
  { id: 'west', name: 'Venda Nova', rings: [ring(-0.024, -0.006)] },
  { id: 'east', name: 'Minascaixa', rings: [ring(0.006, 0.024)] },
];

function ring(west: number, east: number): [latitude: number, longitude: number][] {
  const at = (north: number, across: number): [number, number] => [STORE.latitude + north, STORE.longitude + across];
  return [at(0.009, west), at(0.009, east), at(-0.009, east), at(-0.009, west)];
}

const COPY: RegionMapCopy = {
  mapLabel: 'Mapa dos bairros em volta da loja',
  legendExcluded: 'Sem entrega',
  legendCircle: (metres) => `Raio de ${metres / 1000} km`,
  legendCenter: 'Loja',
  showList: (count) => `Ver ${count} bairros`,
  hideList: 'Fechar a lista',
  listLabel: 'Bairros',
  rowState: { excluded: 'Sem entrega', outside: 'Fora do raio' },
  scale: (metres) => `${metres} m`,
};

/** The map measures itself, takes a tap by its place and moves a pin its host holds. */
export function RegionMapSection(): React.JSX.Element {
  const [excluded, setExcluded] = React.useState<readonly string[]>([]);
  const [at, setAt] = React.useState(STORE);
  const [drops, setDrops] = React.useState(0);
  const regions = AREAS.map((area) => ({ ...area, excluded: excluded.includes(area.id) }));
  const onToggle = (id: string): void =>
    setExcluded((ids) => (ids.includes(id) ? ids.filter((one) => one !== id) : [...ids, id]));
  return (
    <Section title="RegionMap" testID="section-region-map">
      <RegionMap
        regions={regions}
        center={STORE}
        circles={[{ radiusMetres: 3000 }]}
        copy={COPY}
        labelMode="visible"
        listMode="shown"
        onToggle={onToggle}
        maxHeight="320px"
        dataTestId="region-map"
      />
      <Stack gap={1}>
        <RegionMap
          regions={[]}
          center={STORE}
          circles={[{ radiusMetres: 3000 }]}
          copy={COPY}
          listMode="none"
          pin={{ at, label: 'Loja', ariaLabel: 'Mover a loja', stepMetres: 300, onMove: setAt, onDrop: () => setDrops((count) => count + 1) }}
          maxHeight="320px"
          dataTestId="region-pin"
        />
        <Text testID="region-pin-drops">{`Soltou: ${drops}`}</Text>
      </Stack>
    </Section>
  );
}
