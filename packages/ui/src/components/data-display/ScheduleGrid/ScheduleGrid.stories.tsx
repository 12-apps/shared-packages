import Box from '@mui/material/Box/index.js';
import Typography from '@mui/material/Typography/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, waitFor, within } from 'storybook/test';
import { createTheme, ThemeProvider, useTheme } from '@mui/material/styles/index.js';
import type * as React from 'react';
import { useState } from 'react';

import { densityThemeOptions } from '../../../tokens/density';
import { rem, sxRem } from '../../../tokens/relative';
import { Chip } from '../Chip/Chip';
import { EmptyState } from '../EmptyState/EmptyState';
import { ErrorState } from '../ErrorState';
import { ScheduleGrid } from './ScheduleGrid';
import { SCHEDULE_GRID_LABELS } from './ScheduleGrid.labels';
import { signalInk } from './schedule-tones';
import type { ScheduleGridBlock, ScheduleGridCell, ScheduleGridColumn, ScheduleGridGroup } from './ScheduleGrid.types';

/**
 * A Turnos host, as the admin app plugs the grid in (FUT-3823, prototype D).
 * The people, hours and words are sample data — the real ones are the host's.
 */
interface Slot {
  id: string;
  who: string;
  day: number;
  from: string;
  to: string;
  note?: string;
  tone?: ScheduleGridBlock['tone'];
  /** A meal break inside the turno ("14:00", "15:00"). */
  pause?: [string, string];
}

interface Person {
  id: string;
  name: string;
  area: 'Cozinha' | 'Salão' | 'Entregas';
  /** On shift right now with no slot today: an "Em turno" block on Monday. */
  since?: string;
  /** Days closed by an afastamento. */
  leave?: number[];
  leaveMeta?: string;
  /** A tag beside the name ("Freela"). */
  tag?: string;
  /** A chip under the name ("2 regras ›"). */
  rules?: string;
}

const DAYS = ['Seg 19/10', 'Ter 20/10', 'Qua 21/10', 'Qui 22/10', 'Sex 23/10', 'Sáb 24/10', 'Dom 25/10'];
const LIMIT = 40;

const TELA: Person[] = [
  { id: 'luiz', name: 'Luiz entrega', area: 'Entregas' },
  { id: 'anderson', name: 'Anderson Paiva', area: 'Entregas', since: '08:26' },
  { id: 'kelly', name: 'Kelly Fontoura', area: 'Entregas', since: '08:26' },
  { id: 'marcio', name: 'Márcio Delgado', area: 'Entregas', since: '08:26' },
  { id: 'talita', name: 'Talita Siqueira', area: 'Entregas', since: '08:26' },
  { id: 'rondinelli', name: 'Rondinelli Souza', area: 'Entregas', since: '08:26' },
];
const TELA_SLOTS: Slot[] = [
  { id: 's1', who: 'luiz', day: 0, from: '20:39', to: '00:00', note: 'Atrasado', tone: 'late' },
  { id: 's2', who: 'anderson', day: 1, from: '08:00', to: '14:00' },
  { id: 's3', who: 'kelly', day: 2, from: '11:00', to: '15:00', note: '↻ toda semana' },
  { id: 's4', who: 'talita', day: 1, from: '18:00', to: '22:00', note: 'Ausente', tone: 'away' },
];

