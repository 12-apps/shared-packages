import { screen } from '@testing-library/react';
import * as React from 'react';

import { FLEET, FLEET_COPY } from '../FleetMap.fixtures';
import type { FleetUnit } from '../FleetMap.types';
import { type FleetTheme, rosterInk } from '../FleetRoster.ink';
import { type Mark, readsOnGrounds, readsOnWashes, type Renderer, type Word, washesShowOnTints } from '../../../../tokens/__tests__/reads-on-grounds';

interface BoardProps {
  units: readonly FleetUnit[];
  copy: typeof FLEET_COPY;
  selectedId: string;
  dataTestId: string;
}

const part = (unit: FleetUnit, name: string): Element => screen.getByTestId(`fleet-${unit.id}-${name}`);

const words = (): Word[] => [
  ['title', screen.getByTestId('fleet-title')],
  ...FLEET.flatMap((unit) => ['label', 'meta', ...(unit.badge ? ['badge'] : [])].map((name): Word => [`${unit.id} ${name}`, part(unit, name)])),
];
const marks = (): Mark[] =>
  FLEET.map((unit) => [`${unit.id} dot`, getComputedStyle(part(unit, 'dot')).backgroundColor, part(unit, 'dot').parentElement!]);

/** The roster's words and dots, on a plain row and on the selected one (FUT-8239). */
export function fleetMapInkCases({ FleetMap, ...renderer }: Renderer & { FleetMap: React.ComponentType<BoardProps> }): void {
  const draw = (): React.JSX.Element => <FleetMap units={FLEET} copy={FLEET_COPY} selectedId="ana" dataTestId="fleet" />;
  const washed = (theme: FleetTheme): (readonly [string, string, string])[] => {
    const { name, quiet, hover, selected } = rosterInk(theme);
    return [hover, selected].flatMap((wash) => [['name', name, wash], ['quiet word', quiet, wash]] as const);
  };
  readsOnGrounds('FleetMap', renderer, {
    'the roster': { draw, words, marks },
  });
  readsOnWashes('FleetMap', washed);
  washesShowOnTints('FleetMap', renderer, { draw, drawn: () => [['the selected row', screen.getByTestId('fleet-ana')]], words, under: washed });
}
