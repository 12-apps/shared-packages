/* eslint-disable test-flakiness/no-element-removal-check -- render is synchronous: absence is the assertion. */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type * as React from 'react';
import type * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DayRuler } from './DayRuler.native';
import type { DayRulerProps, DayRulerRow } from './DayRuler.types.native';
import { DAY_RULER_LABELS } from './day-ruler-words.native';
import { touch } from '../../../platform/__tests__/touch.fixture';
import { LONG_PRESS_MS } from '../../../platform/long-press-drag.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { givePointers } from '../ScheduleGrid/__tests__/native-drag.fixture';
import { windowOf } from '../ScheduleGrid/__tests__/native-grid.native';

type Pressed = ReactNative.PressableProps & { testID?: string };
const pressables = vi.hoisted((): object[] => []);

/** The real thing, and what each block was given: jsdom has no screen reader to ask for an action. */
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactNative>();
  const Pressable = (props: ReactNative.PressableProps & React.RefAttributes<ReactNative.View>): React.JSX.Element => {
    pressables.push(props);
    return <actual.Pressable {...props} />;
  };
  return { ...actual, Pressable };
});

/** A block that moves and changes, one that does neither, and an empty track, on a day from 06:00 to 02:00. */
const ROWS: DayRulerRow[] = [
  {
    id: 'ana',
    label: 'Ana Lima',
    meta: 'escala',
    group: 'Cozinha',
    blocks: [
      { id: 'p1', start: 8, end: 14, label: '08:00–14:00', shortLabel: '08:00', tone: 'plan', movable: true, resizable: true },
      { id: 'f1', start: 18, end: 22, label: '18:00–22:00', tone: 'late', selected: true, title: 'atrasada desde 18:00' },
    ],
  },
  { id: 'bia', label: 'Bia Souza', group: 'Salão', blocks: [], actual: { start: 9, end: 12 }, actualLabel: 'sem escala · desde 09:00' },
];

/** A host that keeps what is reported to it and changes nothing by itself. */
function host() {
  const on = { onCreate: vi.fn(), onMove: vi.fn(), onResize: vi.fn(), onBlockClick: vi.fn() };
  const props: DayRulerProps = { ...on, rows: ROWS, labels: DAY_RULER_LABELS['pt-BR'], 'aria-label': 'Escala do dia', dataTestId: 'dr' };
  return { on, props };
}

const tree = (props: DayRulerProps): React.JSX.Element => (
  <UiProvider theme={{ mode: 'light' }}>
    <DayRuler {...props} />
  </UiProvider>
);

/** Draws the ruler; `again` draws it with other props, as its host would. */
function draw(props: DayRulerProps): { again: (next: DayRulerProps) => void } {
  const { rerender } = render(tree(props));
  return { again: (next) => rerender(tree(next)) };
}

const at = (suffix: string): HTMLElement => screen.getByTestId(`dr-${suffix}`);
const find = (suffix: string): HTMLElement | null => screen.queryByTestId(`dr-${suffix}`);

/** jsdom lays nothing out: every track starts at 200 and gives an hour 50 px. */
const TRACK = { left: 200, hour: 50, from: 6, hours: 20 };
const xOf = (hour: number): number => TRACK.left + (hour - TRACK.from) * TRACK.hour;
function standTracks(): void {
  const width = TRACK.hours * TRACK.hour;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    left: TRACK.left, x: TRACK.left, width, right: TRACK.left + width, top: 0, y: 0, height: 40, bottom: 40,
  } as DOMRect);
}

/** A mouse pressed on `from` at one hour and taken to another, the button still down. */
function pressAndMove(from: Element, hour: number, to: number, pointerType = 'mouse'): void {
  fireEvent.pointerDown(from, { button: 0, buttons: 1, pointerType, clientX: xOf(hour) });
  fireEvent.pointerMove(window, { buttons: 1, pointerType, clientX: xOf(to) });
}
const release = (): boolean => fireEvent.pointerUp(window, { pointerType: 'mouse' });

/** What a host draws when it stops the ruler's changes, and with which prop. */
const LOCKS = [['read-only', { readOnly: true }], ['loading', { loading: true }], ['in error', { error: 'Falhou' }]] as const;

