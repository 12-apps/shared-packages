/** Columns by the width the grid is given. jsdom lays nothing out, so the width a browser gives is stubbed. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text, TextInput, View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { deferred } from './__tests__/deferred';
import { bodyTextLook } from './SettingCard.look.native';
import { SettingCard } from './SettingCard.native';
import type { SettingGridProps } from './SettingCard.types.native';
import { SettingGrid } from './SettingGrid.native';
import { SettingGroup } from './SettingGroup.native';
import { SettingToggle } from './SettingToggle.native';
import { PT_BR_SETTING_CARD_COPY as COPY, PT_BR_SETTING_SWITCH_COPY as SWITCH_COPY } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

const observers = new Set<() => void>();
class Observer {
  private readonly run: () => void;
  private readonly nodes = new Set<Element>();
  constructor(callback: (entries: object[]) => void) {
    this.run = () => callback([...this.nodes].map((target) => ({ target, contentRect: {} })));
  }
  observe(node: Element) {
    this.nodes.add(node);
    observers.add(this.run);
  }
  unobserve(node: Element) {
    this.nodes.delete(node);
  }
  disconnect() {
    observers.delete(this.run);
  }
}

const wide = (width: number): void => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
};

afterEach(() => {
  vi.restoreAllMocks();
});

/** react-native-web reports a size a moment after its observer does. */
const resize = async (width: number) => {
  wide(width);
  await act(async () => {
    observers.forEach((run) => run());
    // eslint-disable-next-line test-flakiness/no-unconditional-wait -- react-native-web measures in a timer, with no signal to wait on
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

type Beside = React.ReactElement | null;
type Put = (beside: Beside) => void;
/** What a component draws from a state of its own, set through `hand`. */
const useBeside = (hand: React.Ref<Put>, first: Beside): Beside => {
  const [beside, setBeside] = React.useState(first);
  React.useImperativeHandle(hand, () => (next: Beside) => setBeside(next), []);
  return beside;
};
/** A piece that comes and goes by itself, with nothing round it drawn again. */
const Alone = ({ hand, first = null }: { hand: React.Ref<Put>; first?: Beside }) => useBeside(hand, first);

const card = (testID: string, children: React.ReactNode = null) => (
  <SettingCard key={testID} title={testID} copy={COPY} onSave={vi.fn()} testID={testID}>{children}</SettingCard>
);
const grid = (props: Partial<SettingGridProps> = {}) => (
  <SettingGrid testID="g" {...props}>{props.children ?? [card('a'), card('b'), card('c')]}</SettingGrid>
);
const id = (testId: string) => screen.getByTestId(testId);
const cells = () => [...id('g-grid').children] as HTMLElement[];
const widths = () => cells().map((cell) => cell.style.width);
const firstWidth = () => widths()[0] ?? '';
const press = async (testId: string): Promise<void> => {
  await act(async () => void fireEvent.click(id(testId)));
};
const all = (width: string) => [width, width, width];

describe('the columns (native)', () => {
  it.each([
    [320, 1, '100%'],
    [655, 1, '100%'],
    [656, 2, '320px'],
    [991, 2, '487.5px'],
    [992, 3, '320px'],
    [1920, 3, '629.328px'],
  ])('at %ipx are %i', (width, _count, each) => {
    wide(width);
    render(grid());
    expect(widths().map((own) => own.replace(/(\.\d{3})\d+/, '$1'))).toEqual(all(each));
  });

  it('are as many, as wide and as far apart as the page says', () => {
    wide(1000);
    const { rerender } = render(grid({ maxColumns: 2 }));
    expect(widths()).toEqual(all('492px'));
    expect(id('g-grid')).toHaveAttribute('data-max-columns', '2');
    rerender(grid({ minColumnWidth: 600 }));
    expect(widths()).toEqual(all('100%'));
    rerender(grid({ gap: 5, maxColumns: 2 }));
    expect(widths()).toEqual(all('480px'));
    expect(id('g-grid')).toHaveStyle({ gap: '40px' });
  });

  it('come sooner in a denser theme, as the web`s do', () => {
    const dense = createUiTheme({ density: 'compact' });
    wide(Math.ceil(2 * 320 * dense.density.factor + dense.spacing(2)));
    render(<UiProvider theme={dense}>{grid()}</UiProvider>);
    expect(widths()[0]).not.toBe('100%');
  });

  it('are one until a width is known', () => {
    render(grid());
    expect(widths()).toEqual(all('100%'));
  });
});

describe('a grid that changes width (native)', () => {
  it('follows it, keeps an open card`s draft, and keeps its columns while it is hidden', async () => {
    vi.stubGlobal('ResizeObserver', Observer);
    wide(656);
    render(grid({ children: [card('a', <TextInput testID="draft" />), card('b')] }));
    await press('a-edit');
    fireEvent.change(id('draft'), { target: { value: '45' } });
    const field = id('draft');
    await resize(320);
    expect(widths()).toEqual(['100%', '100%']);
    expect(id('draft')).toBe(field);
    expect(field).toHaveValue('45');
    await press('a-cancel');
    await resize(656);
    expect(widths()).toEqual(['320px', '320px']);
    await resize(0);
    expect(widths()).toEqual(['320px', '320px']);
    vi.unstubAllGlobals();
  });
});

describe('a card`s place (native)', () => {
  it('is the whole row while it is open, and one column again when it closes', async () => {
    wide(1000);
    render(grid());
    const column = firstWidth();
    await press('b-edit');
    expect(widths()).toEqual([column, '100%', column]);
    await press('b-cancel');
    expect(widths()).toEqual(all(column));
  });

  it('is given to a wrapper holding the open card, and until the last one in it closes', async () => {
    wide(1000);
    render(grid({ children: [<View key="w">{card('a')}{card('b')}</View>, card('c')] }));
    await press('a-edit');
    await press('b-edit');
    await press('a-cancel');
    expect(widths()[0]).toBe('100%');
    await press('b-cancel');
    expect(widths()[0]).not.toBe('100%');
  });

  it('is the row of every grid an open card is in, and is let go when the card is taken away', async () => {
    wide(1000);
    const inner = (cardIn: boolean) => grid({ children: [
      <SettingGrid key="i" testID="i">{cardIn ? card('a') : null}{card('b')}</SettingGrid>, card('c'),
    ] });
    const { rerender } = render(inner(true));
    await press('a-edit');
    expect(widths()[0]).toBe('100%');
    expect((id('i-grid').firstElementChild as HTMLElement).style.width).toBe('100%');
    rerender(inner(false));
    expect(widths()[0]).not.toBe('100%');
  });

  it('is filled by the card, the switch and the group, and by nothing a card holds', async () => {
    const flip = { checked: true, onChange: vi.fn(), copy: SWITCH_COPY };
    render(
      grid({ children: [
        <SettingCard key="a" title="a" copy={COPY} onSave={vi.fn()} testID="a" closedPreview={card('preview')}>{card('nested')}</SettingCard>,
        <SettingToggle key="t" title="t" {...flip} testID="t" />,
        <SettingToggle key="r" title="r" {...flip} variant="row" testID="r" />,
        <SettingGroup key="s" title="s" {...flip} inactiveHint="Ative" testID="s">
          <SettingToggle title="in" {...flip} variant="card" testID="in" />
        </SettingGroup>,
      ] }),
    );
    for (const own of ['a', 't', 's']) expect(id(own)).toHaveStyle({ flexGrow: 1 });
    expect(id('r')).not.toHaveStyle({ flexGrow: 1 });
    expect(id('in')).not.toHaveStyle({ flexGrow: 1 });
    expect(id('preview')).not.toHaveStyle({ flexGrow: 1 });
    await press('a-edit');
    expect(id('nested')).not.toHaveStyle({ flexGrow: 1 });
  });

  it('is only as tall as its content outside a grid', () => {
    render(card('alone'));
    expect(id('alone')).not.toHaveStyle({ flexGrow: 1 });
  });
});

describe('a component that draws several cards (native)', () => {
  const own = (testId: string) => id(testId).style.width;
  const flip = { checked: true, onChange: vi.fn(), copy: SWITCH_COPY };
  const Kinds = () => (
    <>
      {card('a')}
      <SettingToggle title="t" {...flip} testID="t" />
      <SettingToggle title="r" {...flip} variant="row" testID="r" />
      <SettingGroup title="s" {...flip} inactiveHint="Ative" testID="s">
        <SettingToggle title="in" {...flip} testID="in" />
      </SettingGroup>
      <SettingGrid testID="i">{card('b')}</SettingGrid>
    </>
  );
  /** Two cards and whatever the component itself puts beside them, from its own state. */
  const hand = React.createRef<Put>();
  const put = (beside: Beside): void => act(() => hand.current?.(beside));
  const Mixed = () => <>{card('a', <TextInput testID="draft" />)}{useBeside(hand, null)}</>;
  const boxed = <View testID="box">{card('x', <TextInput testID="boxed-draft" />)}</View>;
  const Mix = ({ beside }: { beside?: React.ReactNode }) => <><Mixed />{card('b')}{beside}</>;
  const COLUMN = expect.stringMatching(/^322\.6/);
  /** Stacked in one box this wide, every piece a gap from the next, and no card with a width of its own. */
  const expectStacked = (width: unknown, ...ids: string[]) => {
    expect(cells()[0]).toHaveStyle({ gap: '16px' });
    expect(cells()[0]).not.toHaveStyle({ display: 'contents' });
    expect([widths()[0], ...ids.map(own)]).toEqual([width, ...ids.map(() => '')]);
  };

  it('gives each a column of the grid`s own, in a cell that is no box', () => {
    wide(1000);
    render(grid({ children: [<Kinds key="k" />, card('z')] }));
    const column = widths()[1];
    expect(cells()[0]).toHaveStyle({ display: 'contents' });
    expect(column).toMatch(/^322\.6/);
    expect(['a', 't', 'r', 's', 'i'].map(own)).toEqual(Array(5).fill(column));
    // Across the row now: a card that grew would take its neighbours' room.
    for (const each of ['a', 't', 's']) expect(id(each)).not.toHaveStyle({ flexGrow: 1 });
    expect(own('in')).toBe('');
    expect(own('b')).toBe('');
  });

  it('gives an open one the row, and a grid with an open one in it, and no other', async () => {
    wide(1000);
    render(grid({ children: <Kinds /> }));
    const column = own('t');
    await press('a-edit');
    expect(['a', 't', 'i'].map(own)).toEqual(['100%', column, column]);
    await press('b-edit');
    await press('a-cancel');
    expect(['a', 't', 'i'].map(own)).toEqual([column, column, '100%']);
  });

  it('stacks them whole until a width is known', () => {
    render(grid({ children: <Kinds /> }));
    expect(['a', 't', 'r', 's', 'i'].map(own)).toEqual(all('100%').concat('100%', '100%'));
  });

  it('keeps a typed draft as one card becomes two and one again', async () => {
    wide(1000);
    render(grid({ children: <Mixed /> }));
    await press('a-edit');
    fireEvent.change(id('draft'), { target: { value: '45' } });
    const field = id('draft');
    expect([widths()[0], own('a')]).toEqual(['100%', '']);
    put(card('b'));
    expect([own('a'), own('b')]).toEqual(['100%', COLUMN]);
    put(null);
    expect([widths()[0], own('a')]).toEqual(['100%', '']);
    expect(id('draft')).toBe(field);
    expect(field).toHaveValue('45');
  });

  it.each([
    ['a card in the host`s box', boxed],
    ['a text', <Text key="n">Nota</Text>],
  ])('stacks two cards and %s in one column, none narrower', (_name, beside) => {
    wide(1000);
    render(grid({ children: [<Mix key="m" beside={beside} />, card('z')] }));
    expectStacked(COLUMN, 'a', 'b');
  });

  it('gives the row to a card opened in the host`s box beside two others, and takes it back', async () => {
    wide(1000);
    render(grid({ children: <Mix beside={boxed} /> }));
    await press('x-edit');
    expectStacked('100%', 'a', 'b', 'x');
    await press('x-cancel');
    expectStacked(COLUMN, 'a', 'b', 'x');
  });

  it('keeps a typed draft as a box with a card comes and goes beside two cards', async () => {
    wide(1000);
    render(grid({ children: <Mix /> }));
    await press('a-edit');
    fireEvent.change(id('draft'), { target: { value: '45' } });
    const field = id('draft');
    expect([own('a'), own('b')]).toEqual(['100%', COLUMN]);
    put(boxed);
    expectStacked('100%', 'a', 'b', 'x');
    put(null);
    expect([own('a'), own('b')]).toEqual(['100%', COLUMN]);
    expect(id('draft')).toBe(field);
    expect(field).toHaveValue('45');
  });

  it('sees a text come and go beside two cards', () => {
    wide(1000);
    render(grid({ children: <Mix /> }));
    put(<Text>Nota</Text>);
    expectStacked(COLUMN, 'a', 'b');
    put(null);
    expect([own('a'), own('b')]).toEqual([COLUMN, COLUMN]);
  });

  it('keeps the columns when a grid among the cards gains a name', () => {
    wide(1000);
    render(grid({ children: <Mix /> }));
    put(<SettingGrid testID="i">{card('y')}</SettingGrid>);
    expect(own('i')).toEqual(COLUMN);
    put(<SettingGrid aria-label="nome" testID="i">{card('y')}</SettingGrid>);
    expect(['a', 'b', 'i'].map(own)).toEqual([COLUMN, COLUMN, COLUMN]);
  });

  it('sees a text that comes by itself, once the grid is another height', async () => {
    wide(1000);
    vi.stubGlobal('ResizeObserver', Observer);
    const late = React.createRef<Put>();
    render(grid({ children: <Mix beside={<Alone hand={late} />} /> }));
    act(() => late.current?.(<Text>Nota</Text>));
    expect(own('a')).toEqual(COLUMN);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(300);
    await resize(1000);
    expectStacked(COLUMN, 'a', 'b');
  });

  it('counts no open dialog of a device as a piece', () => {
    wide(1000);
    render(grid({ children: <Mix /> }));
    const dialog = document.createElement('div');
    vi.spyOn(dialog, 'nodeName', 'get').mockReturnValue('RN:ModalHostView');
    cells()[0]?.append(dialog);
    put(card('y'));
    expect(['a', 'b', 'y'].map(own)).toEqual([COLUMN, COLUMN, COLUMN]);
    dialog.remove();
  });

  it('sees a box with a card go by itself, with no card of the cell drawn again', () => {
    wide(1000);
    const box = React.createRef<Put>();
    render(grid({ children: <Mix beside={<Alone hand={box} first={boxed} />} /> }));
    expectStacked(COLUMN, 'a', 'b', 'x');
    act(() => box.current?.(null));
    expect([own('a'), own('b')]).toEqual([COLUMN, COLUMN]);
  });

  it('leaves the cards of a host`s own box in its one column, and pieces that are no card a gap apart', () => {
    wide(1000);
    const Boxed = () => <View>{card('a')}{card('b')}</View>;
    render(grid({ children: <Boxed /> }));
    expect(widths()).toEqual([expect.stringMatching(/^322\.6/)]);
    expect([own('a'), own('b')]).toEqual(['', '']);
    expect(cells()[0]).toHaveStyle({ gap: '16px' });
  });
});

describe('what a grid is given (native)', () => {
  it('opens fragments, skips nothings and draws bare text inside a Text', () => {
    render(grid({ children: [<React.Fragment key="f">{card('a')}{card('b')}</React.Fragment>, null, false, 'Aviso', 0] }));
    expect(cells()).toHaveLength(4);
    expect(screen.getByText('Aviso')).toHaveStyle({ letterSpacing: `${bodyTextLook(createUiTheme()).letterSpacing}px` });
  });

  it('is a region only with a name, and hands its outer view to the host`s ref', () => {
    const ref = React.createRef<View>();
    const { rerender } = render(<SettingGrid ref={ref} testID="g" aria-label="Segurança">{card('a')}</SettingGrid>);
    expect(screen.getByRole('region', { name: 'Segurança' })).toBe(id('g'));
    expect(ref.current).toBe(id('g'));
    rerender(<SettingGrid testID="g">{card('a')}</SettingGrid>);
    expect(id('g')).not.toHaveAttribute('role');
  });
});

describe('the host`s ref on each piece (native)', () => {
  const toggle = { title: 't', checked: true, onChange: vi.fn(), copy: SWITCH_COPY, testID: 'p' };
  type Draw = (ref: React.Ref<View>, disabled?: boolean) => React.ReactElement;
  const PIECES: [string, Draw][] = [
    ['SettingCard', (ref, disabled) => <SettingCard ref={ref} title="t" copy={COPY} onSave={vi.fn()} disabled={disabled} testID="p">{null}</SettingCard>],
    ['SettingGrid', (ref, disabled) => <SettingGrid ref={ref} style={{ marginTop: disabled ? 7 : 0 }} testID="p">{card('a')}</SettingGrid>],
    ['SettingToggle', (ref, disabled) => <SettingToggle ref={ref} {...toggle} disabled={disabled} />],
    ['SettingGroup', (ref, disabled) => <SettingGroup ref={ref} {...toggle} inactiveHint="off" disabled={disabled}>{null}</SettingGroup>],
  ];

  it.each(PIECES)('%s gives a callback its node once, and null once as it goes', (_name, draw) => {
    const ref = vi.fn();
    const { rerender, unmount } = render(draw(ref));
    const node = id('p');
    rerender(draw(ref, true));
    rerender(draw(ref));
    expect(id('p')).toBe(node);
    expect(ref.mock.calls).toEqual([[node]]);
    unmount();
    expect(ref.mock.calls).toEqual([[node], [null]]);
  });

  it.each(PIECES)('%s settles with a host that keeps the node in state', (_name, draw) => {
    const kept: (View | null)[] = [];
    function Host() {
      const [box, setBox] = React.useState<{ node: View | null }>({ node: null });
      const keep = React.useCallback((node: View | null) => setBox({ node }), []);
      kept.push(box.node);
      return draw(keep);
    }
    render(<Host />);
    expect(kept).toEqual([null, id('p')]);
  });

  it('SettingGrid hands on the new node when a name makes its view another element', () => {
    const ref = vi.fn();
    const { rerender } = render(<SettingGrid ref={ref} testID="p">{card('a')}</SettingGrid>);
    const before = id('p');
    rerender(<SettingGrid ref={ref} aria-label="g" testID="p">{card('a')}</SettingGrid>);
    expect(id('p')).not.toBe(before);
    expect(ref).toHaveBeenLastCalledWith(id('p'));
  });

  it('keeps the same node through open, saving and closed', async () => {
    const ref = vi.fn();
    const save = deferred();
    render(<SettingCard ref={ref} title="t" copy={COPY} onSave={() => save.promise} testID="p">{null}</SettingCard>);
    const node = id('p');
    await press('p-edit');
    await press('p-save');
    expect(id('p')).toHaveAttribute('aria-busy', 'true');
    await act(async () => save.resolve());
    expect(id('p-edit')).toBeInTheDocument();
    expect(id('p')).toBe(node);
    expect(ref.mock.calls).toEqual([[node]]);
  });
});
