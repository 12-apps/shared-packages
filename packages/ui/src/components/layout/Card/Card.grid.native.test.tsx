/**
 * The column a plain `Card` takes in a native grid. jsdom lays nothing out, so a
 * `CardGrid` keeps the columns it has before it is measured: `cardWidth`.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text, TextInput, View, type ViewStyle } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Card } from './Card.native';
import type { CardProps } from './Card.types.native';
import { PT_BR_SETTING_CARD_COPY as COPY } from '../../../pt-BR';
import type { CardGridVariant } from '../CardGrid/CardGrid.base';
import { CardGrid } from '../CardGrid/CardGrid.native';
import { SettingCard } from '../SettingCard/SettingCard.native';
import { SettingGrid } from '../SettingCard/SettingGrid.native';

afterEach(() => vi.restoreAllMocks());

const COLUMN = '130px';
const card = (testID: string, props: Partial<CardProps> = {}) => (
  <Card key={testID} testID={testID} {...props}>{props.children ?? testID}</Card>
);
const setting = (testID: string, children: React.ReactNode = null) => (
  <SettingCard key={testID} title={testID} copy={COPY} onSave={vi.fn()} testID={testID} closedPreview={children}>{null}</SettingCard>
);
const grid = (children: React.ReactNode, { variant, cardWidth = 130 }: { variant?: CardGridVariant; cardWidth?: number } = {}) => (
  <CardGrid cardWidth={cardWidth} variant={variant} gridTestId="cards">{children}</CardGrid>
);
/** One child of the grid, whatever it draws. */
const One = ({ children }: { children: React.ReactNode }) => <>{children}</>;

const id = (testId: string): HTMLElement => screen.getByTestId(testId);
const widths = (...ids: string[]): string[] => ids.map((each) => id(each).style.width);
/** Left margin, width, right margin. */
const box = (testId: string): number[] => {
  const { marginLeft, width, marginRight } = id(testId).style;
  return [marginLeft, width, marginRight].map((each) => parseFloat(each) || 0);
};
const firstCell = (): Element => id('cards').firstElementChild!.firstElementChild!;
const looks = (testId: string): string => `${id(testId).className} | ${id(testId).style.cssText}`;