/** A finger that rests on `on` until it holds, then goes to another hour without lifting. */
function holdAndMove(on: Element, hour: number, to: number): void {
  touch(on, 'touchstart', [xOf(hour), 20], 1000);
  act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
  touch(on, 'touchmove', [xOf(to), 20], 1500);
}
function lift(on: Element, hour: number): void {
  touch(on, 'touchend', [xOf(hour), 20], 2500);
}

const actionsOf = (id: string) => (pressables as Pressed[]).filter(({ testID }) => testID === `dr-block-${id}`).at(-1);
const labelsOf = (id: string) => actionsOf(id)?.accessibilityActions?.map(({ label }) => label);
const askFor = (id: string, actionName: string): void =>
  act(() => {
    actionsOf(id)?.onAccessibilityAction?.({ nativeEvent: { actionName } } as ReactNative.AccessibilityActionEvent);
    vi.advanceTimersByTime(20);
  });
const said = (): string | null => at('live').textContent;
/** Whether the browser may still act on the key. */
const key = (on: Element, name: string, held: object = {}): boolean => {
  const free = fireEvent.keyDown(on, { key: name, ...held });
  act(() => void vi.advanceTimersByTime(20));
  return free;
};

/** The part of a block's end that a finger lands on: the layer round the mouse's handle. */
const endOf = (side: 'l' | 'r'): HTMLElement => at(`handle-${side}-p1`).parentElement as HTMLElement;

const MOVE = ['Mover para mais cedo', 'Mover para mais tarde'];
const RESIZE = ['Começar mais cedo', 'Começar mais tarde', 'Terminar mais cedo', 'Terminar mais tarde'];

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

