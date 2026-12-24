/** The cell each card gets. jsdom lays nothing out, so the grid keeps the columns it has before it is measured: `cardWidth`. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text, TextInput, View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { CardGridVariant } from './CardGrid.base';
import { CardGrid } from './CardGrid.native';
import { PT_BR_SETTING_CARD_COPY as COPY, PT_BR_SETTING_SWITCH_COPY as SWITCH_COPY } from '../../../pt-BR';
import { SettingCard } from '../SettingCard/SettingCard.native';
import { SettingGrid } from '../SettingCard/SettingGrid.native';
import { SettingGroup } from '../SettingCard/SettingGroup.native';
import { SettingToggle } from '../SettingCard/SettingToggle.native';

afterEach(() => vi.restoreAllMocks());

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

  it('leaves an open card in its own column, as the web does, and keeps its draft as the cards change', async () => {
    const pair = (more: boolean) => (
      <CardGrid cardWidth={130} gridTestId="cards">
        <Pair more={more} />
      </CardGrid>
    );
    const Pair = ({ more }: { more: boolean }) => <>{card('a', <TextInput testID="draft" />)}{more ? card('b') : null}</>;
    const { rerender } = render(pair(true));
    await press('a-edit');
    expect(widths('a', 'b')).toEqual(['130px', '130px']);
    fireEvent.change(id('draft'), { target: { value: '45' } });
    rerender(pair(false));
    expect(widths('a')).toEqual(['']);
    expect(cells()[0]).toHaveStyle({ width: '130px' });
    expect(id('draft')).toHaveValue('45');
  });

  it('stacks them in one column beside anything that is not one of them', () => {
    const Mixed = () => <>{card('a')}{card('b')}<Text>Nota</Text></>;
    const Boxed = () => <View>{card('c')}{card('d')}</View>;
    draw([<Mixed key="m" />, <Boxed key="b" />]);
    for (const each of cells()) expect(each).toHaveStyle({ width: '130px' });
    expect(widths('a', 'b', 'c', 'd')).toEqual(['', '', '', '']);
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
  it('sits in its cell without filling it', async () => {
    draw([card('a'), card('b')]);
    await press('a-edit');
    expect(cells().map(({ style }) => style.width)).toEqual(['130px', '130px']);
    expect(id('a')).not.toHaveStyle({ flexGrow: 1 });
  });

  it('still gives the row of a SettingGrid around the card grid to an open one', async () => {
    render(
      <SettingGrid testID="s">
        <CardGrid cardWidth={130} gridTestId="cards"><Family /></CardGrid>
        {card('z')}
      </SettingGrid>,
    );
    const outer = id('s-grid').firstElementChild as HTMLElement;
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1000);
    act(() => window.dispatchEvent(new Event('resize')));
    await press('card-edit');
    expect(outer.style.width).toBe('100%');
    expect(widths('card')).toEqual(['130px']);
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
