/** The cell each card gets. jsdom lays nothing out, so the grid keeps the columns it has before it is measured: `cardWidth`. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CardGridVariant } from './CardGrid.base';
import { CardGrid } from './CardGrid.native';
import { PT_BR_SETTING_CARD_COPY as COPY, PT_BR_SETTING_SWITCH_COPY as SWITCH_COPY } from '../../../pt-BR';
import { Card } from '../Card/Card.native';
import { SettingCard } from '../SettingCard/SettingCard.native';
import { SettingGrid } from '../SettingCard/SettingGrid.native';
import { SettingGroup } from '../SettingCard/SettingGroup.native';
import { SettingToggle } from '../SettingCard/SettingToggle.native';

let laidOut: Set<() => void>;
class Observer {
  constructor(private readonly told: (entries: unknown[]) => void) {}
  private readonly seen = new Set<Element>();
  private readonly run = (): void => this.told([...this.seen].map((target) => ({ target })));
  observe(target: Element): void {
    this.seen.add(target);
    laidOut.add(this.run);
  }
  unobserve(target: Element): void {
    this.seen.delete(target);
  }
  disconnect(): void {
    laidOut.delete(this.run);
  }
}
beforeEach(() => {
  laidOut = new Set();
  vi.stubGlobal('ResizeObserver', Observer);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
/** The width every box says it has, and the grid told of it. */
const layOut = (width: number): void => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
  act(() => laidOut.forEach((run) => run()));
};

const flip = { checked: true, onChange: vi.fn(), copy: SWITCH_COPY };
const card = (testID: string, children: React.ReactNode = null) => (
  <SettingCard key={testID} title={testID} copy={COPY} onSave={vi.fn()} testID={testID}>{children}</SettingCard>
);
const Family = () => (
  <>
    {card('card')}
    <SettingToggle title="toggle" {...flip} testID="toggle" />
    <SettingGroup title="group" {...flip} inactiveHint="Ative" testID="group">
      <SettingToggle title="inner" {...flip} testID="inner" />
    </SettingGroup>
    <SettingGrid testID="grid">{card('held')}</SettingGrid>
  </>
);
const FAMILY = ['card', 'toggle', 'group', 'grid'];

const draw = (children: React.ReactNode, variant?: CardGridVariant) =>
  render(<CardGrid cardWidth={130} variant={variant} gridTestId="cards">{children}</CardGrid>);
const id = (testId: string): HTMLElement => screen.getByTestId(testId);
const widths = (...ids: string[]): string[] => ids.map((each) => id(each).style.width);
const cells = (): HTMLElement[] => [...id('cards').firstElementChild!.children] as HTMLElement[];
const press = async (testId: string): Promise<void> => {
  await act(async () => void fireEvent.click(id(testId)));
};

describe('a component that draws several cards', () => {
  it.each(['fixed', 'fluid'] as const)('has a column for each of the settings pieces (%s)', (variant) => {
    draw([<Family key="f" />, card('last')], variant);
    expect(cells()).toHaveLength(2);
    expect(cells()[0]).toHaveStyle({ display: 'contents' });
    expect(cells()[1]).toHaveStyle({ width: '130px' });
    expect(widths(...FAMILY)).toEqual(FAMILY.map(() => '130px'));
    expect(widths('inner', 'held')).toEqual(['', '']);
  });

  it('gives an open card the row, as the web does, and keeps its draft as the cards change', async () => {
    const pair = (more: boolean) => (
      <CardGrid cardWidth={130} gridTestId="cards">
        <Pair more={more} />
      </CardGrid>
    );
    const Pair = ({ more }: { more: boolean }) => <>{card('a', <TextInput testID="draft" />)}{more ? card('b') : null}</>;
    const { rerender } = render(pair(true));
    await press('a-edit');
    expect(widths('a', 'b')).toEqual(['100%', '130px']);
    fireEvent.change(id('draft'), { target: { value: '45' } });
    rerender(pair(false));
    expect(widths('a')).toEqual(['']);
    expect(cells()[0]).toHaveStyle({ width: '100%' });
    expect(id('draft')).toHaveValue('45');
  });

  it('stacks them in one column beside anything that is not one of them', () => {
    const Mixed = () => <>{card('a')}{card('b')}<Text>Nota</Text></>;
    const Boxed = () => <View>{card('c')}{card('d')}</View>;
    draw([<Mixed key="m" />, <Boxed key="b" />]);
    for (const each of cells()) expect(each).toHaveStyle({ width: '130px' });
    expect(widths('a', 'b', 'c', 'd')).toEqual(['', '', '', '']);
  });

  it('keeps the row for an open card when one that a Card holds closes', async () => {
    const Mixed = () => <>{card('a')}<Card>{card('b')}</Card><Text>Nota</Text></>;
    draw(<Mixed />);
    for (const button of ['a-edit', 'b-edit', 'b-cancel']) await press(button);
    expect(cells()[0]).toHaveStyle({ width: '100%' });
    await press('a-cancel');
    expect(cells()[0]).toHaveStyle({ width: '130px' });
  });

  it('keeps one cell for it in the scroll row, as the web does', () => {
    draw(<Family />, 'scroll');
    expect(cells()).toHaveLength(1);
    // A browser's rail puts a box of its own around each cell, to settle on.
    expect(cells()[0]!.firstElementChild).toHaveStyle({ width: '130px' });
    expect(widths(...FAMILY)).toEqual(['', '', '', '']);
  });
});

