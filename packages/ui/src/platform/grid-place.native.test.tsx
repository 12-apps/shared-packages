/**
 * What the host's own `style` does to one of several cards a component draws in
 * a native grid. A CSS grid keeps an item to its column whatever its style, so
 * every card here takes one column, its margins counted. jsdom lays nothing
 * out: a `CardGrid` keeps the columns it has before it is measured.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import type { ViewStyle } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CardGrid } from '../components/layout/CardGrid/CardGrid.native';
import { SettingCard } from '../components/layout/SettingCard/SettingCard.native';
import { SettingGrid } from '../components/layout/SettingCard/SettingGrid.native';
import { SettingGroup } from '../components/layout/SettingCard/SettingGroup.native';
import { SettingToggle } from '../components/layout/SettingCard/SettingToggle.native';
import { PT_BR_SETTING_CARD_COPY as COPY, PT_BR_SETTING_SWITCH_COPY as SWITCH_COPY } from '../pt-BR';

afterEach(() => vi.restoreAllMocks());

const flip = { checked: true, onChange: vi.fn(), copy: SWITCH_COPY };
type Draw = (testID: string, style?: ViewStyle) => React.JSX.Element;
const card: Draw = (testID, style) => (
  <SettingCard key={testID} title={testID} copy={COPY} onSave={vi.fn()} testID={testID} style={style}>{null}</SettingCard>
);
const PIECES: [string, Draw][] = [
  ['SettingCard', card],
  ['SettingToggle', (testID, style) => <SettingToggle key={testID} title={testID} {...flip} testID={testID} style={style} />],
  ['SettingGroup', (testID, style) => <SettingGroup key={testID} title={testID} {...flip} inactiveHint="Ative" testID={testID} style={style}>{null}</SettingGroup>],
  ['SettingGrid', (testID, style) => <SettingGrid key={testID} testID={testID} style={style}>{null}</SettingGrid>],
];
const One = ({ children }: { children: React.ReactNode }) => <>{children}</>;

const id = (testId: string): HTMLElement => screen.getByTestId(testId);
/** Left margin, width, right margin. */
const box = (testId: string): number[] => {
  const { marginLeft, width, marginRight } = id(testId).style;
  return [marginLeft, width, marginRight].map((each) => parseFloat(each) || 0);
};
const expectNoFlex = (testId: string): void => {
  const { flexGrow, flexShrink, flexBasis } = id(testId).style;
  expect([flexGrow, flexShrink, flexBasis]).toEqual(['', '', '']);
};

/** The host's style, then the left margin, width and right margin in a column of 200. */
const STYLES: [string, ViewStyle, number[]][] = [
  ['flex: 1', { flex: 1 }, [0, 200, 0]],
  ['flexGrow, flexShrink and flexBasis', { flexGrow: 1, flexShrink: 1, flexBasis: 0 }, [0, 200, 0]],
  ['flexBasis: auto beside flex', { flex: 1, flexBasis: 'auto' }, [0, 200, 0]],
  ['width: 100%', { width: '100%' }, [0, 200, 0]],
  ['width: 50%', { width: '50%' }, [0, 100, 100]],
  ['width: auto', { width: 'auto' }, [0, 200, 0]],
  ['minWidth: 100%', { minWidth: '100%', width: 40 }, [0, 200, 0]],
  ['maxWidth: 50%', { maxWidth: '50%' }, [0, 100, 100]],
  ['maxWidth in px', { maxWidth: 80 }, [0, 80, 120]],
  ['marginHorizontal', { marginHorizontal: 8 }, [8, 184, 8]],
  ['margin', { margin: 8 }, [8, 184, 8]],
  ['marginLeft over margin', { margin: 8, marginLeft: 20 }, [20, 172, 8]],
  ['marginStart and marginEnd', { marginStart: 10, marginEnd: 20 }, [10, 170, 20]],
  ['a percent margin', { marginLeft: '10%' }, [20, 180, 0]],
  ['width: 100% and margins', { width: '100%', marginHorizontal: 8 }, [8, 200, -8]],
  ['a fixed width', { width: 120 }, [0, 120, 80]],
  ['a fixed width, wider than the column', { width: 260 }, [0, 260, -60]],
  ['a fixed width in the middle', { width: 120, marginHorizontal: 'auto' }, [40, 120, 40]],
];

