import { screen, within } from '@testing-library/react';
import * as React from 'react';

import { REGION_MAP_AREAS, REGION_MAP_CENTER, REGION_MAP_COPY } from '../RegionMap.fixtures';
import { rowInk, toggleInk } from '../RegionMap.ink';
import type { RegionMapCopy, RegionMapRegion } from '../RegionMap.types';
import { type Mark, readsOnGrounds, readsOnWashes, type Renderer, type Word } from '../../../../tokens/__tests__/reads-on-grounds';

interface MapProps {
  regions: readonly RegionMapRegion[];
  center: typeof REGION_MAP_CENTER;
  circles: { radiusMetres: number }[];
  copy: RegionMapCopy;
  listMode: 'shown' | 'collapsed';
  onToggle: () => void;
  dataTestId: string;
}

const [INSIDE, OUTSIDE, EXCLUDED] = REGION_MAP_AREAS as [RegionMapRegion, RegionMapRegion, RegionMapRegion];
const REGIONS: RegionMapRegion[] = [
  { ...INSIDE, detail: 'inside detail' },
  { ...OUTSIDE, outside: true, listed: true, detail: 'outside detail' },
  { ...EXCLUDED, excluded: true, detail: 'excluded detail' },
];
const TOGGLE = 'See the 3 neighbourhoods as a list';

const legend = () => within(screen.getByTestId('map-legend'));
const row = (region: RegionMapRegion) => within(screen.getByTestId(`map-row-${region.id}`));
const words = (): Word[] => [
  ['list label', screen.getByText(REGION_MAP_COPY.listLabel)],
  ...['Not delivered to', '3 km radius', 'Store'].map((text): Word => [text, legend().getByText(text)]),
  ...REGIONS.flatMap((region): Word[] => [
    [`${region.detail} row's name`, row(region).getByText(region.name)],
    [region.detail!, row(region).getByText(region.detail!)],
  ]),
];
const marks = (): Mark[] => {
  const swatch = (text: string): CSSStyleDeclaration => getComputedStyle(legend().getByText(text).previousElementSibling!);
  const around = screen.getByTestId('map-legend');
  return [
    ['hatch edge', swatch('Not delivered to').borderTopColor, around],
    ['circle', swatch('3 km radius').borderTopColor, around],
    ['centre', swatch('Store').backgroundColor, around],
  ];
};

/** The words and marks a region map writes straight on what lies around it (FUT-8239). */
export function regionMapInkCases({ RegionMap, ...renderer }: Renderer & { RegionMap: React.ComponentType<MapProps> }): void {
  const map = (listMode: MapProps['listMode']) => (): React.JSX.Element => (
    <RegionMap regions={REGIONS} center={REGION_MAP_CENTER} circles={[{ radiusMetres: 3000 }]} copy={REGION_MAP_COPY} listMode={listMode} onToggle={() => {}} dataTestId="map" />
  );
  readsOnGrounds('RegionMap', renderer, {
    'the open list': { draw: map('shown'), words, marks },
    'the closed list': { draw: map('collapsed'), words: () => [['toggle', screen.getByText(TOGGLE)]] },
  });
}

/** The words of a row and of the toggle on the wash each lays. An excluded row has a ground of its own. */
export function regionMapWashCases(): void {
  readsOnWashes('RegionMap', (theme) => {
    const [row, quiet, toggle] = [rowInk(theme, false, false), rowInk(theme, false, true), toggleInk(theme, theme.palette.action.hover)];
    return [
      ['a row', row.name, row.pressedGround],
      ["a row's detail", row.detail, row.pressedGround],
      ['a quiet row', quiet.name, quiet.pressedGround],
      ['the toggle', toggle.word, toggle.wash],
    ];
  });
}