describe('DayRuler (native) under a pointer, a key or a reader', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    pressables.length = 0;
    windowOf(1280);
    standTracks();
    givePointers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('a mouse', () => {
    it('creates along an empty track, from either side, drawn as it goes', () => {
      const { on, props } = host();
      draw(props);
      pressAndMove(at('track-bia'), 15, 12);
      expect(at('preview')).toHaveTextContent('12:00–15:00');
      release();
      expect(on.onCreate).toHaveBeenCalledExactlyOnceWith('bia', 12, 15);
      expect(find('preview')).toBeNull();
    });

    it('creates the usual hours with one click', () => {
      const { on, props } = host();
      draw({ ...props, createHours: 6 });
      pressAndMove(at('track-bia'), 10, 10);
      release();
      expect(on.onCreate).toHaveBeenCalledExactlyOnceWith('bia', 10, 16);
    });

    it('slides a block in snaps, and the click it leaves behind opens nothing', () => {
      const { on, props } = host();
      draw(props);
      const block = at('block-p1');
      pressAndMove(block, 10, 12.1);
      expect(block).toHaveTextContent('10:00–16:00');
      expect(on.onMove).not.toHaveBeenCalled();
      release();
      fireEvent.click(block);
      expect(on.onMove).toHaveBeenCalledExactlyOnceWith('p1', 10, 16);
      expect(on.onBlockClick).not.toHaveBeenCalled();
      act(() => void vi.advanceTimersByTime(1000));
      fireEvent.click(block);
      expect(on.onBlockClick).toHaveBeenCalledExactlyOnceWith('p1');
    });

    it.each([
      ['start', 'l', 8, 9, [9, 14]],
      ['end', 'r', 14, 16, [8, 16]],
    ] as const)('takes a block’s %s alone', (_, side, from, to, hours) => {
      const { on, props } = host();
      draw(props);
      pressAndMove(at(`handle-${side}-p1`), from, to);
      release();
      expect(on.onResize).toHaveBeenCalledExactlyOnceWith('p1', ...hours);
      expect(on.onMove).not.toHaveBeenCalled();
      expect(on.onCreate).not.toHaveBeenCalled();
    });

    it.each([
      ['Escape', () => fireEvent.keyDown(window, { key: 'Escape' })],
      ['the window losing focus', () => fireEvent.blur(window)],
    ])('gives it up on %s, and the block goes back', (_, abandon) => {
      const { on, props } = host();
      draw(props);
      pressAndMove(at('block-p1'), 10, 12);
      abandon();
      release();
      expect(at('block-p1')).toHaveTextContent('08:00–14:00');
      expect(on.onMove).not.toHaveBeenCalled();
    });

    it.each(LOCKS)('reports nothing once the ruler is %s, nor when it is back before the release', (_, lock) => {
      const { on, props } = host();
      const { again } = draw(props);
      pressAndMove(at('block-p1'), 10, 12);
      again({ ...props, ...lock });
      again(props);
      expect(at('block-p1')).toHaveTextContent('08:00–14:00');
      release();
      fireEvent.click(at('block-p1'));
      for (const report of Object.values(on)) expect(report).not.toHaveBeenCalled();
    });

    it('leaves alone what the host did not allow', () => {
      const { on, props } = host();
      const { again } = draw(props);
      expect(find('handle-l-f1')).toBeNull();
      pressAndMove(at('block-f1'), 19, 21);
      release();
      again({ ...props, readOnly: true });
      expect(find('handle-l-p1')).toBeNull();
      for (const part of ['block-p1', 'track-bia']) {
        pressAndMove(at(part), 9, 12);
        release();
      }
      for (const report of [on.onMove, on.onResize, on.onCreate]) expect(report).not.toHaveBeenCalled();
    });
  });

  describe('a finger', () => {
    it.each([
      ['never by default', undefined, 1280, false],
      ['never when told so', false, 1280, false],
      ['not under 600 with "wide"', 'wide', 599, false],
      ['from 600 with "wide"', 'wide', 600, true],
      ['at 320 with "always"', 'always', 320, true],
    ] as const)('drags %s', (_, touchDrag, width, drags) => {
      windowOf(width);
      const { on, props } = host();
      draw({ ...props, touchDrag });
      const block = at('block-p1');
      holdAndMove(block, 10, 12);
      lift(block, 12);
      expect(on.onMove.mock.calls).toEqual(drags ? [['p1', 10, 16]] : []);
      expect(on.onCreate).not.toHaveBeenCalled();
    });

    it('scrolls when it moves before the hold', () => {
      const { on, props } = host();
      draw({ ...props, touchDrag: 'always' });
      const block = at('block-p1');
      touch(block, 'touchstart', [xOf(10), 20], 1000);
      touch(block, 'touchmove', [xOf(10), 80], 1050);
      act(() => void vi.advanceTimersByTime(1000));
      touch(block, 'touchmove', [xOf(12), 80], 2100);
      touch(block, 'touchend', [xOf(12), 80], 2200);
      expect(on.onMove).not.toHaveBeenCalled();
    });

    it('creates on an empty track', () => {
      const { on, props } = host();
      draw({ ...props, touchDrag: 'always' });
      holdAndMove(at('track-bia'), 12, 15);
      lift(at('track-bia'), 15);
      expect(on.onCreate).toHaveBeenCalledExactlyOnceWith('bia', 12, 15);
    });

    it.each([['lifted where it held', 0], ['drifted within the same hour', 4]])('creates the usual hours on an empty track, %s, and leaves no click', (_, px) => {
      const { on, props } = host();
      draw({ ...props, touchDrag: 'always' });
      const track = at('track-bia');
      const heard = vi.fn((event: Event) => event.defaultPrevented);
      document.addEventListener('touchend', heard, { once: true });
      touch(track, 'touchstart', [xOf(12), 20], 1000);
      act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
      if (px > 0) touch(track, 'touchmove', [xOf(12) + px, 40], 1500);
      expect(on.onCreate).not.toHaveBeenCalled();
      touch(track, 'touchend', [xOf(12) + px, 20], 2500);
      expect(on.onCreate).toHaveBeenCalledExactlyOnceWith('bia', 12, 16);
      expect(heard).toHaveReturnedWith(true);
    });

    it('creates nothing with a tap on an empty track', () => {
      const { on, props } = host();
      draw({ ...props, touchDrag: 'always' });
      touch(at('track-bia'), 'touchstart', [xOf(12), 20], 1000);
      touch(at('track-bia'), 'touchend', [xOf(12), 20], 1100);
      expect(on.onCreate).not.toHaveBeenCalled();
    });

    it.each([
      ['opens a block it moved a little within the same hour', 0, [[xOf(10) + 4, 32]], 1],
      ['does the same on a page that has scrolled down', 500, [[xOf(10) + 4, 532]], 1],
      ['does not open a block it left by going off its row', 0, [[xOf(10), 90]], 0],
      ['does not open a block it moved and brought back', 0, [[xOf(12), 20], [xOf(10), 20]], 0],
    ] as const)('%s', (_, scrollY, moves, opened) => {
      vi.stubGlobal('scrollY', scrollY);
      const { on, props } = host();
      draw({ ...props, touchDrag: 'always' });
      const block = at('block-p1');
      touch(block, 'touchstart', [xOf(10), scrollY + 20], 1000);
      act(() => void vi.advanceTimersByTime(LONG_PRESS_MS));
      moves.forEach((point, index) => touch(block, 'touchmove', point, 1500 + index * 100));
      touch(block, 'touchend', moves[moves.length - 1] ?? [xOf(10), 20], 2500);
      expect(on.onBlockClick.mock.calls).toEqual(opened ? [['p1']] : []);
      expect(on.onMove).not.toHaveBeenCalled();
    });

    it('does not create through a block that cannot move', () => {
      const { on, props } = host();
      draw({ ...props, touchDrag: 'always' });
      holdAndMove(at('block-f1'), 19, 21);
      lift(at('block-f1'), 21);
      expect(on.onCreate).not.toHaveBeenCalled();
      expect(on.onMove).not.toHaveBeenCalled();
    });

    it('carries an end by as much as it moved, not to where it is', () => {
      const { on, props } = host();
      draw({ ...props, touchDrag: 'always' });
      const end = endOf('r');
      holdAndMove(end, 14.4, 15.4);
      lift(end, 15.4);
      expect(on.onResize).toHaveBeenCalledExactlyOnceWith('p1', 8, 15);
    });

    it('lets go when the host takes the held block away', () => {
      const { on, props } = host();
      const shown = { ...props, touchDrag: 'always' as const };
      const { again } = draw(shown);
      holdAndMove(at('block-p1'), 10, 12);
      again({ ...shown, rows: [ROWS[1]!] });
      lift(document.body, 12);
      expect(on.onMove).not.toHaveBeenCalled();
      expect(find('preview')).toBeNull();
    });

    it.each(LOCKS)('reports nothing once the ruler is %s, nor when it is back before the lift', (_, lock) => {
      const { on, props } = host();
      const shown = { ...props, touchDrag: 'always' as const };
      const { again } = draw(shown);
      holdAndMove(at('block-p1'), 10, 12);
      again({ ...shown, ...lock });
      again(shown);
      const block = at('block-p1');
      expect(block).toHaveTextContent('08:00–14:00');
      lift(block, 12);
      for (const report of Object.values(on)) expect(report).not.toHaveBeenCalled();
    });

    it('gives it up on Escape, which goes no further, and the block goes back', () => {
      const { on, props } = host();
      draw({ ...props, touchDrag: 'always' });
      const block = at('block-p1');
      holdAndMove(block, 10, 12);
      expect(fireEvent.keyDown(window, { key: 'Escape' })).toBe(false);
      expect(block).toHaveTextContent('08:00–14:00');
      touch(block, 'touchmove', [xOf(13), 20], 2000);
      lift(block, 13);
      expect(on.onMove).not.toHaveBeenCalled();
    });

    it('reads its hour from the window’s corner when the page has scrolled sideways', () => {
      const { on, props } = host();
      vi.stubGlobal('scrollX', 3 * TRACK.hour);
      draw({ ...props, touchDrag: 'always' });
      holdAndMove(at('track-bia'), 15, 18);
      lift(at('track-bia'), 18);
      expect(on.onCreate).toHaveBeenCalledExactlyOnceWith('bia', 12, 15);
    });

    it('keeps what it holds when its host draws again', () => {
      const { on, props } = host();
      const shown = { ...props, touchDrag: 'always' as const };
      const { again } = draw(shown);
      const block = at('block-p1');
      holdAndMove(block, 10, 12);
      again({ ...shown, now: 11 });
      expect(block).toHaveTextContent('10:00–16:00');
      lift(block, 12);
      expect(on.onMove).toHaveBeenCalledExactlyOnceWith('p1', 10, 16);
    });
  });

  describe('a screen reader’s actions', () => {
    it('are in the host’s words, and only what the block can do', () => {
      const { props } = host();
      const { again } = draw(props);
      expect(labelsOf('p1')).toEqual([...MOVE, ...RESIZE]);
      expect(labelsOf('f1')).toBeUndefined();
      again({ ...props, onResize: undefined });
      expect(labelsOf('p1')).toEqual(MOVE);
      again({ ...props, onMove: undefined });
      expect(labelsOf('p1')).toEqual(RESIZE);
      again({ ...props, readOnly: true });
      expect(labelsOf('p1')).toBeUndefined();
    });

    it.each([
      ['moveEarlier', 'onMove', 7.75, 13.75, '07:45–13:45'],
      ['moveLater', 'onMove', 8.25, 14.25, '08:15–14:15'],
      ['startEarlier', 'onResize', 7.75, 14, '07:45–14:00'],
      ['startLater', 'onResize', 8.25, 14, '08:15–14:00'],
      ['endEarlier', 'onResize', 8, 13.75, '08:00–13:45'],
      ['endLater', 'onResize', 8, 14.25, '08:00–14:15'],
    ] as const)('%s is one snap, and says what came of it', (action, report, start, end, range) => {
      const { on, props } = host();
      draw(props);
      askFor('p1', action);
      expect(on[report]).toHaveBeenCalledExactlyOnceWith('p1', start, end);
      expect(said()).toBe(`08:00–14:00 agora ${range}`);
    });

    it('offer only to let go while a finger holds a block, and say it was', () => {
      const { on, props } = host();
      draw({ ...props, touchDrag: 'always' });
      const block = at('block-p1');
      holdAndMove(block, 10, 12);
      expect(labelsOf('p1')).toEqual(['Cancelar o arraste']);
      askFor('p1', 'cancelDrag');
      expect(said()).toBe('Arraste cancelado');
      expect(block).toHaveTextContent('08:00–14:00');
      lift(block, 12);
      expect(on.onMove).not.toHaveBeenCalled();
      expect(labelsOf('p1')).toEqual([...MOVE, ...RESIZE]);
    });
  });

  describe('a keyboard in a browser', () => {
    it.each([
      ['Alt', { altKey: true }, 'onMove', 8.25, 14.25],
      ['Shift', { shiftKey: true }, 'onResize', 8, 14.25],
      ['Shift+Alt', { shiftKey: true, altKey: true }, 'onResize', 8.25, 14],
    ] as const)('%s+→ is the web’s, and never the browser’s', (_, held, report, start, end) => {
      const { on, props } = host();
      draw(props);
      expect(key(at('block-p1'), 'ArrowRight', held)).toBe(false);
      expect(on[report]).toHaveBeenCalledExactlyOnceWith('p1', start, end);
    });

    it('leaves the browser its other keys', () => {
      draw(host().props);
      expect(key(at('block-p1'), 'ArrowRight')).toBe(true);
      expect(key(at('block-p1'), 'ArrowRight', { altKey: true, ctrlKey: true })).toBe(true);
      expect(said()).toBe('');
    });

    it('says why nothing changed: the ruler’s edge, or a block that does not move', () => {
      const { on, props } = host();
      const { again } = draw({ ...props, from: 8 });
      key(at('block-p1'), 'ArrowLeft', { altKey: true });
      expect(said()).toBe('Não dá para ir além');
      again(props);
      key(at('block-f1'), 'ArrowLeft', { altKey: true });
      expect(said()).toBe('Este turno não muda por aqui');
      expect(on.onMove).not.toHaveBeenCalled();
    });

    it.each(['Enter', ' '])('"%s" on a track creates where the host says, else now, else at the start', (name) => {
      const { on, props } = host();
      const { again } = draw({ ...props, now: 10.1, createStart: () => 16 });
      const track = at('track-bia');
      expect(key(track, name)).toBe(false);
      again({ ...props, now: 10.1 });
      key(track, name);
      again(props);
      key(track, name);
      expect(on.onCreate.mock.calls).toEqual([
        ['bia', 16, 20],
        ['bia', 10.25, 14.25],
        ['bia', 6, 10],
      ]);
    });

    it('Enter on a block is the block’s, never the track’s', () => {
      const { on, props } = host();
      draw(props);
      key(at('block-p1'), 'Enter');
      expect(on.onCreate).not.toHaveBeenCalled();
    });
  });
});