const CHEIA: Person[] = [
  { id: 'bruno', name: 'Bruno Lima', area: 'Cozinha' },
  { id: 'carla', name: 'Carla Mendes', area: 'Cozinha' },
  { id: 'bia', name: 'Bia Souza', area: 'Cozinha', leave: [1, 2, 3, 4, 5, 6], leaveMeta: 'Afastamento · licença maternidade' },
  { id: 'maria', name: 'Maria Aparecida dos Santos Figueiredo', area: 'Cozinha' },
  { id: 'diego', name: 'Diego Rocha', area: 'Salão' },
  { id: 'joana', name: 'Joana Prado', area: 'Salão', since: '19:00' },
  { id: 'caio', name: 'Caio Nunes', area: 'Salão' },
  ...TELA.slice(0, 2),
  { id: 'marcio', name: 'Márcio Delgado', area: 'Entregas' },
];
const CHEIA_SLOTS: Slot[] = [
  { id: 'c1', who: 'bruno', day: 0, from: '17:00', to: '23:00' },
  { id: 'c2', who: 'bruno', day: 1, from: '17:00', to: '23:00', note: '↻ toda semana' },
  { id: 'c3', who: 'bruno', day: 3, from: '17:00', to: '23:00', note: '↻ toda semana' },
  { id: 'c4', who: 'carla', day: 0, from: '18:00', to: '22:00' },
  { id: 'c5', who: 'bia', day: 0, from: '21:00', to: '23:30', note: 'Sem ninguém', tone: 'uncovered' },
  { id: 'c6', who: 'maria', day: 3, from: '06:00', to: '14:00' },
  { id: 'c7', who: 'maria', day: 6, from: '08:00', to: '14:00', note: '↻ 1x por mês' },
  { id: 'c8', who: 'diego', day: 0, from: '18:00', to: '23:00', note: '↻ toda semana' },
  { id: 'c9', who: 'diego', day: 4, from: '18:00', to: '23:00', note: '↻ toda semana' },
  { id: 'c10', who: 'joana', day: 5, from: '11:00', to: '15:00' },
  { id: 'c11', who: 'joana', day: 5, from: '18:00', to: '23:00' },
  { id: 'c12', who: 'caio', day: 5, from: '11:00', to: '17:00', note: '↻ a cada 2 semanas' },
  { id: 'c13', who: 'luiz', day: 0, from: '20:39', to: '00:00', note: 'Atrasado', tone: 'late' },
  ...['08:00–20:00', '08:00–14:00', '', '08:00–20:00', '08:00–17:30'].flatMap((hours, day) => {
    const [from = '', to = ''] = hours.split('–');
    return hours ? [{ id: `a${day}`, who: 'anderson', day, from, to }] : [];
  }),
  { id: 'm0', who: 'marcio', day: 0, from: '08:00', to: '22:00' },
];

const minutes = (hhmm: string): number => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const lengthOf = (slot: Slot): number => {
  const span = minutes(slot.to) - minutes(slot.from);
  return span <= 0 ? span + 24 * 60 : span;
};
/** Where a turno's break falls along it, as the grid's fractions. */
const breakOf = (slot: Slot): ScheduleGridBlock['breakSpan'] => {
  if (!slot.pause) return undefined;
  const length = lengthOf(slot);
  const at = (hhmm: string): number => {
    const offset = minutes(hhmm) - minutes(slot.from);
    return (offset < 0 ? offset + 24 * 60 : offset) / length;
  };
  return { start: at(slot.pause[0]), end: at(slot.pause[1]) };
};

const hoursText = (total: number): string => {
  if (total === 0) return '—';
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
};

interface DemoProps {
  people?: Person[];
  slots?: Slot[];
  readOnly?: boolean;
  loading?: boolean;
  error?: boolean;
  /** Draw it in a pane this wide (px), to see the grid fit a narrow container. */
  paneWidth?: number;
  /** A host's figure under each day and words above the names (FUT-3882's movement band). */
  adornments?: boolean;
}

/** How busy each hour 11h–23h gets, 0…1, and the hours short of people — a host's own band, drawn by the host. */
const BUSY = [0.3, 0.6, 0.7, 0.5, 0.3, 0.2, 0.2, 0.3, 0.5, 0.9, 1, 0.7, 0.4];
const SHORT_ON: Record<number, number[]> = { 4: [9, 10], 5: [9, 10] };

function DayBand({ day }: { day: number }) {
  const short = SHORT_ON[day] ?? [];
  return (
    <Box component="span" sx={{ display: 'block' }}>
      <Box component="span" sx={{ display: 'flex', gap: '1px', height: sxRem(12) }} aria-hidden>
        {BUSY.map((busy, hour) => (
          <Box
            component="span"
            key={hour}
            sx={(theme) => ({
              flex: 1,
              borderRadius: rem(theme, 2),
              backgroundColor: theme.palette.primary.main,
              opacity: 0.15 + busy * 0.75,
              outline: short.includes(hour) ? `${rem(theme, 1.5)} solid ${theme.palette.warning.main}` : undefined,
              outlineOffset: '-1px',
            })}
          />
        ))}
      </Box>
      {/* The words in the warning ink deepened to read at 4.5:1 on the page (the outline keeps warning.main). */}
      <Box
        component="span"
        sx={(theme) => ({
          display: 'block',
          color: short.length ? signalInk(theme, 'warning', theme.palette.background.default) : 'transparent',
          whiteSpace: 'nowrap',
        })}
      >
        {short.length ? `falta 2 · ${11 + (short[0] ?? 0)}–${12 + (short[short.length - 1] ?? 0)}h` : '\u00a0'}
      </Box>
    </Box>
  );
}