describe('a component that draws several cards in a CardGrid (native)', () => {
  it.each(['fixed', 'fluid'] as const)('has a column for each (%s)', (variant) => {
    render(grid(<One>{card('a')}{card('b')}{card('c')}</One>, { variant }));
    expect(firstCell()).toHaveStyle({ display: 'contents' });
    expect(widths('a', 'b', 'c')).toEqual([COLUMN, COLUMN, COLUMN]);
  });

  it.each(['fixed', 'fluid'] as const)('has a column for each among setting cards (%s)', (variant) => {
    render(grid(<One>{card('a')}{setting('s')}{card('b')}</One>, { variant }));
    expect(widths('a', 's', 'b')).toEqual([COLUMN, COLUMN, COLUMN]);
  });

  it.each<[string, Partial<CardProps>]>([
    ['pressable', { onPress: vi.fn() }],
    ['loading', { loading: true }],
    ['loading and pressable', { loading: true, onPress: vi.fn() }],
    ['accent', { accent: 'warning' }],
  ])('has a column for each %s one', (_kind, props) => {
    render(grid(<One>{card('a', props)}{card('b', props)}</One>));
    expect(widths('a', 'b')).toEqual([COLUMN, COLUMN]);
  });

  it('lets the style of the host win', () => {
    render(grid(<One>{card('a', { style: { width: 50 } })}{card('b', { style: { width: 60 }, onPress: vi.fn() })}{card('c')}</One>));
    expect(widths('a', 'b', 'c')).toEqual(['50px', '60px', COLUMN]);
  });

  describe.each<[string, Partial<CardProps>]>([
    ['plain', {}],
    ['pressable', { onPress: vi.fn() }],
    ['loading', { loading: true }],
  ])('keeps a %s one with a style of its own to its column', (_kind, props) => {
    it.each<[string, ViewStyle, number[]]>([
      ['flex', { flex: 1 }, [0, 130, 0]],
      ['flexGrow, flexShrink and flexBasis', { flexGrow: 1, flexShrink: 1, flexBasis: 0 }, [0, 130, 0]],
      ['width: 100%', { width: '100%' }, [0, 130, 0]],
      ['width: 50%', { width: '50%' }, [0, 65, 65]],
      ['minWidth: 100%', { width: 40, minWidth: '100%' }, [0, 130, 0]],
      ['maxWidth: 50%', { maxWidth: '50%' }, [0, 65, 65]],
      ['marginHorizontal', { marginHorizontal: 8 }, [8, 114, 8]],
      ['a fixed width', { width: 50 }, [0, 50, 80]],
    ])('%s', (_name, style, expected) => {
      render(<>{(['fixed', 'fluid'] as const).map((variant) => (
        <CardGrid key={variant} cardWidth={130} variant={variant}><One>{card(`${variant}-a`, { ...props, style })}{card(`${variant}-b`, props)}</One></CardGrid>
      ))}</>);
      expect(['fixed-a', 'fluid-a'].map(box)).toEqual([expected, expected]);
      expect(widths('fixed-b', 'fluid-b')).toEqual([COLUMN, COLUMN]);
      const { flexGrow, flexShrink, flexBasis } = id('fixed-a').style;
      expect([flexGrow, flexShrink, flexBasis]).toEqual(['', '', '']);
    });
  });

  it('leaves the style as it is on a card with no column of its own', () => {
    const style: ViewStyle = { flex: 1, width: '100%', marginHorizontal: 8 };
    render(<>{card('out', { style })}{grid(card('in', { style }))}</>);
    render(<CardGrid cardWidth={130} variant="scroll"><One>{card('scroll', { style })}{card('b')}</One></CardGrid>);
    expect([looks('in'), looks('scroll')]).toEqual([looks('out'), looks('out')]);
  });

  it('keeps what is typed in one as another comes and goes and the columns change', () => {
    const first = card('a', { children: <TextInput testID="field" /> });
    const draw = (more: boolean, cardWidth: number) => grid(<One>{first}{more ? card('b') : null}</One>, { cardWidth });
    const { rerender } = render(draw(false, 130));
    const field = id('field');
    fireEvent.change(field, { target: { value: '45' } });
    expect(widths('a')).toEqual(['']);
    rerender(draw(true, 130));
    expect(widths('a', 'b')).toEqual([COLUMN, COLUMN]);
    rerender(draw(true, 200));
    expect(widths('a', 'b')).toEqual(['200px', '200px']);
    rerender(draw(false, 200));
    expect(widths('a')).toEqual(['']);
    expect(id('field')).toBe(field);
    expect(field).toHaveValue('45');
  });

  it('stacks them in one column beside a view of the host', () => {
    render(grid(<One>{card('a')}{card('b')}<View><Text>Nota</Text></View></One>));
    expect(firstCell()).toHaveStyle({ width: COLUMN });
    expect(widths('a', 'b')).toEqual(['', '']);
  });

  it('gives no column to what a card holds', () => {
    render(
      grid(<One>
        {card('a', { children: [card('in-card'), setting('setting-in-card')] })}
        {setting('s', card('in-setting'))}
      </One>),
    );
    expect(widths('a', 's')).toEqual([COLUMN, COLUMN]);
    expect(widths('in-card', 'setting-in-card', 'in-setting')).toEqual(['', '', '']);
  });

  it('keeps one cell for all of them in the scroll row, as the web does', () => {
    render(grid(<One>{card('a')}{card('b')}</One>, { variant: 'scroll' }));
    expect(widths('a', 'b')).toEqual(['', '']);
  });

  it('gives each a column of a SettingGrid too', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1000);
    render(<SettingGrid testID="s"><One>{card('a')}{setting('b')}</One></SettingGrid>);
    act(() => window.dispatchEvent(new Event('resize')));
    expect(widths('a', 'b')).toEqual([expect.stringMatching(/^322\.6/), expect.stringMatching(/^322\.6/)]);
  });

  it('has the row of a SettingGrid while a setting card in it is open', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1000);
    render(<SettingGrid><One>{card('a', { style: { flex: 1 }, children: setting('s') })}{card('b')}</One></SettingGrid>);
    expect(widths('a', 'b')).toEqual([expect.stringMatching(/^322\.6/), expect.stringMatching(/^322\.6/)]);
    await act(async () => void fireEvent.click(id('s-edit')));
    expect(widths('a', 'b')).toEqual(['100%', expect.stringMatching(/^322\.6/)]);
  });
});

