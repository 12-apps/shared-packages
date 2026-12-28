import { Dialog, DialogActions, DialogContent, DialogHeader } from '@12-apps/ui/feedback/Dialog';
import { Button } from '@12-apps/ui/form/Button';
import { createQuickRanges, DateRangePicker, type DateRangeDraft } from '@12-apps/ui/form/DateRangePicker';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

/** 14 March 2026, a Saturday, at noon in São Paulo: every quick range below turns on it. */
const NOW = new Date('2026-03-14T15:00:00.000Z');
const WEEK: DateRangeDraft = { from: '2026-03-08', to: '2026-03-14' };

const COPY = {
  now: NOW,
  timeZone: 'America/Sao_Paulo',
  locale: 'pt-BR',
  quickRanges: createQuickRanges({
    today: 'Hoje',
    yesterday: 'Ontem',
    'this-week': 'Esta semana',
    'last-7-days': '7 dias',
    'this-month': 'Este mês',
    'last-30-days': '30 dias',
    'this-quarter': 'Este trimestre',
    'this-year': 'Este ano',
    'last-365-days': '365 dias',
  }),
  messages: {
    from: 'Data inicial',
    to: 'Data final',
    quickRanges: 'Períodos rápidos',
    calendarLabel: 'Período',
    dayMask: 'dd/mm/aaaa',
    incomplete: 'Escolha as duas datas.',
    reversed: 'A data final deve ser igual ou posterior à inicial.',
    overMax: ({ maxRangeDays }: { maxRangeDays: number }) => `O período não pode exceder ${maxRangeDays} dias.`,
  },
  calendarLabels: { previousMonth: 'Mês anterior', nextMonth: 'Próximo mês' },
};

const said = ({ from, to }: DateRangeDraft): string => `${from ?? '-'} a ${to ?? '-'}`;

/** The picker in a dialog that applies or cancels: the host keeps the draft, as a filter does. */
function PeriodDialog(): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  const [applied, setApplied] = React.useState<DateRangeDraft>(WEEK);
  const [draft, setDraft] = React.useState<DateRangeDraft>(WEEK);
  const close = (): void => setOpen(false);
  return (
    <>
      <Button
        size="sm"
        testID="range-dialog-open"
        onClick={() => {
          setDraft(applied);
          setOpen(true);
        }}
      >
        Escolher período
      </Button>
      <Text testID="range-dialog-value">{said(applied)}</Text>
      <Dialog open={open} onClose={close} testID="range-dialog">
        <DialogHeader title="Período" showCloseButton onClose={close} dataTestId="range-dialog" />
        <DialogContent dividers>
          <DateRangePicker {...COPY} testID="range-in-dialog" value={draft} onChange={setDraft} />
        </DialogContent>
        <DialogActions>
          <Button size="sm" variant="text" onClick={close} testID="range-dialog-cancel">
            Cancelar
          </Button>
          <Button
            size="sm"
            testID="range-dialog-apply"
            onClick={() => {
              setApplied(draft);
              close();
            }}
          >
            Aplicar
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

/** The panel's layout with a cap, the in-page layout across its host, and the picker in a dialog. */
export function DateRangePickerSection(): React.JSX.Element {
  const [panel, setPanel] = React.useState<DateRangeDraft>(WEEK);
  const [page, setPage] = React.useState<DateRangeDraft>(WEEK);
  return (
    <Section title="DateRangePicker" testID="section-date-range-picker">
      <DateRangePicker {...COPY} testID="range-panel" maxRangeDays={90} value={panel} onChange={setPanel} />
      <Text testID="range-panel-value">{said(panel)}</Text>
      <DateRangePicker
        {...COPY}
        testID="range-page"
        fieldsPlacement="beside"
        fullWidth
        quickRanges={[]}
        value={page}
        onChange={setPage}
      />
      <PeriodDialog />
    </Section>
  );
}