/** A host: holds the turnos, applies every gesture at once (the real one writes to the server and offers Desfazer). */
function Demo({ people = TELA, slots: initial = TELA_SLOTS, readOnly, loading, error, paneWidth, adornments }: DemoProps) {
  const [slots, setSlots] = useState<Slot[]>(initial);
  const [selected, setSelected] = useState<string | null>(null);
  const [log, setLog] = useState('');
  let seq = slots.length;
  const nextId = (): string => `n${(seq += 1)}-${Date.now() % 100000}`;
  const lastHours = (who: string): [string, string] => {
    const mine = slots.filter((slot) => slot.who === who && !slot.tone);
    const last = mine[mine.length - 1];
    return last ? [last.from, last.to] : ['08:00', '14:00'];
  };
  const byId = new Map(slots.map((slot) => [slot.id, slot] as const));
  const onLeave = (who: string, day: number): boolean => Boolean(people.find((p) => p.id === who)?.leave?.includes(day));

  const cell = (who: string, day: number): ScheduleGridCell => {
    const person = people.find((p) => p.id === who);
    const mine = slots.filter((slot) => slot.who === who && slot.day === day);
    const blocks: ScheduleGridBlock[] = mine.map((slot) => ({
      id: slot.id,
      label: `${slot.from}–${slot.to}`,
      note: slot.note ?? (slot.pause ? `pausa ${slot.pause[0]}–${slot.pause[1]}` : undefined),
      breakSpan: breakOf(slot),
      tone: slot.tone ?? 'plan',
      movable: true,
      copyable: slot.tone !== 'away',
      selected: slot.id === selected,
    }));
    if (day === 0 && person?.since && mine.length === 0) {
      blocks.push({ id: `duty-${who}`, label: 'Em turno', note: `desde ${person.since}`, tone: 'onduty' });
    }
    const blocked = onLeave(who, day);
    const firstLeaveDay = person?.leave?.[0] === day;
    return { blocks, blocked, blockedLabel: blocked && firstLeaveDay ? 'Afastamento' : undefined };
  };

  const columns: ScheduleGridColumn[] = DAYS.map((label, day) => {
    const n = slots.filter((slot) => slot.day === day && slot.tone !== 'away').length;
    return { label: day === 0 ? `Hoje · ${label}` : label, sublabel: n === 0 ? 'ninguém' : `${n} ${n === 1 ? 'turno' : 'turnos'}`, today: day === 0, ...(adornments ? { adornment: <DayBand day={day} /> } : {}) };
  });

  const areas = ['Cozinha', 'Salão', 'Entregas'] as const;
  const groups: ScheduleGridGroup[] = areas
    .map((area) => ({
      title: area,
      rows: people
        .filter((p) => p.area === area)
        .map((p) => {
          const total = slots.filter((slot) => slot.who === p.id && slot.tone !== 'away').reduce((sum, slot) => sum + lengthOf(slot), 0);
          const over = total > LIMIT * 60;
          return {
            id: p.id,
            label: p.name,
            meta: over ? `${hoursText(total)} na semana · acima de ${LIMIT}h` : p.leaveMeta,
            metaTone: over ? ('warning' as const) : ('default' as const),
            total: hoursText(total),
            labelAccessible: `${p.name}: horas e afastamento`,
            onLabelClick: () => setLog(`Abrir ${p.name}`),
            nameAdornment: p.tag ? <Chip label={p.tag} size="sm" variant="outlined" /> : undefined,
            chips: p.rules ? <Chip label={p.rules} size="sm" variant="outlined" color="warning" onClick={() => setLog(`Regras · ${p.name}`)} /> : undefined,
          };
        }),
    }))
    .filter((group) => group.rows.length > 0);

  return (
    <Box sx={{ p: 4, width: paneWidth ? `${paneWidth}px` : undefined, maxWidth: '100%', boxSizing: 'border-box' }}>
      <ScheduleGrid
        columns={columns}
        groups={groups}
        cell={cell}
        totalLabel="horas"
        {...(adornments ? { corner: 'Movimento, 11h–23h' } : {})}
        readOnly={readOnly}
        loading={loading}
        error={
          error ? (
            <ErrorState
              title="Não foi possível carregar a escala"
              message="Verifique a conexão e tente de novo."
              retryLabel="Tentar de novo"
              onRetry={() => setLog('Tentar de novo')}
            />
          ) : undefined
        }
        empty={<EmptyState title="Ninguém na equipe ainda" description="Convide alguém em Equipe para montar a escala." />}
        createPreview={(who) => lastHours(who).join('–')}
        onCreate={(who, days) => {
          const [from, to] = lastHours(who);
          setSlots((prev) => [...prev, ...days.map((day) => ({ id: nextId(), who, day, from, to }))]);
          setLog(`Agendado · ${people.find((p) => p.id === who)?.name}, ${days.map((d) => DAYS[d]).join(', ')}, ${from}–${to}`);
        }}
        onCopy={(id, days) => {
          const source = byId.get(id);
          if (!source) return;
          setSlots((prev) => [...prev, ...days.map((day) => ({ ...source, id: nextId(), day, tone: undefined }))]);
          setLog(`Copiado · ${days.map((d) => DAYS[d]).join(', ')}`);
        }}
        onMove={(id, who, day) => {
          setSlots((prev) => prev.map((slot) => (slot.id === id ? { ...slot, who, day } : slot)));
          setLog(`Movido · ${people.find((p) => p.id === who)?.name}, ${DAYS[day]}`);
        }}
        onBlockClick={(id) => {
          setSelected(id);
          setLog(`Abrir ${id}`);
        }}
        labels={SCHEDULE_GRID_LABELS['pt-BR']}
        aria-label="Escala da semana"
        dataTestId="grid"
      />
      <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }} data-testid="grid-log">
        {log}
      </Typography>
    </Box>
  );
}


