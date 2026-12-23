import { DAY_RULER_LABELS, DayRuler, type DayRulerBlock } from '@12-apps/ui/data-display/DayRuler';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

interface Shift extends Pick<DayRulerBlock, 'id' | 'start' | 'end' | 'tone'> {
  who: string;
}
const PEOPLE = [
  { id: 'marina', label: 'Marina Albuquerque', meta: 'em turno desde 12:00' },
  { id: 'priscila', label: 'Priscila' },
  { id: 'alice', label: 'Alice' },
  { id: 'bruno', label: 'Bruno' },
];
const SHIFTS: Shift[] = [
  { id: 'one', who: 'marina', start: 12, end: 13, tone: 'plan' },
  { id: 'l', who: 'priscila', start: 12, end: 13, tone: 'plan' },
  { id: 'r', who: 'priscila', start: 13.5, end: 14.5, tone: 'plan' },
  { id: 'late', who: 'alice', start: 7.5, end: 13, tone: 'late' },
  { id: 'plan', who: 'bruno', start: 8, end: 13, tone: 'plan' },
];
const clock = (hour: number): string => `${String(Math.floor(hour)).padStart(2, '0')}:${String((hour % 1) * 60).padStart(2, '0')}`;

/** A day edited by a drag at any width, by a host that does what it is asked and says the last thing it was. */
export function DayRulerSection(): React.JSX.Element {
  const [shifts, setShifts] = React.useState(SHIFTS);
  const [last, setLast] = React.useState('nada');
  const put = (id: string, start: number, end: number): void => {
    setLast(`${id} ${start}-${end}`);
    setShifts((all) => all.map((one) => (one.id === id ? { ...one, start, end } : one)));
  };
  const blocksOf = (person: string): DayRulerBlock[] =>
    shifts
      .filter(({ who }) => who === person)
      .map((one) => ({ ...one, label: `${clock(one.start)}–${clock(one.end)}`, shortLabel: clock(one.start), movable: true, resizable: true }));
  return (
    <Section title="DayRuler" testID="section-day-ruler">
      <Text testID="day-last">{last}</Text>
      <DayRuler
        rows={PEOPLE.map((person) => ({ ...person, blocks: blocksOf(person.id), onLabelClick: () => setLast(`pessoa ${person.id}`) }))}
        now={10.25}
        touchDrag="always"
        onCreate={(who, start, end) => setLast(`criar ${who} ${start}-${end}`)}
        onMove={put}
        onResize={put}
        onBlockClick={(id) => setLast(`abrir ${id}`)}
        labels={DAY_RULER_LABELS['pt-BR']}
        aria-label="Escala do dia"
        dataTestId="day"
      />
    </Section>
  );
}
