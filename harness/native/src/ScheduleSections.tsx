import { ScheduleGrid, type ScheduleGridCell } from '@12-apps/ui/data-display/ScheduleGrid';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const DAYS = ['Seg 19/10', 'Ter 20/10', 'Qua 21/10', 'Qui 22/10', 'Sex 23/10', 'Sáb 24/10', 'Dom 25/10'].map((label, day) => ({
  label,
  sublabel: `${day} turnos`,
  today: day === 2,
}));
const GROUPS = [
  {
    title: 'Cozinha e preparo',
    rows: [
      { id: 'ana', label: 'Ana Carolina de Albuquerque Figueiredo', meta: 'Contrato de 44 horas', total: '44h' },
      { id: 'bia', label: 'Bia Souza', total: '8h' },
    ],
  },
];
/** The longest hours and notes a shift carries, and a day with two shifts, so each half of a line is once the taller. */
const CELLS: Record<string, ScheduleGridCell> = {
  'ana:1': { blocks: [{ id: 'a1', label: '20:39–00:00', note: '↻ a cada 2 semanas', tone: 'plan' }] },
  'bia:0': {
    blocks: [
      { id: 'b1', label: '08:00–12:00', note: 'pausa 10:00–10:15', tone: 'plan' },
      { id: 'b2', label: '18:00–23:00', note: 'Atrasado', tone: 'late' },
    ],
  },
  'bia:5': { blocks: [], blocked: true, blockedLabel: 'Folga' },
};

export function ScheduleGridSection(): React.JSX.Element {
  const [last, setLast] = React.useState('nada');
  return (
    <Section title="ScheduleGrid" testID="section-schedule-grid">
      <Text testID="schedule-last">{last}</Text>
      <ScheduleGrid
        columns={DAYS}
        groups={GROUPS}
        cell={(row, day) => CELLS[`${row}:${day}`] ?? { blocks: [] }}
        corner="19–25 de out"
        totalLabel="horas"
        onCreate={(row, days) => setLast(`criar ${row} ${days.join(',')}`)}
        onBlockClick={(id) => setLast(`abrir ${id}`)}
        aria-label="Escala da semana"
        dataTestId="schedule-week"
      />
      <ScheduleGrid
        columns={DAYS}
        groups={GROUPS}
        cell={() => ({ blocks: [] })}
        scrollToDay={3}
        aria-label="Escala a partir de quinta"
        dataTestId="schedule-thursday"
      />
    </Section>
  );
}
