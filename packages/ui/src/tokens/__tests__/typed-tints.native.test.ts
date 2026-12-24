/**
 * NO WASH READS LOWER BECAUSE THE SOLID FILL MOVED (FUT-8028), on React Native.
 *
 * Each `was` is the ratio the same pair read before the theme held its fills. The ground is
 * the wash the part paints, over a gradient Card (one flat colour here) or over the page.
 */
import { describe, expect, it } from 'vitest';

import { exactSeen } from './measure';
import { alertPalette, semanticSurface } from '../../components/data-display/Alert/Alert.metrics';
import { bannerSurface } from '../../components/data-display/Banner/Banner.native';
import { paintFor } from '../../components/form/Button/Button.native';
import { chipPaint } from '../../components/data-display/Chip/Chip.look.native';
import { labelBoxStyle, type LabelLook } from '../../components/form/Label/Label.styles.native';
import { rowStyle } from '../../components/form/PickerSheet/PickerSheet.look.native';
import { rowStyle as searchRow } from '../../components/form/SearchPalette/SearchPalette.look.native';
import { optionStyle } from '../../components/form/Select/Select.look.native';
import { togglePaint } from '../../components/form/Toggle/Toggle.look.native';
import { crumbInk, pressStateStyle } from '../../components/navigation/Breadcrumbs/Breadcrumbs.look.native';
import { rowStyle as navRow } from '../../components/navigation/NavigationMenu/NavigationMenu.look.native';
import { itemStyle } from '../../components/navigation/Pagination/Pagination.look.native';
import { tabsPaint } from '../../components/navigation/Tabs/Tabs.paint.native';
import { blockquoteStyle } from '../../components/typography/Blockquote/Blockquote.native';
import { gradientFace } from '../../components/utility/AnimatedIcon/AnimatedIcon.base';
import { alpha, darken, lighten } from '../color';
import { inkOn, rgbaValues } from '../hold-contrast';
import { roleAsText } from '../palette-role';
import { createUiTheme, type UiTheme } from '../theme';

const GREEN = '#0E9F6E';
const at = (mode: 'light' | 'dark', text: number, primary = '#6366F1'): UiTheme => createUiTheme({ mode, contrast: { text }, palette: { primary } });
const card = ({ palette }: UiTheme): string => palette.primary.declared?.main ?? palette.primary.main;
const seen = (ink: unknown, wash: unknown, ground: string): number => exactSeen(String(ink), inkOn(String(wash), ground));

describe('a wash on React Native is painted from the brand as typed', () => {
  it.each([
    ['green, light', at('light', 4.5, GREEN), 1.83],
    ['green at 7, dark', at('dark', 7, GREEN), 1.54],
  ])('a pressed ghost Button on a gradient Card, %s', (_name, theme, was) => {
    const { label, pressed, pressedInk } = paintFor(theme, 'ghost', 'primary', theme.palette.primary, false);
    expect(seen(pressedInk ?? (label as { color: string }).color, pressed.backgroundColor, card(theme))).toBeGreaterThanOrEqual(was - 0.005);
  });

  it('a soft Chip on a gradient Card, green, light', () => {
    const theme = at('light', 4.5, GREEN);
    const { container, label } = chipPaint(theme, 'soft', 'primary', false);
    expect(seen(label.color, container.backgroundColor, card(theme))).toBeGreaterThanOrEqual(1.825);
  });

  it('a pressed crumb on the page, a declared 7, light', () => {
    const look = { theme: at('light', 7), variant: 'default', size: 'md', narrow: false } as unknown as Parameters<typeof crumbInk>[0];
    const { backgroundColor } = pressStateStyle(look, { pressed: true, focused: false });
    expect(seen(crumbInk(look, false), backgroundColor, look.theme.palette.background.default)).toBeGreaterThanOrEqual(5.48);
  });
});

it.each(['light', 'dark'] as const)('a selected PickerSheet row is washed in the brand as typed, %s', (mode) => {
  const theme = at(mode, 7, GREEN);
  const ground = String(rowStyle(theme, { selected: true, active: false, pressed: false, depth: 0 }).backgroundColor);
  expect(rgbaValues(ground).slice(0, 3)).toEqual(rgbaValues(GREEN).slice(0, 3));
});

it.each(['light', 'dark'] as const)('a filled Label is washed in the brand as typed, %s', (mode) => {
  const look = { variant: 'filled', size: 'md', color: 'primary' } as LabelLook;
  const ground = String(labelBoxStyle(at(mode, 7, GREEN), look).backgroundColor);
  expect(rgbaValues(ground).slice(0, 3)).toEqual(rgbaValues(GREEN).slice(0, 3));
});

it.each([
  ['light', '#A7F3D0', 4.5],
  ['light', '#1E3A8A', 7],
  ['dark', '#1E3A8A', 4.5],
  ['dark', '#A7F3D0', 7],
] as const)('one ink reads on both ends of a gradient AnimatedIcon, %s %s at %s', (mode, primary, text) => {
  const { ink, fills } = gradientFace(at(mode, text, primary));
  for (const fill of fills) expect(exactSeen(ink, fill)).toBeGreaterThanOrEqual(text);
});