/**
 * The same story at the compact density (`densityThemeOptions('compact')`,
 * what `createUiTheme({ density: 'compact' })` feeds MUI): every length the
 * component reads through `rem` follows the density's root size.
 */
function CompactDensity({ children }: { children: React.ReactNode }) {
  const outer = useTheme();
  const theme = createTheme({
    palette: { mode: outer.palette.mode, primary: { main: outer.palette.primary.main } },
    ...densityThemeOptions('compact'),
  });
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}

const meta: Meta<typeof Demo> = {
  title: 'Data Display/ScheduleGrid',
  component: Demo,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'People as rows, days as columns, blocks with a start and an end. Click an empty cell to create; drag across a row to create on each day; drag a block’s edge grip to copy it along its row; drag its middle to move it; click it to open it. Touch scrolls and never drags. Every gesture has a keyboard twin, read by a live region.',
      },
    },
  },
  tags: ['autodocs', 'component:ScheduleGrid'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const DESKTOP = { viewport: { value: 'lg', isRotated: false } };

/** d01 — the store's week: a late turno, "Em turno" today, an absence, a weekly turno. */
export const Week: Story = { args: {}, globals: DESKTOP };

/** Week at the compact density. */
export const WeekCompact: Story = {
  args: {},
  globals: DESKTOP,
  decorators: [(Story) => (
    <CompactDensity>
      <Story />
    </CompactDensity>
  )],
};

/** d11 — a full store: three areas, a long name, a split shift, an afastamento (a 4-day drag on Márcio's row is d13). */
export const FullStore: Story = { args: { people: CHEIA, slots: CHEIA_SLOTS }, globals: DESKTOP };

/** d16 — nobody scheduled: "+" everywhere, the "Em turno" blocks still shown. */
export const NobodyScheduled: Story = { args: { slots: [] }, globals: DESKTOP };

/** Without the schedule permission: no "+", no grips, no drag; a block still opens. */
export const ReadOnly: Story = { args: { readOnly: true }, globals: DESKTOP };

/** d17 — loading. */
export const Loading: Story = { args: { loading: true }, globals: DESKTOP };

/** d18 — the host's error with "Tentar de novo". */
export const LoadError: Story = { args: { error: true }, globals: DESKTOP };

/** A store with nobody in the team yet: the host's empty state. */
export const NoPeople: Story = { args: { people: [] }, globals: DESKTOP };

/** The grid in a narrow pane (the mock never draws it there): it fits, names narrow, labels cut with an ellipsis. */
export const NarrowPane: Story = { args: { paneWidth: 390 }, globals: DESKTOP };

/** Dark mode. */
export const Dark: Story = { args: { people: CHEIA, slots: CHEIA_SLOTS }, globals: { ...DESKTOP, theme: 'dark' } };

/** d13 — Avisar: a five-day week puts Márcio at 70h — "70h na semana · acima de 40h" on his row. */
export const OverTheLimit: Story = {
  args: { people: CHEIA, slots: [...CHEIA_SLOTS, ...[1, 2, 3, 4].map((day) => ({ id: `m${day}`, who: 'marcio', day, from: '08:00', to: '22:00' }))] },
  globals: DESKTOP,
};

const gridIn = (canvasElement: HTMLElement) => within(canvasElement);

/** G-C1: a click on an empty cell schedules that day with the person's last hours. */
export const ClickSchedules: Story = {
  args: {},
  globals: DESKTOP,
  play: async ({ canvasElement }) => {
    const canvas = gridIn(canvasElement);
    await fireEvent.click(canvas.getByRole('button', { name: 'Agendar Anderson Paiva, Qua 21/10' }));
    await waitFor(() => expect(canvas.getByTestId('grid-cell-anderson-2')).toHaveTextContent('08:00–14:00'));
  },
};

/** G-C8: Shift+→ on Kelly's weekly turno copies it to Thursday, read aloud. */
export const KeyboardCopies: Story = {
  // The keyboard's moves, its focus after a create and the announcer are FUT-7828's on native.
  tags: ['native-skip'],
  args: {},
  globals: DESKTOP,
  play: async ({ canvasElement }) => {
    const canvas = gridIn(canvasElement);
    await fireEvent.keyDown(canvas.getByTestId('grid-block-s3'), { key: 'ArrowRight', shiftKey: true });
    await waitFor(() => expect(canvas.getByTestId('grid-live')).toHaveTextContent('11:00–15:00 copiado para Qui 22/10'));
    await waitFor(() => expect(canvas.getByTestId('grid-cell-kelly-3')).toHaveTextContent('11:00–15:00'));
  },
};

const PAUSA: Person[] = [
  { id: 'bruno', name: 'Bruno Lima', area: 'Cozinha', rules: '1 regra ›' },
  { id: 'maria', name: 'Maria Aparecida dos Santos Figueiredo', area: 'Cozinha', rules: '1 regra ›' },
  { id: 'joana', name: 'Joana Prado', area: 'Salão', rules: '2 regras ›' },
  { id: 'kelly', name: 'Kelly Fontoura', area: 'Entregas', tag: 'Freela', rules: '1 regra ›' },
  { id: 'anderson', name: 'Anderson Paiva', area: 'Entregas', tag: 'Freela' },
];
const PAUSA_SLOTS: Slot[] = [
  ...[0, 1, 2].map((day) => ({ id: `b${day}`, who: 'bruno', day, from: '11:00', to: '19:00', pause: ['14:00', '15:00'] as [string, string] })),
  { id: 'b5', who: 'bruno', day: 5, from: '16:00', to: '00:00', pause: ['19:00', '20:00'] },
  { id: 'b6', who: 'bruno', day: 6, from: '08:00', to: '14:00', note: 'sem pausa' },
  { id: 'm1', who: 'maria', day: 1, from: '09:00', to: '17:00', pause: ['12:00', '13:00'] },
  { id: 'j3', who: 'joana', day: 3, from: '11:00', to: '15:00', pause: ['13:00', '13:15'] },
  { id: 'j3b', who: 'joana', day: 3, from: '18:00', to: '23:00', pause: ['20:00', '20:15'] },
  { id: 'k0', who: 'kelly', day: 0, from: '18:00', to: '23:00', note: 'sem pausa' },
  { id: 'k4', who: 'kelly', day: 4, from: '16:00', to: '00:00', pause: ['19:00', '20:00'] },
  { id: 'a2', who: 'anderson', day: 2, from: '08:00', to: '14:00', pause: ['11:00', '11:15'] },
];

/**
 * The slots a later story fills (FUT-3881): a "Freela" tag beside a name, a
 * rules chip under it, and each turno's meal break drawn inside its block as a
 * hatched gap (its words are the block's note).
 */
export const BreakAndMarkers: Story = { args: { people: PAUSA, slots: PAUSA_SLOTS }, globals: DESKTOP };

/** The same, in a narrow pane: the tag moves under a long name, the chip stays on one line. */
export const BreakAndMarkersNarrow: Story = { args: { people: PAUSA, slots: PAUSA_SLOTS, paneWidth: 390 }, globals: DESKTOP };

/** FUT-3882: under each day the host's own band (how busy each hour gets, the hours short of people outlined) and "falta 2 · 20–22h"; above the names, what the band shows. */
export const DayAdornments: Story = { args: { people: CHEIA, slots: CHEIA_SLOTS, adornments: true }, globals: DESKTOP };

/** The same in a phone-wide pane: the adornments travel with the header while the days scroll sideways. */
export const DayAdornmentsNarrow: Story = { args: { people: CHEIA, slots: CHEIA_SLOTS, adornments: true, paneWidth: 390 }, globals: DESKTOP };
