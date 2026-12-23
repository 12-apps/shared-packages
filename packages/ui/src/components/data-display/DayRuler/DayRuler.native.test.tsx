/* eslint-disable test-flakiness/no-element-removal-check -- render is synchronous: absence is the assertion. */
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { at, draw, find, host, ROWS } from './__tests__/native-ruler.native';
import { windowOf } from '../ScheduleGrid/__tests__/native-grid.native';

describe('DayRuler (native)', () => {
  beforeEach(() => void windowOf(1280));
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('is a named region of named lists, one item a person', () => {
    draw(host().props);
    expect(screen.getByRole('region', { name: 'Escala do dia' })).toBe(at('row-ana').closest('[role="region"]'));
    expect(within(screen.getByRole('list', { name: 'Cozinha' })).getAllByRole('listitem')).toEqual([at('row-ana')]);
    expect(within(screen.getByRole('list', { name: 'Salão' })).getAllByRole('listitem')).toEqual([at('row-bia')]);
  });

  it('puts a block where its hours are, and opens it', () => {
    const { on, props } = host();
    draw(props);
    const block = screen.getByRole('button', { name: '08:00–14:00' });
    expect(block).toHaveStyle({ left: '10%', width: '30%' });
    expect(block).toHaveTextContent('08:00–14:00');
    fireEvent.click(block);
    expect(on.onBlockClick).toHaveBeenCalledExactlyOnceWith('p1');
  });

  it('says a block’s words before its longer ones, and which one is open', () => {
    draw(host().props);
    const open = screen.getByRole('button', { name: '18:00–22:00, atrasada desde 18:00' });
    expect(open).toHaveAttribute('aria-current', 'true');
    expect(at('block-p1')).not.toHaveAttribute('aria-current');
  });

  it('gives a control no name twice, and leaves none without one', () => {
    draw({ ...host().props, touchDrag: 'always' });
    const names = [...document.querySelectorAll('[tabindex="0"], button')].map((node) => node.getAttribute('aria-label') ?? node.textContent);
    expect(names).toEqual(['Agendar Ana Lima', '08:00–14:00', '18:00–22:00, atrasada desde 18:00', 'Agendar Bia Souza']);
  });

  it('draws the shorter words, then none, as a bar gets shorter, and keeps the name', () => {
    windowOf(390);
    const [ana] = ROWS;
    const block = ana!.blocks[0]!;
    const { again } = draw({ ...host().props, rows: [{ ...ana!, blocks: [{ ...block, end: 11.5 }] }] });
    expect(at('block-p1')).toHaveTextContent('08:00');
    expect(at('block-p1')).toHaveAttribute('data-fit', 'short');
    again({ ...host().props, rows: [{ ...ana!, blocks: [{ ...block, end: 9 }] }] });
    expect(at('block-p1')).toHaveTextContent('');
    expect(at('block-p1')).toHaveAccessibleName('08:00–14:00');
  });

  it('writes the real shift’s words on a wide ruler and only says them on a narrow one', () => {
    const { props } = host();
    const { again } = draw(props);
    expect(at('actual-bia')).toHaveStyle({ left: '15%', width: '15%' });
    expect(screen.getByText('sem escala · desde 09:00')).not.toHaveStyle({ position: 'absolute' });
    windowOf(390);
    again({ ...props, now: 12 });
    expect(screen.getByText('sem escala · desde 09:00')).toHaveStyle({ width: '1px' });
  });

  it('draws "now" on every track, and nowhere when it is off the ruler', () => {
    const { props } = host();
    const { again } = draw({ ...props, now: 16 });
    expect(screen.getAllByTestId('dr-now')).toHaveLength(2);
    expect(screen.getAllByTestId('dr-now')[0]).toHaveStyle({ left: '50%', pointerEvents: 'none' });
    again({ ...props, now: 5 });
    expect(find('now')).toBeNull();
  });

  it('counts people an hour in figures, and in one sentence for a reader', () => {
    draw({ ...host().props, coverage: [0, 2, 3], coverageLabel: 'Na escala, por hora' });
    expect(within(at('coverage')).getByText('07:00 2 · 08:00 3')).toBeInTheDocument();
    expect(within(at('coverage')).getByText('3').closest('[aria-hidden="true"]')).not.toBeNull();
    expect(within(at('axis')).getAllByText(/^\d\d:00$/).map((hour) => hour.textContent)).toEqual(['06:00', '10:00', '14:00', '18:00', '22:00', '02:00']);
  });

  it('draws a group’s lines under it, says an hour short of people, and drops them on a phone', () => {
    const { props } = host();
    const groupFooter = (group?: string) =>
      group === 'Cozinha'
        ? [
            { id: 'has', label: 'Na escala', cells: [{ text: '1' }, { text: '2', marked: true }] },
            { id: 'trend', label: 'Média', trend: [null, 4, 6.25] },
            { id: 'note', label: 'Resumo', note: 'Faltam 2, 20h–22h', marked: true },
          ]
        : undefined;
    const { again } = draw({ ...props, groupFooter });
    const list = screen.getByRole('list', { name: 'Cozinha' });
    expect(list).toContainElement(at('footer-has'));
    expect(within(at('footer-has')).getByText(/07:00 · 2 · falta gente/)).toBeInTheDocument();
    expect(within(at('footer-trend')).getByText('07:00 4 · 08:00 6.3')).toBeInTheDocument();
    expect(at('footer-note')).toHaveTextContent('Faltam 2, 20h–22h');
    windowOf(390);
    again({ ...props, groupFooter, now: 9 });
    expect(at('footer-note')).toHaveStyle({ display: 'none' });
  });

  it('is busy while it loads, in the host’s words, with nothing to press', () => {
    draw({ ...host().props, loading: true });
    expect(screen.getByRole('region')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Carregando o dia')).toBeInTheDocument();
    expect(find('row-ana')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('puts the host’s error and its empty words in a text, never bare in a box', () => {
    const { props } = host();
    const { again } = draw({ ...props, error: 'Não deu para carregar' });
    expect(screen.getByText('Não deu para carregar')).toHaveStyle({ display: 'inline' });
    expect(find('row-ana')).toBeNull();
    again({ ...props, rows: [], empty: 'Ninguém na escala' });
    expect(screen.getByText('Ninguém na escala')).toHaveStyle({ display: 'inline' });
  });

  it('makes the name a button where the host answers it, and draws the row’s own actions', () => {
    const onLabelClick = vi.fn();
    draw({ ...host().props, rows: [{ ...ROWS[1]!, onLabelClick, actions: 'Encerrar turno' }, ROWS[0]!] });
    fireEvent.click(screen.getByRole('button', { name: 'Bia Souza' }));
    expect(onLabelClick).toHaveBeenCalledOnce();
    expect(at('actions-bia')).toHaveTextContent('Encerrar turno');
    expect(find('actions-ana')).toBeNull();
  });

  it('gives a thin bar 44 px to press, and never past half the gap to its neighbour', () => {
    windowOf(390);
    const short = (id: string, start: number) => ({ id, start, end: start + 1, label: id, tone: 'plan' as const });
    draw({ ...host().props, rows: [{ id: 'x', label: 'X', blocks: [short('alone', 8), short('l', 16), short('r', 17.5)] }] });
    const band = (id: string) => at(`block-${id}`).lastElementChild as HTMLElement;
    const px = (value: string): number => Number.parseFloat(value);
    expect(px(band('alone').style.width)).toBeCloseTo(44, 0);
    expect(px(band('l').style.width)).toBeLessThan(44);
    const hour = 390 / 20;
    expect(px(band('l').style.left) + px(band('l').style.width) + 1).toBeCloseTo(1.25 * hour, 0);
    expect(px(band('r').style.left) + 1).toBeCloseTo(-0.25 * hour, 0);
  });
});