it.each(['light', 'dark'] as const)('a see-through filled Chip is painted solid, so its label reads on any ground, %s', (mode) => {
  const theme = at(mode, 7, 'rgba(21, 101, 192, 0.6)');
  const { container, pressed, label } = chipPaint(theme, 'filled', 'primary', false);
  for (const fill of [container.backgroundColor, pressed.backgroundColor]) {
    for (const ground of ['#000000', '#ffffff']) expect(seen(label.color, fill, ground)).toBeGreaterThanOrEqual(7);
  }
});

describe('a role that moved, written as text on a gradient Card', () => {
  it('muted text reads no lower than it did', () => {
    const theme = at('light', 4.5);
    expect(exactSeen(roleAsText(theme, theme.palette.secondary), card(theme))).toBeGreaterThanOrEqual(1.05);
  });

  it.each([
    ['light', 4.5, 1.071],
    ['dark', 7, 1.102],
  ] as const)('a selected Tab reads no lower while it is pressed, %s', (mode, text, was) => {
    const theme = at(mode, text);
    const paint = tabsPaint(theme, { variant: 'default', size: 'md', density: 'normal', color: 'primary', orientation: 'horizontal', scrollable: false, centered: false, viewportWidth: undefined });
    const on = { selected: true, disabled: false, pressed: true };
    expect(seen(paint.label(on).color, paint.tab(on).backgroundColor, card(theme))).toBeGreaterThanOrEqual(was - 0.005);
  });

  it('a role that did not move stays as typed', () => {
    const theme = at('light', 4.5, GREEN);
    const held = { ...theme.palette.primary, main: '#abcdef', declared: undefined };
    expect(roleAsText(theme, held)).toBe('#abcdef');
  });
});

const page = { selected: false, disabled: false, pressed: true };
const row = { active: true, pressed: false, focused: false, disabled: false };
const WASHES: [string, (theme: UiTheme) => { backgroundColor?: unknown }][] = [
  ['Blockquote default', (theme) => blockquoteStyle(theme, 'default', 'primary')],
  ['Blockquote bordered', (theme) => blockquoteStyle(theme, 'bordered', 'primary')],
  ['Pagination pressed', (theme) => itemStyle(theme, { variant: 'default', size: 'md', color: 'primary' }, page)],
  ['Pagination minimal pressed', (theme) => itemStyle(theme, { variant: 'minimal', size: 'md', color: 'primary' }, page)],
  ['NavigationMenu row', (theme) => navRow(theme, { variant: 'vertical', size: 'md' } as Parameters<typeof navRow>[1], row)],
  ['Select option', (theme) => optionStyle(theme, true, false)],
  ['SearchPalette row', (theme) => searchRow(theme, true)],
  ['Toggle soft', (theme) => togglePaint(theme, { variant: 'soft', color: 'primary', selected: true, pressed: false } as unknown as Parameters<typeof togglePaint>[1]).frame],
];

/** The floor is the ratio on the wash of the typed colour: what the wash was before the theme moved a brand. */
describe.each(['light', 'dark'] as const)('muted text on every wash at a declared 7, %s', (mode) => {
  it.each(WASHES)('%s reads no lower than on the wash of the colour as typed', (_name, washOf) => {
    for (const primary of ['#6366F1', '#0E9F6E', '#A112A1', '#D42B1F', '#D97706', '#64A1AE']) {
      const theme = at(mode, 7, primary);
      const { background, text } = theme.palette;
      const wash = String(washOf(theme).backgroundColor);
      const typed = alpha(primary, rgbaValues(wash)[3] ?? 1);
      for (const ground of [background.default, background.paper]) {
        expect(seen(text.secondary, wash, ground), primary).toBeGreaterThanOrEqual(Math.min(7, seen(text.secondary, typed, ground) - 0.02));
      }
      expect(rgbaValues(wash)).toEqual(rgbaValues(typed));
    }
  });
});

describe.each([
  ['a stock danger at 7, dark', createUiTheme({ mode: 'dark', contrast: { text: 7 } })],
  ['a seeded danger at 4.5', createUiTheme({ mode: 'light', contrast: { text: 4.5 }, palette: { danger: '#FF8A80' } })],
] as const)('the ground of an Alert and a Banner is mixed from the role as declared, %s', (_name, theme) => {
  it('danger', () => {
    const { main, declared } = theme.palette.danger;
    const typed = String(declared?.main);
    expect(rgbaValues(main)).not.toEqual(rgbaValues(typed));
    expect(semanticSurface(theme, alertPalette(theme, 'danger')).backgroundColor).toBe(theme.mode === 'dark' ? darken(typed, 0.8) : lighten(typed, 0.9));
    expect(bannerSurface(theme, 'critical', false).backgroundColor).toBe(alpha(typed, 0.1));
  });
});
