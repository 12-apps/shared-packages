import { ScheduleGrid, type ScheduleGridCell, type ScheduleGridGroup } from '@12-apps/ui/data-display/ScheduleGrid';
import { Accordion, AccordionDetails, AccordionSummary } from '@12-apps/ui/layout/Accordion';
import { Tabs } from '@12-apps/ui/navigation/Tabs';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';
import { View } from 'react-native';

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

/** What a tap on a "+" leaves behind: two shifts, taller than the line they land on. */
const TAKEN: ScheduleGridCell = {
  blocks: [
    { id: 'n1', label: '09:00–12:00', note: 'pausa 10:00–10:15', tone: 'plan' },
    { id: 'n2', label: '13:00–18:00', note: 'pausa 15:00–15:15', tone: 'plan' },
  ],
};

const LATE_ROW: ScheduleGridGroup['rows'][number] = { id: 'caio', label: 'Caio Henrique Vasconcelos de Andrade', meta: 'Contrato de 44 horas' };

/** A grid whose week arrives later, by a tap, a timer or a request, whose lines grow, in a pane a phone wide whatever the window. */
function LiveGrid(): React.JSX.Element {
  const [ready, setReady] = React.useState(false);
  const [groups, setGroups] = React.useState<ScheduleGridGroup[]>(GROUPS);
  const [taken, setTaken] = React.useState<string[]>([]);
  const arrive = (): void => setReady(true);
  const hire = (): void => setGroups(([group]) => [{ ...group, rows: [LATE_ROW, ...group.rows] }]);
  return (
    <>
      <Text testID="schedule-load" onPress={arrive}>
        carregar
      </Text>
      <Text testID="schedule-load-timer" onPress={() => setTimeout(arrive, 50)}>
        carregar daqui a pouco
      </Text>
      <Text testID="schedule-load-request" onPress={() => void fetch('/').then(arrive)}>
        carregar da rede
      </Text>
      <Text testID="schedule-hire" onPress={() => setTimeout(hire, 50)}>
        contratar
      </Text>
      <View style={{ width: 288 }}>
        <ScheduleGrid
          columns={DAYS}
          groups={groups}
          loading={!ready}
          cell={(row, day) => (taken.includes(`${row}:${day}`) ? TAKEN : (CELLS[`${row}:${day}`] ?? { blocks: [] }))}
          scrollToDay={3}
          onCreate={(row, days) => setTaken((all) => [...all, ...days.map((day) => `${row}:${day}`)])}
          aria-label="Escala que chega depois"
          dataTestId="schedule-live"
        />
      </View>
    </>
  );
}

const weekIn = (host: string): React.JSX.Element => (
  <ScheduleGrid columns={DAYS} groups={GROUPS} cell={(row, day) => CELLS[`${row}:${day}`] ?? { blocks: [] }} scrollToDay={3} aria-label={`Escala em ${host}`} dataTestId={`schedule-${host}`} />
);

/** Two grids drawn while hidden, and shown and hidden by a host that never draws them again. */
function HiddenGrids(): React.JSX.Element {
  const [tab, setTab] = React.useState('resumo');
  const items = React.useMemo(
    () => [
      { id: 'resumo', label: 'Resumo', content: 'Resumo da semana' },
      { id: 'escala', label: 'Escala', content: weekIn('tabs') },
    ],
    [],
  );
  return (
    <>
      <Tabs items={items} value={tab} onChange={(_event, next) => setTab(next)} persistContent closeTabLabel="Fechar" dataTestId="schedule-host-tabs" />
      <Accordion>
        <AccordionSummary dataTestId="schedule-host-accordion">Escala</AccordionSummary>
        <AccordionDetails>{weekIn('accordion')}</AccordionDetails>
      </Accordion>
    </>
  );
}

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
        cell={(row, day) => CELLS[`${row}:${day}`] ?? { blocks: [] }}
        scrollToDay={3}
        aria-label="Escala a partir de quinta"
        dataTestId="schedule-thursday"
      />
      <LiveGrid />
      <HiddenGrids />
    </Section>
  );
}
