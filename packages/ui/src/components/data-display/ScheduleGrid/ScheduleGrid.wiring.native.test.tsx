import { cleanup, screen } from '@testing-library/react';
import * as React from 'react';
import type * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { at, draw, LayoutObserver, windowOf } from './__tests__/native-grid.native';
import { blockReach } from './ScheduleGrid.styles.native';
import type { ScheduleGridCell, ScheduleGridProps } from './ScheduleGrid.types.native';
import { scheduleGridLayout } from './schedule-grid-layout';
import { createUiTheme } from '../../../tokens/theme';

type Sent = Record<string, unknown>;

/** What each primitive was handed: a browser drops the props only a device reads. */
const sent = vi.hoisted((): Record<'Pressable' | 'ScrollView' | 'Text' | 'View', Sent[]> => ({ Pressable: [], ScrollView: [], Text: [], View: [] }));

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactNative>();
  const recorded = Object.keys(sent).map((name) => {
    const key = name as keyof typeof sent;
    const Primitive = actual[key] as React.ComponentType<Sent>;
    const Recorded = (props: Sent): React.JSX.Element => {
      sent[key].push(props);
      return <Primitive {...props} />;
    };
    return [name, Recorded];
  });
  return { ...actual, ...Object.fromEntries(recorded) };
});

const LIGHT = createUiTheme({ mode: 'light' });
const PLAN = { label: '08:00–14:00', tone: 'plan' } as const;

/** A colour as the browser writes it back. */
function ink(color: string): string {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
}

const last = (name: keyof typeof sent, holds: (props: Sent) => boolean): Sent => {
  const found = sent[name].filter(holds).at(-1);
  if (!found) throw new Error(`no ${name} was drawn with those props`);
  return found;
};
const block = (id: string): Sent => last('Pressable', (props) => props.testID === `sg-block-${id}`);
const linesOf = (words: string): unknown => last('Text', (props) => String(props.children) === words).numberOfLines;
const oneCell = (cell: ScheduleGridCell): Partial<ScheduleGridProps> => ({
  groups: [{ rows: [{ id: 'ana', label: 'Ana Lima' }] }],
  cell: (_row, day) => (day === 0 ? cell : { blocks: [] }),
});

describe('ScheduleGrid (native) hands a device', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    windowOf(1280);
    for (const calls of Object.values(sent)) calls.length = 0;
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('which block is selected', () => {
    draw();
    expect(block('k2').accessibilityState).toEqual({ selected: true });
    expect(block('k1').accessibilityState).toEqual({ selected: false });
  });

  it('a reach per place in the cell: the first block upwards, the last one downwards', () => {
    draw(oneCell({ blocks: ['a', 'b', 'c'].map((id) => ({ ...PLAN, id })) }));
    const look = { theme: LIGHT, scale: (px: number) => px, layout: scheduleGridLayout(1280, 7, true) };
    expect(block('a').hitSlop).toEqual(blockReach(look, true, false));
    expect(block('b').hitSlop).toEqual(blockReach(look, false, false));
    expect(block('c').hitSlop).toEqual(blockReach(look, false, true));
  });

  it('one stop on a blocked day with nothing in it, and none on a day whose blocks are the stops', () => {
    draw();
    const stop = (suffix: string): unknown => last('View', (props) => props.testID === `sg-cell-${suffix}`).accessible;
    expect(stop('bia-3')).toBe(true);
    expect(stop('ana-2')).toBeUndefined();
    cleanup();
    draw(oneCell({ blocked: true, blocks: [{ ...PLAN, id: 'b' }] }));
    expect(stop('ana-0')).toBeUndefined();
  });

  it('a scroller that takes a tap at once, keeps to one direction, and leaves the page its scroll while the days fit', () => {
    draw();
    expect(last('ScrollView', () => true)).toMatchObject({
      scrollEnabled: true,
      directionalLockEnabled: true,
      keyboardShouldPersistTaps: 'handled',
    });
    windowOf(390);
    draw();
    expect(last('ScrollView', () => true).scrollEnabled).toBe(true);
  });

  it('two lines for a name and its meta, one for a chip', () => {
    const row = { id: 'ana', label: 'Ana Lima', meta: '44h na semana', chips: ['1 regra'] };
    draw({ groups: [{ rows: [row, { id: 'bia', label: 'Bia Souza', onLabelClick: vi.fn() }] }] });
    expect(['Ana Lima', 'Bia Souza', '44h na semana', '1 regra'].map(linesOf)).toEqual([2, 2, 2, 1]);
  });

  it('decorations no reader stops on and no finger hits', () => {
    draw({ loading: true });
    for (const line of screen.getAllByTestId('sg-loading')) expect(line).toHaveAttribute('aria-hidden', 'true');
    cleanup();
    draw();
    expect(at('break-k1')).toHaveAttribute('aria-hidden', 'true');
    const untouched = [at('break-k1'), at('cell-bia-3').firstElementChild, screen.getByText('Cozinha').parentElement];
    expect(untouched.map((element) => element && getComputedStyle(element).pointerEvents)).toEqual(['none', 'none', 'none']);
  });

  it('the "+" is never what a press lands on: a mouse takes it away, and its click with it', () => {
    draw({ onCreate: vi.fn() });
    const plus = screen.getAllByTestId('icon-Add').map((icon) => getComputedStyle(icon).pointerEvents);
    expect(plus.length).toBeGreaterThan(0);
    expect(new Set(plus)).toEqual(new Set(['none']));
  });
});

