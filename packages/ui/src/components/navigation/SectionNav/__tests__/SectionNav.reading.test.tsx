/**
 * What a reader of the web bar can READ (FUT-8916): the words of a dimmed
 * control on the paper they are drawn on, and the last slot's count, whole
 * inside the bar. jsdom lays nothing out, so the room is asserted here and the
 * drawn edges in `SectionNav.test.stories.tsx`.
 */
import { createTheme, ThemeProvider, type Theme, type ThemeOptions } from '@mui/material/styles';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EN_US_SECTION_NAV_COPY } from '../../../../en-US.navigation';
import { blend, decomposeColor, getContrastRatio } from '../../../../tokens/color';
import { SectionNav } from '../SectionNav';
import { RaisedActionButton } from '../SectionNav.primary';
import type { SectionNavAction, SectionNavDestination, SectionNavProps } from '../SectionNav.types';

afterEach(cleanup);

// The reset MUI's CssBaseline puts on a page. Before any other rule: jsdom weighs rules by the order they came in.
const reset = document.createElement('style');
reset.textContent = '*, *::before, *::after { box-sizing: inherit; }';
document.head.append(reset);

const icon = <svg />;
const slot = (id: string, more: Partial<SectionNavDestination> = {}): SectionNavDestination => ({
  id,
  label: `Slot ${id}`,
  icon,
  onSelect: () => undefined,
  ...more,
});
const act = (more: Partial<SectionNavAction> = {}): SectionNavAction => ({ label: 'Pay all', icon, onSelect: () => undefined, ...more });

function show(props: Partial<SectionNavProps>, palette: ThemeOptions['palette'] = {}, least = 4.5): Theme {
  const theme = Object.assign(createTheme({ palette }), { contrast: { text: least } });
  render(
    <ThemeProvider theme={theme}>
      <SectionNav layout="bar" label="Bill" destinations={[]} copy={EN_US_SECTION_NAV_COPY} {...props} />
    </ThemeProvider>,
  );
  return theme;
}
const dest = (id: string): HTMLElement => screen.getByTestId(`section-nav-dest-${id}`);
/** jsdom answers `inherit` as it is written, so the ink is read off the element that states it. */
const inkOf = (text: string): string => {
  let element = screen.getByText(text);
  while (getComputedStyle(element).color === 'inherit' && element.parentElement) element = element.parentElement;
  return getComputedStyle(element).color;
};
const over = (ground: string, ink: string): string => blend(ground, ink, decomposeColor(ink).values[3] ?? 1);
const ratio = (ink: string, ground: string): number => getContrastRatio(over(ground, ink), ground);
/** The same colour, however it is written. */
const same = (ink: string, other: string): void => expect(decomposeColor(ink).values).toEqual(decomposeColor(other).values);

const THEMES = [
  ['light', 4.5],
  ['dark', 4.5],
  ['light', 7],
  ['dark', 7],
] as const;

describe.each(THEMES)('SectionNav dimmed words, %s at %s', (mode, least) => {
  it('hold the contrast the theme declares in a slot and under the raised button', () => {
    const { background } = show({ destinations: [slot('why', { dimmed: true })], primary: act({ dimmed: true }) }, { mode }, least).palette;
    expect(ratio(inkOf('Slot why'), background.paper)).toBeGreaterThanOrEqual(least);
    expect(ratio(inkOf('Pay all'), background.paper)).toBeGreaterThanOrEqual(least);
  });

  it('hold it in the rail, at rest and hovered', () => {
    const { background, action } = show(
      { layout: 'rail', destinations: [slot('why', { dimmed: true })], primary: act({ dimmed: true }) },
      { mode },
      least,
    ).palette;
    for (const words of ['Slot why', 'Pay all']) {
      expect(ratio(inkOf(words), background.paper)).toBeGreaterThanOrEqual(least);
      expect(ratio(inkOf(words), over(background.paper, action.hover))).toBeGreaterThanOrEqual(least);
    }
  });

  it.each(['disabled', 'loading'] as const)('leaves the theme’s own disabled ink while %s, dimmed or not', (state) => {
    const { text } = show(
      { destinations: [slot('off', { [state]: true }), slot('both', { [state]: true, dimmed: true })], primary: act({ [state]: true, dimmed: true }) },
      { mode },
      least,
    ).palette;
    for (const words of ['Slot off', 'Slot both', 'Pay all']) same(inkOf(words), text.disabled);
  });
});

describe('SectionNav dimmed words, a theme whose disabled ink already reads', () => {
  it('keep that ink as it is', () => {
    show({ destinations: [slot('why', { dimmed: true })], primary: act({ dimmed: true }) }, { text: { disabled: '#595959' } });
    same(inkOf('Slot why'), '#595959');
    same(inkOf('Pay all'), '#595959');
  });
});

