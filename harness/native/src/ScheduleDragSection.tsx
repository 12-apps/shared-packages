import { ScheduleGrid, type ScheduleGridBlock, type ScheduleGridProps } from '@12-apps/ui/data-display/ScheduleGrid';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

const COLUMNS = ['Seg 19/10', 'Ter 20/10', 'Qua 21/10', 'Qui 22/10', 'Sex 23/10', 'Sáb 24/10', 'Dom 25/10'].map((label) => ({ label }));
const GROUPS = [
  {
    title: 'Cozinha',
    rows: [
      { id: 'ana', label: 'Ana Carolina de Albuquerque Figueiredo' },
      { id: 'bia', label: 'Bia Souza' },
    ],
  },
];

interface Shift extends ScheduleGridBlock {
  who: string;
  day: number;
}
const shift = (id: string, who: string, day: number, label: string): Shift => ({ id, who, day, label, tone: 'plan', movable: true, copyable: true });

/** A host that does what the grid asks for, and says the last thing it was asked. */
function EditedWeek({ touchDrag, name }: { touchDrag: ScheduleGridProps['touchDrag']; name: string }): React.JSX.Element {
  const [shifts, setShifts] = React.useState([shift('a1', 'ana', 1, '11:00–19:00')]);
  const [last, setLast] = React.useState('nada');
  const add = (who: string, days: number[], label: string): void => setShifts((all) => [...all, ...days.map((day) => shift(`${who}${day}n`, who, day, label))]);
  return (
    <>
      <Text testID={`${name}-last`}>{last}</Text>
      <ScheduleGrid
        columns={COLUMNS}
        groups={GROUPS}
        cell={(who, day) => ({ blocks: shifts.filter((one) => one.who === who && one.day === day) })}
        createPreview={() => '08:00–14:00'}
        touchDrag={touchDrag}
        onCreate={(who, days) => {
          setLast(`criar ${who} ${days.join(',')}`);
          add(who, days, '08:00–14:00');
        }}
        onCopy={(id, days) => {
          setLast(`copiar ${id} ${days.join(',')}`);
          const from = shifts.find((one) => one.id === id);
          if (from) add(from.who, days, from.label);
        }}
        onMove={(id, who, day) => {
          setLast(`mover ${id} ${who} ${day}`);
          setShifts((all) => all.map((one) => (one.id === id ? { ...one, who, day } : one)));
        }}
        onBlockClick={(id) => setLast(`abrir ${id}`)}
        aria-label={`Escala editada, ${name}`}
        dataTestId={name}
      />
    </>
  );
}

/** The week grid edited by a drag and by the keys: a finger drags in a wide window in the first, in every one in the second. */
export function ScheduleDragSection(): React.JSX.Element {
  return (
    <Section title="ScheduleGrid: arrastar" testID="section-schedule-drag">
      <EditedWeek name="schedule-drag" touchDrag="wide" />
      <EditedWeek name="schedule-drag-always" touchDrag="always" />
    </Section>
  );
}
