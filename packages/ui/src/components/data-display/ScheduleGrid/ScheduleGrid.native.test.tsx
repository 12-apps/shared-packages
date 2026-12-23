/* eslint-disable test-flakiness/no-element-removal-check -- never drawn: absence is the assertion, and render is synchronous. */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { at, BASE, draw, LayoutObserver, WEEK, windowOf } from './__tests__/native-grid.native';
import { nativeBlockPaint } from './block-paint.native';
import { EN_US_SCHEDULE_GRID_LABELS } from './ScheduleGrid.en-US';
import { blockReach, nameButtonReach } from './ScheduleGrid.styles.native';
import type { ScheduleGridBlock, ScheduleGridProps, ScheduleGridRow } from './ScheduleGrid.types.native';
import { createUiTheme } from '../../../tokens/theme';

const pressables: ReactNative.PressableProps[] = [];

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactNative>();
  const Pressable = (props: ReactNative.PressableProps): React.JSX.Element => {
    pressables.push(props);
    return <actual.Pressable {...props} />;
  };
  return { ...actual, Pressable };
});

const LIGHT = createUiTheme({ mode: 'light' });

/** A colour as the browser writes it back. */
function ink(color: string): string {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
}

const button = (name: string): HTMLElement => screen.getByRole('button', { name });
const plusNames = (): (string | null)[] =>
  screen.queryAllByRole('button', { name: /^Agendar/ }).map((plus) => plus.getAttribute('aria-label'));
const oneRow = (row: Partial<ScheduleGridRow>): Partial<ScheduleGridProps> => ({ groups: [{ rows: [{ id: 'ana', label: 'Ana Lima', ...row }] }] });
const oneBlock = (block: Partial<ScheduleGridBlock>): Partial<ScheduleGridProps> => ({
  ...oneRow({}),
  cell: (_row, day) => ({ blocks: day === 0 ? [{ id: 'b', label: '08:00–14:00', tone: 'plan', ...block }] : [] }),
});