describe('ScheduleGrid (native) draws', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    windowOf(1280);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('a block in its own box, its note in the block’s ink', () => {
    draw(oneCell({ blocks: [{ ...PLAN, id: 'b', note: 'pausa' }] }));
    expect(at('block-b')).toHaveStyle({ borderTopWidth: '1px', borderTopLeftRadius: '6px', paddingTop: '4px', paddingLeft: '10px', paddingRight: '14px' });
    expect(screen.getByText('pausa').style.color).toBe(screen.getByText(PLAN.label).style.color);
  });

  it('the "+" at its size, and larger with the reader’s font scale', () => {
    const size = (): (string | null | undefined)[] => {
      const svg = at('cell-ana-1').querySelector('svg');
      return [svg?.getAttribute('width'), svg?.getAttribute('height')];
    };
    draw({ ...oneCell({ blocks: [] }), onCreate: vi.fn() });
    expect(size()).toEqual(['16', '16']);
    cleanup();
    windowOf(1280, 1.5);
    draw({ ...oneCell({ blocks: [] }), onCreate: vi.fn() });
    expect(size()).toEqual(['24', '24']);
  });

  it('a break on the page’s own ground', () => {
    draw();
    expect((at('break-k1').firstElementChild as HTMLElement).style.backgroundColor).toBe(ink(LIGHT.palette.background.default));
  });

  it('only the blocked day’s word on a day that is closed too', () => {
    draw(oneCell({ blocks: [], blocked: true, blockedLabel: 'Afastamento', closed: true, closedLabel: 'Já passou' }));
    expect(at('cell-ana-0').textContent).toBe('Afastamento');
  });

  it('a total’s column for its label alone, before any total is known', () => {
    draw(oneCell({ blocks: [] }));
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toContain('horas');
  });

  it('the lines that load under their headers, the total’s column left empty', () => {
    draw({ loading: true });
    const line = screen.getAllByTestId('sg-loading')[0];
    expect(line?.children).toHaveLength(8);
    const spare = line?.lastElementChild as HTMLElement;
    expect([spare.style.width, spare.style.backgroundColor]).toEqual(['56px', '']);
    cleanup();
    draw({ loading: true, totalLabel: undefined, groups: [] });
    expect(screen.getAllByTestId('sg-loading')[0]?.children).toHaveLength(7);
  });

  it('a cell that clips its blocks’ reach, the names over the days, and one gap between them', () => {
    draw();
    const [names, days] = [at('corner').parentElement?.parentElement, at('scroll')];
    expect(at('cell-ana-0')).toHaveStyle({ overflowX: 'hidden', overflowY: 'hidden' });
    expect(names).toHaveStyle({ zIndex: '1' });
    expect(names?.parentElement).toBe(days.parentElement);
    expect(days.parentElement?.style.gap).toBe('6px');
  });

  it('a group’s title in capitals, and a total at the right', () => {
    draw();
    expect(screen.getByText('Cozinha')).toHaveStyle({ textTransform: 'uppercase' });
    expect(screen.getByText('8h')).toHaveStyle({ textAlign: 'right' });
  });
});
