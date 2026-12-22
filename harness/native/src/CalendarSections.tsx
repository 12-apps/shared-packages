import { Calendar, type DateRange } from '@12-apps/ui/form/Calendar';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';
import { View } from 'react-native';

import { Section } from './Section';

const MARCH_14 = new Date(2026, 2, 14);
const LABELS = {
  previousMonth: 'Mês anterior',
  nextMonth: 'Próximo mês',
  chooseMonth: (month: string) => `${month}, escolher mês`,
  chooseYear: (year: number) => `${year}, escolher ano`,
  months: 'Meses',
  years: 'Anos',
};

/** One month, a range over two, the month and year grids, and a month in a host that gives it no width. Each opens on a fixed month. */
export function CalendarSection(): React.JSX.Element {
  const [day, setDay] = React.useState<Date | null>(MARCH_14);
  const [range, setRange] = React.useState<DateRange>({ start: null, end: null });
  const [birth, setBirth] = React.useState<Date | null>(null);
  return (
    <Section title="Calendar" testID="section-calendar">
      <Calendar
        testID="calendar-single"
        ariaLabel="Data de entrega"
        locale="pt-BR"
        labels={LABELS}
        value={day}
        onChange={setDay}
        isDateDisabled={(date) => date.getDate() === 20}
      />
      <Text testID="calendar-single-value">{`Dia: ${day?.getDate() ?? '-'}`}</Text>
      <Calendar
        testID="calendar-range"
        ariaLabel="Período"
        locale="pt-BR"
        labels={LABELS}
        selectionMode="range"
        defaultMonth={MARCH_14}
        range={range}
        onIntermediateRangeChange={setRange}
      />
      <Calendar
        testID="calendar-birth"
        ariaLabel="Data de nascimento"
        locale="pt-BR"
        labels={LABELS}
        captionLayout="selectors"
        defaultMonth={new Date(2001, 0, 1)}
        minDate={new Date(1900, 0, 1)}
        maxDate={new Date(2013, 9, 27)}
        value={birth}
        onChange={setBirth}
      />
      <Text testID="calendar-birth-value">{`Ano: ${birth?.getFullYear() ?? '-'}`}</Text>
      <View style={{ alignItems: 'center' }}>
        <Calendar testID="calendar-centred" ariaLabel="Data de retirada" locale="pt-BR" labels={LABELS} value={MARCH_14} />
      </View>
    </Section>
  );
}