describe('a setting card that a Card holds in a SettingGrid (native)', () => {
  const held = setting('held');
  it.each<[string, React.ReactNode]>([
    ['with a minHeight', card('a', { style: { minHeight: 320 }, children: held })],
    ['that grows beside a taller one', [card('a', { style: { flexGrow: 1 }, children: held }), card('b')]],
    ['that is pressable', card('a', { onPress: vi.fn(), children: held })],
    ['among several of one component', <One key="one">{card('a', { children: held })}{card('b')}</One>],
    ['in a Card', card('a', { children: card('inner', { children: held }) })],
    ['in a Card, among several', <One key="one">{card('a', { children: card('inner', { children: held }) })}{card('b')}</One>],
  ])('fills the Card %s, and takes no column of its own', (_name, cards) => {
    render(<SettingGrid>{cards}</SettingGrid>);
    expect(id('held')).toHaveStyle({ flexGrow: 1 });
    expect(widths('held')).toEqual(['']);
  });

  it('is at its own height in a Card that a setting card holds', () => {
    render(<SettingGrid>{setting('s', card('a', { children: held }))}</SettingGrid>);
    expect(id('held')).not.toHaveStyle({ flexGrow: 1 });
  });
});

describe('a card on its own (native)', () => {
  it.each<[string, Partial<CardProps>]>([
    ['plain', {}],
    ['pressable', { onPress: vi.fn() }],
  ])('looks the same out of a grid, in a CardGrid and in a SettingGrid (%s)', (_kind, props) => {
    render(<>{card('out', props)}{grid(card('in', props))}<SettingGrid>{card('set', props)}</SettingGrid></>);
    expect([looks('in'), looks('set')]).toEqual([looks('out'), looks('out')]);
    expect(id('out')).not.toHaveStyle({ flexGrow: 1 });
  });

  it('is filled by a setting card in it in a CardGrid, and does not fill its own cell', () => {
    render(grid(card('a', { children: setting('held') })));
    expect(id('held')).toHaveStyle({ flexGrow: 1 });
    expect(id('a')).not.toHaveStyle({ flexGrow: 1 });
  });

  it.each<[string, Partial<CardProps>]>([
    ['plain', {}],
    ['pressable', { onPress: vi.fn() }],
  ])('gives its node to the ref of the host once, object or function (%s)', (_kind, props) => {
    const object = React.createRef<View>();
    const told = vi.fn((_node: View | null): void => undefined);
    const draw = () => <>{card('a', props)}<Card ref={object} testID="b" {...props}>b</Card><Card ref={told} testID="c" {...props}>c</Card></>;
    const { rerender, unmount } = render(grid(<One>{draw()}</One>));
    rerender(grid(<One>{draw()}</One>, { cardWidth: 200 }));
    expect(object.current).toBe(id('b'));
    expect(told.mock.calls).toEqual([[id('c')]]);
    unmount();
    expect(object.current).toBeNull();
    expect(told.mock.lastCall).toEqual([null]);
  });
});