describe('a card on its own', () => {
  // Two 130 columns in 358: `fixed` leaves 20.5 at each side of the row, `fluid` nothing.
  it.each([['fixed', '130px', '317px'], ['fluid', '171px', '358px']] as const)(
    'takes the row from the first column to the last while it is open (%s)',
    async (variant, column, row) => {
      draw([card('a'), card('b'), <Family key="f" />], variant);
      await press('a-edit');
      expect(widths('card')).toEqual(['130px']);
      layOut(358);
      await waitFor(() => expect(cells()[0]).toHaveStyle({ width: row }));
      expect(cells()[1]).toHaveStyle({ width: column });
      await press('card-edit');
      expect(widths('card', 'toggle')).toEqual([row, column]);
      await press('a-cancel');
      expect(cells()[0]).toHaveStyle({ width: column });
    },
  );

  it('keeps the only column of a box narrower than a card while it is open', async () => {
    draw([card('a')]);
    await press('a-edit');
    layOut(100);
    await waitFor(() => expect(cells()[0]).toHaveStyle({ width: '130px' }));
  });

  it.each([
    ['a Card', <Card key="c">{card('a')}</Card>],
    ['a SettingGrid', <SettingGrid key="s">{card('a')}</SettingGrid>],
    ['a CardGrid', <CardGrid key="g" cardWidth={90}>{card('a')}</CardGrid>],
  ])('leaves the column of %s that holds an open one, as the web does', async (_name, holder) => {
    draw([holder, <React.Fragment key="more"><Card testID="other">b</Card></React.Fragment>]);
    await press('a-edit');
    expect(cells().map(({ style }) => style.width)).toEqual(['130px', '130px']);
  });

  it('leaves the column of a Card that holds an open one among several', async () => {
    const Two = () => <><Card testID="one">{card('a')}</Card><Card testID="two">b</Card></>;
    draw(<Two />);
    await press('a-edit');
    expect(widths('one', 'two')).toEqual(['130px', '130px']);
  });

  it('keeps its column in the scroll row while it is open', async () => {
    draw([card('a'), card('b')], 'scroll');
    await press('a-edit');
    expect(cells().map((each) => (each.firstElementChild as HTMLElement).style.width)).toEqual(['130px', '130px']);
  });

  it.each(['fixed', 'fluid', 'scroll'] as const)('is as tall as its row, as each of the settings pieces is, and a plain Card is not (%s)', (variant) => {
    draw([
      card('card'),
      <SettingToggle key="toggle" title="toggle" {...flip} testID="toggle" />,
      <SettingGroup key="group" title="group" {...flip} inactiveHint="Ative" testID="group">{null}</SettingGroup>,
      <Card key="plain" testID="plain">plain</Card>,
    ], variant);
    for (const piece of ['card', 'toggle', 'group']) expect(id(piece)).toHaveStyle({ flexGrow: 1 });
    expect(id('plain')).not.toHaveStyle({ flexGrow: 1 });
  });

  it("fills the box a browser's scroll row puts around its cell, and a device, which has none, grows no cell", () => {
    draw(card('a'), 'scroll');
    expect(cells()[0]!.firstElementChild).toHaveStyle({ flexGrow: 1 });
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    render(<CardGrid cardWidth={130} variant="scroll">{card('b')}</CardGrid>);
    expect(id('b').parentElement).toHaveStyle({ width: '130px' });
    expect(id('b').parentElement).not.toHaveStyle({ flexGrow: 1 });
  });

  it('takes the row of its own grid and that of a SettingGrid around it while it is open', async () => {
    render(
      <SettingGrid testID="s">
        <CardGrid cardWidth={130} gridTestId="cards"><Family /></CardGrid>
        {card('z')}
      </SettingGrid>,
    );
    const outer = id('s-grid').firstElementChild as HTMLElement;
    layOut(1000);
    await press('card-edit');
    await waitFor(() => expect(outer.style.width).toBe('100%'));
    // Six 130 columns in 1000, 140 left over: 23.33 a column, half of it at each side.
    expect(parseFloat(id('card').style.width)).toBeCloseTo(1000 - 140 / 6, 3);
    expect(widths('toggle')).toEqual(['130px']);
  });

  it.each(['fixed', 'fluid'] as const)('fills the row of a card grid in a SettingGrid, by each of the settings pieces (%s)', (variant) => {
    const cards = [
      card('card'),
      <SettingToggle key="toggle" title="toggle" {...flip} testID="toggle" />,
      <SettingGroup key="group" title="group" {...flip} inactiveHint="Ative" testID="group">
        <SettingToggle title="inner" {...flip} testID="inner" />
      </SettingGroup>,
    ];
    render(
      <SettingGrid testID="s">
        <CardGrid cardWidth={130} variant={variant} gridTestId="cards">{cards}</CardGrid>
      </SettingGrid>,
    );
    for (const piece of ['card', 'toggle', 'group']) expect(id(piece)).toHaveStyle({ flexGrow: 1 });
    expect(id('inner')).not.toHaveStyle({ flexGrow: 1 });
  });

  it('keeps its column when its content is wider', () => {
    draw([card('a')]);
    expect(cells()[0]).toHaveStyle({ flexShrink: 0 });
  });
});