describe('ScheduleGrid (native)', () => {
  beforeEach(() => {
    pressables.length = 0;
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    windowOf(1280);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('what it says', () => {
    it('is a named table: a header per day, a row and a row header per person, their total', () => {
      draw();
      expect(screen.getByRole('table', { name: 'Escala da semana' })).not.toHaveAttribute('aria-busy');
      expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
        ...WEEK.map((column, day) => `${column.label.replace(' ', '\u00a0')}${day} turnos`),
        'horas',
      ]);
      expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual(['Ana Lima', 'Bia SouzaAfastamento · licença']);
      expect(at('row-ana')).toHaveAttribute('aria-label', 'Ana Lima');
      expect(within(at('row-ana')).getByText('8h')).toBeInTheDocument();
    });

    it('names a block by its person, its day and its own words: the title first, else the label and the note', () => {
      draw();
      expect(at('block-k1')).toHaveAccessibleName('Ana Lima, Qua 21/10, 11:00–15:00 · pausa 13:00–14:00');
      expect(at('block-k2')).toHaveAccessibleName('Ana Lima, Qua 21/10, 18:00 às 23:00, atrasada');
    });

    it('keeps a group title out of a screen reader, which hears the group’s own name', () => {
      draw();
      expect(screen.getByRole('rowgroup', { name: 'Cozinha' })).toBeInTheDocument();
      expect(screen.getByText('Cozinha')).toHaveAttribute('aria-hidden', 'true');
    });

    it('draws a group with no title, and the same person in two groups', () => {
      draw({ groups: [{ rows: [{ id: 'ana', label: 'Ana Lima' }] }, { title: 'Salão', rows: [{ id: 'ana', label: 'Ana Lima' }] }] });
      expect(screen.getAllByRole('rowheader')).toHaveLength(2);
      expect(screen.getByText('Salão')).toBeInTheDocument();
    });

    it('has a last column only when the host gives a total or a label for one', () => {
      draw({ ...oneRow({}), totalLabel: undefined });
      expect(screen.getAllByRole('columnheader')).toHaveLength(7);
      cleanup();
      draw({ ...oneRow({ total: '8h' }), totalLabel: undefined });
      expect(screen.getAllByRole('columnheader')).toHaveLength(8);
      expect(screen.getByText('8h')).toBeInTheDocument();
    });

    it('draws the corner’s words, a range kept whole, and each day’s own figure', () => {
      draw({ corner: 'Movimento, 11h–23h', columns: WEEK.map((column, day) => (day === 1 ? { ...column, adornment: 'cheio' } : column)) });
      expect(at('corner').textContent).toBe('Movimento, 11h\u2060–\u206023h');
      expect(at('adornment-1')).toHaveTextContent('cheio');
      expect(screen.queryByTestId('sg-adornment-0')).toBeNull();
    });

    it('answers to its default test id, and to either way of passing one', () => {
      draw({ dataTestId: undefined });
      expect(screen.getByTestId('schedule-grid')).toBeInTheDocument();
      cleanup();
      draw({ dataTestId: undefined, testID: 'outro' });
      expect(screen.getByTestId('outro-row-ana')).toBeInTheDocument();
    });

    it('speaks English when the host passes no words', () => {
      draw({ labels: undefined, onCreate: vi.fn() });
      expect(button(EN_US_SCHEDULE_GRID_LABELS.createCell('Bia Souza', 'Seg 19/10'))).toBeInTheDocument();
    });
  });

  describe('what a tap does', () => {
    it('creates on the tapped day alone', () => {
      const onCreate = vi.fn();
      draw({ onCreate });
      fireEvent.click(button('Agendar Bia Souza, Ter 20/10'));
      expect(onCreate.mock.calls).toEqual([['bia', [1]]]);
    });

    it('opens the tapped block, a closed day’s and a read-only week’s too', () => {
      const onBlockClick = vi.fn();
      draw({ onBlockClick, readOnly: true });
      fireEvent.click(at('block-k2'));
      fireEvent.click(at('block-p1'));
      expect(onBlockClick.mock.calls).toEqual([['k2'], ['p1']]);
    });

    it('offers a "+" on every open empty day, and on no taken, closed or blocked one', () => {
      draw({ onCreate: vi.fn() });
      expect(plusNames()).toEqual([
        ...['Qui 22/10', 'Sex 23/10', 'Sáb 24/10', 'Dom 25/10'].map((day) => `Agendar Ana Lima, ${day}`),
        ...['Seg 19/10', 'Ter 20/10', 'Qua 21/10', 'Sáb 24/10', 'Dom 25/10'].map((day) => `Agendar Bia Souza, ${day}`),
      ]);
    });

    it.each<[string, Partial<ScheduleGridProps>]>([
      ['read only', { onCreate: () => undefined, readOnly: true }],
      ['loading', { onCreate: () => undefined, loading: true }],
      ['with no `onCreate`', {}],
    ])('offers no "+" %s', (_name, props) => {
      draw(props);
      expect(plusNames()).toEqual([]);
    });

    it('acts on the person whose name is a button, by its own words', () => {
      const onLabelClick = vi.fn();
      draw(oneRow({ onLabelClick, labelAccessible: 'Abrir Ana Lima' }));
      fireEvent.click(button('Abrir Ana Lima'));
      expect(onLabelClick).toHaveBeenCalledTimes(1);
      cleanup();
      draw(oneRow({}));
      expect(within(screen.getByRole('rowheader')).queryByRole('button')).toBeNull();
    });

    it('answers a finger: a block fades and a name is underlined while they are pressed', async () => {
      draw(oneRow({ onLabelClick: vi.fn() }));
      const block = at('block-k1');
      fireEvent.mouseDown(block);
      await waitFor(() => expect(block.style.opacity).toBe('0.7'));
      fireEvent.mouseUp(block);
      await waitFor(() => expect(block.style.opacity).toBe(''));
      fireEvent.mouseDown(button('Ana Lima'));
      await waitFor(() => expect(screen.getByText('Ana Lima').style.textDecoration).toBe('underline'));
      fireEvent.mouseUp(button('Ana Lima'));
    });

    it('darkens the pressed "+"', async () => {
      draw({ onCreate: vi.fn() });
      const plus = button('Agendar Bia Souza, Ter 20/10');
      const resting = plus.innerHTML;
      fireEvent.mouseDown(plus);
      await waitFor(() => expect(plus.innerHTML).not.toBe(resting));
      fireEvent.mouseUp(plus);
    });

    it('reaches a finger’s height: a lone block over its whole cell, two apart from each other, a name to 44', () => {
      const look = { theme: LIGHT, scale: (px: number) => px } as Parameters<typeof blockReach>[0];
      expect(blockReach(look, true, true)).toEqual({ top: 4, bottom: 28, left: 4, right: 4 });
      expect(blockReach(look, true, false).bottom).toBe(2);
      expect(blockReach(look, false, true).top).toBe(2);
      expect(24 + 2 * nameButtonReach((px) => px)).toBe(44);
      expect(nameButtonReach((px) => px * 2)).toBe(0);
    });

    it('hands each pressable its reach', () => {
      draw({ ...oneRow({ onLabelClick: vi.fn() }), onCreate: vi.fn() });
      // eslint-disable-next-line test-flakiness/no-test-isolation -- emptied in `beforeEach`; only this case reads it
      const reaches = Object.fromEntries(pressables.map((props) => [String(props['aria-label'] ?? 'name'), props.hitSlop]));
      expect(reaches['name']).toEqual({ top: 10, bottom: 10 });
      expect(reaches['Agendar Ana Lima, Qui 22/10']).toBe(4);
      expect(reaches['Ana Lima, Seg 19/10, 08:00–14:00']).toEqual({ top: 4, bottom: 28, left: 4, right: 4 });
    });
  });

  describe('the days that take nothing', () => {
    it('names a blocked day once: its own word, else whose day is closed', () => {
      draw();
      expect(at('cell-bia-3')).toHaveAccessibleName('Afastamento');
      expect(screen.getByText('Afastamento')).toHaveAttribute('aria-hidden', 'true');
      expect(at('cell-bia-4')).toHaveAccessibleName('Bia Souza, Sex 23/10: fechado');
      expect(at('cell-bia-4').textContent).toBe('');
    });

    it('leaves a blocked day that holds a block to the block', () => {
      draw({ ...oneRow({}), cell: () => ({ blocked: true, blockedLabel: 'Afastamento', blocks: [{ id: 'b', label: '08:00–14:00', tone: 'plan' }] }) });
      expect(at('cell-ana-0')).not.toHaveAttribute('aria-label');
      expect(screen.queryByText('Afastamento')).toBeNull();
      expect(at('cell-ana-0').querySelector('svg pattern')).not.toBeNull();
    });

    it('draws a closed day empty, with words for a screen reader only', () => {
      draw({ onCreate: vi.fn() });
      const closed = at('cell-ana-1');
      expect(closed.style.backgroundColor).toBe('rgba(0, 0, 0, 0)');
      expect(at('cell-ana-3').style.backgroundColor).toBe(ink(LIGHT.palette.action.hover));
      expect(closed.style.borderTopColor).toBe(at('cell-ana-3').style.borderTopColor);
      expect(closed.querySelector('svg')).toBeNull();
      const words = within(closed).getByText('Já passou');
      expect(getComputedStyle(words.closest('[style]') ?? words).position).toBe('absolute');
      expect(closed).not.toHaveAttribute('aria-label');
    });

    it('writes a gone day’s header in the quiet ink and today’s in the brand’s', () => {
      draw();
      const header = (day: number) => screen.getByText(WEEK[day]?.label ?? '').style.color;
      expect(header(0)).toBe(ink(LIGHT.palette.text.secondary));
      expect(header(2)).toBe(ink(LIGHT.palette.primary.main));
      expect(header(3)).toBe(ink(LIGHT.palette.text.primary));
    });

    it('rings today’s cells, never a blocked or closed one', () => {
      draw({
        ...oneRow({}),
        columns: WEEK.map((column) => ({ ...column, today: true })),
        cell: (_row, day) => ({ blocks: [], blocked: day === 1, closed: day === 2 }),
      });
      const edge = (day: number) => at(`cell-ana-${day}`).style.borderTopColor;
      expect(edge(0)).toBe(ink(LIGHT.palette.primary.main));
      expect([edge(1), edge(2)]).toEqual([ink(LIGHT.palette.divider), ink(LIGHT.palette.divider)]);
    });
  });

  describe('its states', () => {
    it('loads: busy and said once, four quiet lines, no person', () => {
      draw({ loading: true });
      expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
      expect(screen.getAllByText('Carregando a escala')).toHaveLength(1);
      expect(screen.getAllByTestId('sg-loading')).toHaveLength(4);
      expect(screen.queryByRole('rowheader')).toBeNull();
      expect(screen.getAllByRole('columnheader')).toHaveLength(8);
    });

    it('fails: the host’s message over the skeleton and the people', () => {
      draw({ error: 'Não deu', loading: true, empty: 'Ninguém' });
      expect(at('message')).toHaveTextContent('Não deu');
      expect(screen.queryByTestId('sg-loading')).toBeNull();
      expect(screen.queryByRole('rowheader')).toBeNull();
    });

    it('is empty: the host’s words, or none', () => {
      draw({ groups: [{ title: 'Cozinha', rows: [] }], empty: 'Ninguém na equipe' });
      expect(at('message')).toHaveTextContent('Ninguém na equipe');
      expect(screen.queryByText('Cozinha')).toBeNull();
      cleanup();
      draw({ groups: [] });
      expect(screen.queryByTestId('sg-message')).toBeNull();
    });

    it('keeps the empty words back while there are people', () => {
      draw({ empty: 'Ninguém na equipe' });
      expect(screen.queryByTestId('sg-message')).toBeNull();
    });
  });

  describe('how it looks', () => {
    it.each(['light', 'dark'] as const)('paints each tone from the %s theme', (mode) => {
      const theme = createUiTheme({ mode });
      for (const tone of ['plan', 'onduty', 'late', 'uncovered', 'away'] as const) {
        draw(oneBlock({ tone }), { mode });
        const paint = nativeBlockPaint(theme, tone);
        const block = at('block-b');
        expect(block).toHaveAttribute('data-tone', tone);
        expect(block.style.borderTopColor).toBe(ink(paint.border));
        expect(block.style.borderTopStyle).toBe(paint.dashed ? 'dashed' : 'solid');
        expect(screen.getByText('08:00–14:00').style.color).toBe(ink(paint.ink));
        if (paint.background !== 'transparent') expect(block.style.backgroundColor).toBe(ink(paint.background));
        cleanup();
      }
    });

    it('rings the selected block, and says so', () => {
      draw();
      expect(at('block-k2')).toHaveAttribute('aria-current', 'true');
      expect(at('block-k2').lastElementChild).toHaveStyle({ borderTopWidth: '2px', top: '-3px' });
      expect(at('block-k1')).not.toHaveAttribute('aria-current');
    });

    it('draws a break at its own hours, inside the block whatever the host sent', () => {
      draw();
      expect(at('break-k1')).toHaveStyle({ left: '50%', width: '25%' });
      cleanup();
      draw(oneBlock({ breakSpan: { start: 0.9, end: 3 } }));
      expect(Number.parseFloat(at('break-b').style.width)).toBeCloseTo(10);
      cleanup();
      draw(oneBlock({ breakSpan: { start: 0.6, end: 0.6 } }));
      expect(screen.queryByTestId('sg-break-b')).toBeNull();
    });

    it('cuts a block’s hours to one line and never its note', () => {
      draw(oneBlock({ note: '↻ a cada 2 semanas' }));
      expect(screen.getByText('08:00–14:00').style.whiteSpace || getComputedStyle(screen.getByText('08:00–14:00')).whiteSpace).toBe('nowrap');
      expect(getComputedStyle(screen.getByText('↻ a cada 2 semanas')).whiteSpace).toBe('pre-wrap');
    });

    it('draws a person’s chip beside the name, the meta in its tone and the chips under it', () => {
      draw(oneRow({ nameAdornment: 'Freela', meta: '44h na semana', metaTone: 'warning', chips: ['1 regra', <i key="x">CLT</i>] }));
      const name = screen.getByRole('rowheader');
      expect(name.textContent).toBe('Ana LimaFreela44h na semana1 regraCLT');
      expect(screen.getByText('44h na semana').style.color).not.toBe(ink(LIGHT.palette.text.secondary));
      cleanup();
      draw(oneRow({ meta: '44h na semana' }));
      expect(screen.getByText('44h na semana').style.color).toBe(ink(LIGHT.palette.text.secondary));
    });

    it('shows a focus ring for a keyboard on a block, a "+" and a name, and drops it on blur', () => {
      draw({ ...oneRow({ onLabelClick: vi.fn() }), onCreate: vi.fn() });
      const focusVisible = vi.spyOn(Element.prototype, 'matches').mockReturnValue(true);
      for (const [element, offset] of [[at('block-k1'), '1px'], [button('Agendar Ana Lima, Qui 22/10'), '0px'], [button('Ana Lima'), '2px']] as const) {
        fireEvent.focusIn(element);
        expect(element.style.outlineWidth).toBe('2px');
        expect(element.style.outlineOffset).toBe(offset);
        fireEvent.focusOut(element);
        expect(element.style.outlineWidth).toBe('0px');
      }
      focusVisible.mockRestore();
    });
  });

  it('draws the host’s own node as the message', () => {
    draw({ ...BASE, groups: [], empty: <i data-testid="own">nada</i> });
    expect(within(at('message')).getByTestId('own')).toBeInTheDocument();
  });
});
