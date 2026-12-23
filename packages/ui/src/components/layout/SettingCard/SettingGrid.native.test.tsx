/** Columns by the width the grid is given. jsdom lays nothing out, so the width a browser gives is stubbed. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text, TextInput, View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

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
  /** react-native-web reports a size a moment after its observer does. */
  const resize = async (width: number) => {
    wide(width);
    await act(async () => {
      observers.forEach((run) => run());
      // eslint-disable-next-line test-flakiness/no-unconditional-wait -- react-native-web measures in a timer, with no signal to wait on
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };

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
  /** As many cards as the component itself says, from its own state. */
  const Growing = () => {
    const [more, setMore] = React.useState(false);
    return (
      <>
        {card('a', <TextInput testID="draft" />)}
        {more ? card('b') : null}
        <Text testID="more" onPress={() => setMore(!more)}>mais</Text>
      </>
    );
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
    render(grid({ children: <Growing /> }));
    await press('a-edit');
    fireEvent.change(id('draft'), { target: { value: '45' } });
    const field = id('draft');
    expect([widths()[0], own('a')]).toEqual(['100%', '']);
    await press('more');
    expect([own('a'), own('b')]).toEqual(['100%', expect.stringMatching(/^322\.6/)]);
    await press('more');
    expect([widths()[0], own('a')]).toEqual(['100%', '']);
    expect(id('draft')).toBe(field);
    expect(field).toHaveValue('45');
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