describe('the style of a host on one of several cards in a CardGrid', () => {
  it.each(STYLES)('keeps the card to its column: %s', (_name, style, expected) => {
    render(<CardGrid cardWidth={200}><One>{card('a', style)}{card('b')}</One></CardGrid>);
    expect(box('a')).toEqual(expected);
    expect(box('b')).toEqual([0, 200, 0]);
    expectNoFlex('a');
  });

  it.each(PIECES.flatMap(([name, draw]) => (['fixed', 'fluid'] as const).map((variant) => [name, variant, draw] as const)))(
    'holds for a %s (%s)',
    (_name, variant, draw) => {
      render(
        <CardGrid cardWidth={200} variant={variant}>
          <One>{draw('a', { flex: 1 })}{draw('b', { width: '100%' })}{draw('c', { marginHorizontal: 8 })}{draw('d', { width: 120 })}</One>
        </CardGrid>,
      );
      expect(['a', 'b', 'c', 'd'].map(box)).toEqual([[0, 200, 0], [0, 200, 0], [8, 184, 8], [0, 120, 80]]);
      expectNoFlex('a');
    },
  );

  it('leaves the rest of the style as it is', () => {
    render(<CardGrid cardWidth={200}><One>{card('a', { flex: 1, margin: 8, marginTop: 3, opacity: 0.5, alignSelf: 'center' })}{card('b')}</One></CardGrid>);
    expect(id('a')).toHaveStyle({ marginTop: '3px', marginBottom: '8px', opacity: '0.5', alignSelf: 'center' });
  });

  it.each(['alone', 'scroll'] as const)('is the host\'s own where the card has no column of its own (%s)', (where) => {
    const style: ViewStyle = { flex: 1, width: '100%', marginHorizontal: 8 };
    const others = where === 'scroll' ? card('b') : null;
    render(<>{card('out', style)}<CardGrid cardWidth={200} variant={where === 'scroll' ? 'scroll' : 'fixed'}><One>{card('a', style)}{others}</One></CardGrid></>);
    expect(id('a').className).toBe(id('out').className);
    expect(id('a').style.cssText).toBe(id('out').style.cssText);
  });
});

describe('the style of a host on one of several cards in a SettingGrid', () => {
  const grid = (width: number, cards: React.ReactNode) => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
    render(<SettingGrid><One>{cards}</One></SettingGrid>);
  };

  it('keeps the card to its column', () => {
    grid(1000, <>{card('plain')}{card('a', { flex: 1 })}{card('b', { width: '100%' })}{card('c', { marginHorizontal: 8 })}</>);
    const column = box('plain')[1]!;
    expect(column).toBeGreaterThan(300);
    expect(box('a')).toEqual([0, column, 0]);
    expect(box('b')).toEqual([0, column, 0]);
    expect(box('c')).toEqual([8, column - 16, 8]);
    expectNoFlex('a');
  });

  it('is of the row when there is one column', () => {
    grid(300, <>{card('plain')}{card('a', { flex: 1 })}{card('b', { width: '40%' })}{card('c', { marginHorizontal: 8 })}</>);
    expect(id('plain').style.width).toBe('100%');
    expect(id('a').style.width).toBe('100%');
    expectNoFlex('a');
    expect(box('b')).toEqual([0, 120, 180]);
    expect(box('c')).toEqual([8, 284, 8]);
  });

  it('is of the row for an open card, which takes it', async () => {
    grid(1000, <>{card('a', { flex: 1 })}{card('b', { width: '50%' })}{card('c', { marginHorizontal: 8 })}</>);
    for (const each of ['a', 'b', 'c']) await act(async () => void fireEvent.click(id(`${each}-edit`)));
    expect(id('a').style.width).toBe('100%');
    expectNoFlex('a');
    expect(box('b')).toEqual([0, 500, 500]);
    expect(box('c')).toEqual([8, 984, 8]);
  });
});
