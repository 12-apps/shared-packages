import { Drawing } from '@12-apps/ui/data-display/Drawing';
import { HeatMap, type HeatMapCell } from '@12-apps/ui/data-display/HeatMap';
import { StatCard } from '@12-apps/ui/data-display/StatCard';
import { Icon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import * as React from 'react';

import { Section } from './Section';

const DAYS = [
  { key: 'mon', label: 'Seg' },
  { key: 'tue', label: 'Ter' },
  { key: 'wed', label: 'Qua' },
];
const HOURS = [
  { key: '8', label: '8h' },
  { key: '9', label: '9h' },
  { key: '10', label: '10h' },
  { key: '11', label: '11h' },
];
/** Every kind of cell once; Wednesday at 11 is not passed at all, so it is blank. */
const CELLS: HeatMapCell[] = [
  { row: 'mon', column: '8', value: 20 },
  { row: 'mon', column: '9', value: 48 },
  { row: 'mon', column: '10', value: 55 },
  { row: 'mon', column: '11', value: 72 },
  { row: 'tue', column: '8', value: null },
  { row: 'tue', column: '9', value: null, reason: 'unmeasured' },
  { row: 'tue', column: '10', value: 50 },
  { row: 'tue', column: '11', value: 61 },
];
const DAY_HOURS = Array.from({ length: 24 }, (_, hour) => ({ key: `${hour}`, label: `${hour}h` }));
const DAY_CELLS: HeatMapCell[] = DAY_HOURS.map(({ key }, hour) => ({ row: 'mon', column: key, value: 30 + hour }));
const SCALE = { target: 50, strongAbove: 70, strongBelow: 30 };
const LABELS = {
  above: 'acima da meta',
  below: 'abaixo da meta',
  empty: 'sem venda na hora',
  unmeasured: 'sem custo na hora',
};
const percent = (value: number): string => `${value}%`;
/** A hand-written document: no `xmlns`, and characters a URL would mangle. */
const PLAN = `<svg viewBox="0 0 20 10">
  <rect width="20" height="10" fill="#2f6f4e"/>
  <text x="1" y="7" font-size="4" fill="#ffffff">100% #7 "pão"</text>
</svg>`;

export function HeatMapSection(): React.JSX.Element {
  return (
    <Section title="HeatMap" testID="section-heat-map">
      <HeatMap
        rows={DAYS}
        columns={HOURS}
        cells={CELLS}
        scale={SCALE}
        labels={LABELS}
        formatValue={percent}
        caption="Custo por dia e hora"
        transpose={false}
        dataTestId="heat-map-basic"
      />
      {/* A phone's width: `auto` lays the twenty-four hours down the side. */}
      <HeatMap
        rows={DAYS.slice(0, 1)}
        columns={DAY_HOURS}
        cells={DAY_CELLS}
        scale={SCALE}
        labels={LABELS}
        formatValue={percent}
        caption="Custo por hora"
        legend={false}
        dataTestId="heat-map-day"
      />
    </Section>
  );
}

export function StatCardSection(): React.JSX.Element {
  return (
    <Section title="StatCard" testID="section-stat-card">
      <StatCard
        label="Receita"
        value="R$ 12.480,00"
        delta={{ value: '+12%', direction: 'up', label: 'vs. ontem', ariaLabel: 'Alta de 12% em relação a ontem' }}
        icon={<Icon name="ArrowUpward" size="sm" color="neutral" />}
        hint="Últimos 30 dias"
        dataTestId="stat-card-full"
      />
      <StatCard
        label="Cancelamentos"
        value={0}
        delta={{ value: '-3%', direction: 'down', ariaLabel: 'Queda de 3%' }}
        icon="★"
        dataTestId="stat-card-text-icon"
      />
      <StatCard
        label="Ticket médio"
        value="R$ 48,00"
        delta={{ value: '0%', direction: 'neutral', ariaLabel: 'Sem variação' }}
        loading
        dataTestId="stat-card-loading"
      />
      <Box width={160} testID="stat-card-narrow-box">
        <StatCard label="Faturamento acumulado" value="R$ 1.234.567.890,00" dataTestId="stat-card-narrow" />
      </Box>
    </Section>
  );
}

export function DrawingSection(): React.JSX.Element {
  return (
    <Section title="Drawing" testID="section-drawing">
      <Drawing svg={PLAN} width={200} height={100} label="Planta" dataTestId="drawing-named" />
      <Drawing svg={PLAN} width={80} height={40} dataTestId="drawing-decorative" />
      <Drawing svg="<svg><rect" width={80} height={40} dataTestId="drawing-broken" />
    </Section>
  );
}