describe('SectionNav bar: the last slot’s count', () => {
  const four = (badge?: SectionNavDestination['badge']) => [slot('a'), slot('b', { badge: 120 }), slot('c'), slot('d', { badge })];
  /** The px a slot keeps, out of the `calc(28px + 5.7rem)` it is written as. */
  const roomOf = (element: HTMLElement): number =>
    [...getComputedStyle(element).minWidth.matchAll(/([\d.]+)(px|rem)/g)].reduce((sum, [, size, unit]) => sum + Number(size) * (unit === 'rem' ? 16 : 1), 0);

  // Pill 50, plus the badge: 16 of sides and ring, plus the widest reading of 12px digits.
  it.each([
    [120, 90],
    [42, 81],
    [7, 73],
    ['!', 70],
  ] as const)('keeps the slot wide enough for %s', (badge, least) => {
    show({ destinations: four(badge), primary: act() });
    expect(roomOf(dest('d'))).toBeGreaterThanOrEqual(least);
    expect(roomOf(dest('d'))).toBeLessThan(least + 3);
    // Beside the raised button: a pill's width, 28px and 22, or an equal share of what is left.
    expect(getComputedStyle(dest('a')).minWidth).toMatch(/^min\(28px \+ 1\.375rem, \(100% - \(.*\)\) \/ 3\)$/);
  });

  it.each([undefined, 0])('asks for no room for a count of %s', (badge) => {
    show({ destinations: four(badge), primary: act() });
    for (const id of ['a', 'b', 'c', 'd']) expect(roomOf(dest(id))).toBe(0);
  });

  it('counts what the more slot rolls up, when that is the last one', () => {
    const entries = [{ id: 'x', label: 'X', icon, badge: 60, onSelect: vi.fn() }, { id: 'y', label: 'Y', icon, badge: 60, onSelect: vi.fn() }];
    show({ destinations: four(3), more: { label: 'More', icon, title: 'More', groups: [{ id: 'g', entries }] } });
    expect(roomOf(screen.getByTestId('section-nav-more'))).toBeGreaterThanOrEqual(90);
    expect(roomOf(dest('d'))).toBe(0);
  });

  it('lets the caption give way: one line, an ellipsis, never narrower than the button', () => {
    show({ destinations: four(120), primary: act({ label: 'Adicionar itens' }) });
    const caption = getComputedStyle(screen.getByText('Adicionar itens'));
    expect([caption.maxWidth, caption.overflow, caption.textOverflow, caption.whiteSpace]).toEqual(['100%', 'hidden', 'ellipsis', 'nowrap']);
    const button = screen.getByRole('button', { name: 'Adicionar itens' });
    const column = getComputedStyle(button.parentElement as HTMLElement);
    expect([column.flexShrink, column.flexGrow, column.boxSizing]).toEqual(['1', '0', 'border-box']);
    // The button and the 4px each side of it.
    expect(column.minWidth).toBe(`calc(8px + ${getComputedStyle(button).width})`);
  });

  it('squeezes no caption where no count asks for room', () => {
    show({ destinations: four(), primary: act() });
    expect(getComputedStyle(screen.getByRole('button', { name: 'Pay all' }).parentElement as HTMLElement).flexShrink).toBe('0');
  });

  it('changes nothing else in the bar: the names, and the tap on a dimmed slot', () => {
    const why = vi.fn();
    show({ destinations: [...four(), slot('why', { dimmed: true, badge: 120, onSelect: why })], primary: act({ label: 'Adicionar itens' }) });
    expect(within(dest('why')).getByText('99+')).toBeInTheDocument();
    expect(dest('why')).toHaveAccessibleName('120 pending Slot why');
    expect(screen.getAllByRole('button', { name: 'Adicionar itens' })).toHaveLength(1);
    fireEvent.click(dest('why'));
    expect(why).toHaveBeenCalledTimes(1);
  });
});

describe('the raised button on its own, in a row the host draws', () => {
  const alone = (compact = false): HTMLElement => {
    render(<RaisedActionButton label="Adicionar itens" icon={icon} onClick={() => undefined} captioned compact={compact} />);
    return screen.getByRole('button', { name: 'Adicionar itens' });
  };

  it('is never squeezed by a row that overflows: its caption stays whole', () => {
    expect(getComputedStyle(alone().parentElement as HTMLElement).flexShrink).toBe('0');
  });

  // The reset makes every box inherit its sizing: the button states its own, or its padding makes it an oval.
  it.each([false, true])('is a circle whatever box it is put in (compact %s)', (compact) => {
    const { boxSizing, width, height } = getComputedStyle(alone(compact));
    expect(boxSizing).toBe('border-box');
    expect(width).toBe(height);
  });
});
