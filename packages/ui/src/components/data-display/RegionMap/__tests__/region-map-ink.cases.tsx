import { render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { expect, it } from 'vitest';

import { REGION_MAP_AREAS, REGION_MAP_CENTER, REGION_MAP_COPY } from '../RegionMap.fixtures';
import { drawingInk, rowInk, toggleInk } from '../RegionMap.ink';
import type { RegionMapCopy, RegionMapGhost, RegionMapPin, RegionMapRegion } from '../RegionMap.types';
import type { UiTheme } from '../../../../tokens/theme';
import { settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { type Mark, readsOnGrounds, readsOnWashes, type Renderer, type Word, washesShowOnTints } from '../../../../tokens/__tests__/reads-on-grounds';

interface MapProps {
  regions: readonly RegionMapRegion[];
  center: typeof REGION_MAP_CENTER;
  circles: { radiusMetres: number }[];
  copy: RegionMapCopy;
  listMode: 'shown' | 'collapsed';
  onToggle: () => void;
  dataTestId: string;
  highlightedIds?: readonly string[];
  pin?: RegionMapPin;
  ghost?: RegionMapGhost;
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

/** The words of a row and of the toggle on the wash each lays. An excluded row has a ground of its own. */
const washed = (theme: UiTheme): (readonly [string, string, string])[] => {
  const [row, quiet, toggle] = [rowInk(theme, false, false), rowInk(theme, false, true), toggleInk(theme, theme.palette.action.hover)];
  return [
    ['a row', row.name, row.pressedGround],
    ["a row's detail", row.detail, row.pressedGround],
    ['a quiet row', quiet.name, quiet.pressedGround],
    ['the toggle', toggle.word, toggle.wash],
  ];
};

/** The drawing under a brand too light to be seen: each paint, and the least it makes on the paper where it is a line or a mark. */
const DIM = settingTheme('light', 4.5, 3, '#ffe082');
const drawing = drawingInk(DIM);
const HIGHLIGHT = `[data-testid="map-highlight-${INSIDE.id}"]`;
const PIN: RegionMapPin = { at: REGION_MAP_CENTER, label: 'Store', ariaLabel: 'Store pin', onDrop: () => {} };
const drawnPaints: readonly (readonly [string, string, 'fill' | 'stroke', string, number, RegionMapPin | undefined])[] = [
  ["a highlighted area's fill", HIGHLIGHT, 'fill', drawing.highlight, 1, undefined],
  ["a highlighted area's line", HIGHLIGHT, 'stroke', drawing.pin, 3, undefined],
  ['the ground of the hatch', 'pattern rect', 'fill', drawing.hatch, 1, undefined],
  ['a dashed circle', 'circle[r="3000"]', 'stroke', drawing.circle, 3, undefined],
  ['the centre', '[data-testid="map-center"]', 'fill', drawing.pin, 3, undefined],
  ['a circle round the pin', 'circle[r="3000"]', 'stroke', drawing.pin, 3, PIN],
  ['the inside of a circle round the pin', 'circle[r="3000"]', 'fill', drawing.pinCircle, 1, PIN],
  ['the dot where the circles stood', '[data-testid="map-ghost"] circle:last-of-type', 'fill', drawing.ghostDot, 1, PIN],
];

/** The words and marks a region map writes straight on what lies around it (FUT-8239). */
export function regionMapInkCases({ RegionMap, ...renderer }: Renderer & { RegionMap: React.ComponentType<MapProps> }): void {
  const map = (listMode: MapProps['listMode']) => (): React.JSX.Element => (
    <RegionMap regions={REGIONS} center={REGION_MAP_CENTER} circles={[{ radiusMetres: 3000 }]} copy={REGION_MAP_COPY} listMode={listMode} onToggle={() => {}} dataTestId="map" />
  );
  readsOnGrounds('RegionMap', renderer, {
    'the open list': { draw: map('shown'), words, marks },
    'the closed list': { draw: map('collapsed'), words: () => [['toggle', screen.getByText(TOGGLE)]] },
  });
  readsOnWashes('RegionMap', washed);
  washesShowOnTints('RegionMap', renderer, { draw: map('shown'), drawn: () => [], words, under: washed });
  it.each(drawnPaints)('RegionMap draws %s in its own ink', (_name, selector, attribute, ink, least, pin) => {
    const { container } = render(
      renderer.wrap(
        DIM,
        <RegionMap
          regions={REGIONS}
          center={REGION_MAP_CENTER}
          circles={[{ radiusMetres: 3000 }]}
          copy={REGION_MAP_COPY}
          listMode="shown"
          onToggle={() => {}}
          dataTestId="map"
          highlightedIds={[INSIDE.id]}
          pin={pin}
          ghost={pin && { at: REGION_MAP_CENTER, radiusMetres: 2000 }}
        />,
      ),
    );
    const paint = container.querySelector(selector)!.getAttribute(attribute)!;
    expect(paint).toBe(ink);
    expect(exactSeen(paint, DIM.palette.background.paper)).toBeGreaterThanOrEqual(least);
  });
}
