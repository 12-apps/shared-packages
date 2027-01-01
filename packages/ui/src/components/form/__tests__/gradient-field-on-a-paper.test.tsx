/**
 * On a paper (a dialog, a card) the ring of a gradient field lies behind the paper, as it did before the field became a
 * stacking context, and the field is edged by its outline, which the floating label opens. Over the fill the ring would
 * run through the label. A drawer is a stacking context itself, so there the ring shows, as on the page (FUT-8240).
 */
import { type Theme, ThemeProvider, createTheme } from '@mui/material/styles';
import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { paintedOver, rgbaValues } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { disabledFieldTints } from '../../../tokens/disabled-field';
import { Box } from '../../layout/Box/Box';
import { clearStyles, FreshStyles } from '../../layout/Box/__tests__/FreshStyles';
import { wordsAsTyped } from '../../layout/Box/box-colors';
import { Card } from '../../layout/Card/Card';
import { Dialog } from '../../feedback/Dialog/Dialog';
import { Drawer } from '../../layout/Drawer/Drawer';
import { Input } from '../Input/Input';
import { disabledGround, FLOATING_LABEL, gradientStops, INPUT_GRADIENT } from '../Input/Input.metrics';
import { fieldTints } from '../Input/Input.styles';
import { MenuSelect } from '../Select/Select.menu';

import { drawnColor, drawnValue } from './drawn-color';

const themeOf = (mode: 'light' | 'dark', text = 4.5): Theme => {
  const contrast = { text };
  const brandPalette = solveBrandPalette({ primary: '#1B263B', secondary: '#0F766E', mode, contrast });
  return Object.assign(createTheme(muiThemeOptionsFrom({ ...createUiTheme({ brandPalette }), contrast })), { contrast });
};

const draw = (drawn: React.ReactElement) => render(drawn, { wrapper: FreshStyles });

type Field = 'Input' | 'Select';
const drawField = (field: Field, state = {}): React.ReactElement =>
  field === 'Input' ? (
    <Input variant="gradient" label="Name" defaultValue="Typed" {...state} />
  ) : (
    <MenuSelect variant="gradient" label="Name" options={[{ value: 'a', label: 'A' }]} value="a" onChange={() => undefined} {...state} />
  );
const onPaper = (paper: 'dialog' | 'card', field: React.ReactElement): React.ReactElement => (paper === 'dialog' ? <Dialog open>{field}</Dialog> : <Card>{field}</Card>);
const part = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`nothing matches ${selector}`);
  return found;
};
const root = (): HTMLElement => part('.MuiOutlinedInput-root');
const outline = (): string | undefined => drawnValue(part('.MuiOutlinedInput-notchedOutline'), 'border-style');

/** The label on the lowest of what it stands on: the paper, the field's tint, and the ring when the field lays it over them. */
function labelReads(theme: Theme, state: 'rest' | 'focused'): number {
  const { primary, background } = theme.palette;
  const ring = drawnValue(root(), 'isolation') === 'isolate' ? [state === 'focused' ? primary.dark : primary.main] : [];
  const ink = drawnColor(part('.MuiInputLabel-root'));
  return Math.min(...[background.paper, ...paintedOver(fieldTints(theme, 'gradient', state), [background.paper]), ...ring].map((ground) => exactSeen(ink, ground)));
}

const inABox = (field: React.ReactElement): React.ReactElement => <Box bg="success">{field}</Box>;

/** Each case starts on an empty page: a rule left by an earlier one is read again by every later one. */
afterEach(clearStyles);

/** The worker answers the runner between tests; without a turn of its own it is reported as hung. */
afterEach(() => new Promise((done) => setTimeout(done)));

describe.each<Field>(['Input', 'Select'])('a gradient %s on a paper', (field) => {
  const cases = (['dialog', 'card'] as const).flatMap((paper) => (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].map((text) => ({ paper, mode, text }))));

  it.each(cases)('keeps its floating label readable at rest, typed in and focused: $paper, $mode, $text', ({ paper, mode, text }) => {
    const theme = themeOf(mode, text);
    draw(<ThemeProvider theme={theme}>{onPaper(paper, drawField(field))}</ThemeProvider>);
    expect(labelReads(theme, 'rest'), 'typed in').toBeGreaterThanOrEqual(4.5);
    fireEvent.focusIn(part(field === 'Input' ? 'input' : '[role="combobox"]'));
    expect(root().classList).toContain('Mui-focused');
    expect(labelReads(theme, 'focused'), 'focused').toBeGreaterThanOrEqual(4.5);
  });

  it.each(cases)('keeps its label readable in error: $paper, $mode, $text', ({ paper, mode, text }) => {
    const theme = themeOf(mode, text);
    draw(<ThemeProvider theme={theme}>{onPaper(paper, drawField(field, { error: true }))}</ThemeProvider>);
    expect(Math.min(labelReads(theme, 'rest'), labelReads(theme, 'focused'))).toBeGreaterThanOrEqual(text - 0.005);
  });

  it.each(['dialog', 'card'] as const)('is edged by its outline, since the ring is unseen: %s', (paper) => {
    draw(<ThemeProvider theme={themeOf('dark')}>{onPaper(paper, drawField(field))}</ThemeProvider>);
    expect(outline()).toBe('solid');
  });

  it.each(cases)('has an outline that stands out from the paper, at rest and focused: $paper, $mode, $text', ({ paper, mode, text }) => {
    const theme = themeOf(mode, text);
    draw(<ThemeProvider theme={theme}>{onPaper(paper, drawField(field))}</ThemeProvider>);
    const edge = (): number => exactSeen(drawnColor(part('.MuiOutlinedInput-notchedOutline'), 'border-color'), theme.palette.background.paper);
    expect(edge(), 'at rest').toBeGreaterThanOrEqual(3);
    fireEvent.focusIn(part(field === 'Input' ? 'input' : '[role="combobox"]'));
    expect(edge(), 'focused').toBeGreaterThanOrEqual(3);
  });

  it('keeps its ring in a drawer, as on the page', () => {
    draw(
      <ThemeProvider theme={themeOf('light')}>
        <Drawer open onClose={() => undefined}>
          {drawField(field)}
        </Drawer>
      </ThemeProvider>,
    );
    expect(drawnValue(root(), 'isolation')).toBe('isolate');
  });
});

/** The rules of the field's own root for `part` of it that write `property`: nothing, `:hover`, `.Mui-focused`, `.Mui-focused::before`. */
const rulesOf = (part: string, property: string, holding = 'gradient'): CSSStyleRule[] =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => 'selectorText' in rule)
    .filter(({ selectorText: rule, style }) => /-root$/.test(rule.slice(0, rule.length - part.length)) && rule.endsWith(part) && style.getPropertyValue(property).includes(holding) && root().matches(rule.slice(0, rule.length - part.length)));
/** A state such as `:hover` weighs as much as a class. */
const weight = ({ selectorText }: CSSStyleRule): number => selectorText.match(/\.|:hover/g)?.length ?? 0;
const byWeight = (a: CSSStyleRule, b: CSSStyleRule): number => weight(a) - weight(b);
/** What the field writes there: the heaviest rule, the last of equals. */
const written = (part: string, property: string, holding?: string): string | undefined => rulesOf(part, property, holding).sort(byWeight).at(-1)?.style.getPropertyValue(property);
const levelsApart = (a: string, b: string): number => Math.max(...[0, 1, 2].map((i) => Math.abs((rgbaValues(a)[i] ?? 0) - (rgbaValues(b)[i] ?? 0))));
const colours = (gradient: string | undefined): string[] => gradient?.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}/gi) ?? [];

describe.each<Field>(['Input', 'Select'])('a gradient %s answers the pointer and the focus', (field) => {
  const places = { page: (drawn: React.ReactElement) => drawn, dialog: (drawn: React.ReactElement) => onPaper('dialog', drawn), drawer: (drawn: React.ReactElement) => <Drawer open onClose={() => undefined}>{drawn}</Drawer> };
  const cases = (['page', 'dialog', 'drawer'] as const).flatMap((place) => (['light', 'dark'] as const).map((mode) => ({ place, mode })));

  it.each(cases)('with a fill that deepens at each step, and a ring of a darker shade focused: $place, $mode', ({ place, mode }) => {
    const theme = themeOf(mode);
    draw(<ThemeProvider theme={theme}>{places[place](drawField(field))}</ThemeProvider>);
    const { paper } = theme.palette.background;
    const [rest, hover, focused] = [colours(written('', 'background')), colours(written(':hover', 'background-image')), colours(written('.Mui-focused', 'background-image'))].map((stops) => {
      expect(stops).toHaveLength(2);
      // On a paper the outline tells the state, and half a step of a dark colour is less than one level: there the shares are compared.
      return place === 'dialog' ? stops.map((stop) => rgbaValues(stop)[3] ?? 1) : paintedOver(stops, [paper]).map((stop) => levelsApart(stop, paper));
    });
    for (const stop of [0, 1]) {
      expect(hover?.[stop], 'under the pointer').toBeGreaterThan(rest?.[stop] ?? Infinity);
      expect(focused?.[stop], 'focused').toBeGreaterThan(hover?.[stop] ?? Infinity);
    }
    expect(colours(written('.Mui-focused::before', 'background'))).not.toEqual(colours(written('::before', 'background')));
    // On the page the fill also shows round the ring then; a paper has no ring to show it round.
    const box = place === 'dialog' ? 'padding-box' : 'border-box';
    expect([written(':hover', 'background-clip', 'box'), written('.Mui-focused', 'background-clip', 'box')]).toEqual([box, box]);
  });

  it('with a focused ring that stands out more on a dark page than its darker shade alone would', () => {
    const theme = themeOf('dark');
    draw(<ThemeProvider theme={theme}>{drawField(field)}</ThemeProvider>);
    const { primary, secondary, background } = theme.palette;
    const [fillFrom = '', fillTo = '', ringFrom = '', ringTo = ''] = colours(written('.Mui-focused::before', 'background'));
    for (const [fill, ring, shade] of [[fillFrom, ringFrom, primary.dark], [fillTo, ringTo, secondary.dark]] as const) {
      expect(rgbaValues(ring)).toEqual(rgbaValues(shade));
      expect(exactSeen(paintedOver([fill], [ring])[0] ?? '', background.default)).toBeGreaterThan(exactSeen(shade, background.default));
    }
  });

  it.each([
    { place: 'the page', mode: 'light' },
    { place: 'a filled Box', mode: 'light' },
    { place: 'a filled Box', mode: 'dark' },
  ] as const)('with a focused ring of its darker shade alone in $place, $mode', ({ place, mode }) => {
    draw(<ThemeProvider theme={themeOf(mode)}>{place === 'the page' ? drawField(field) : inABox(drawField(field))}</ThemeProvider>);
    const ring = written('.Mui-focused::before', 'background');
    expect(ring?.match(/linear-gradient/g)).toHaveLength(1);
    expect(colours(ring)).toHaveLength(2);
  });

  it.each(['light', 'dark'] as const)('and keeps its fill inside its border in a filled Box, which shows no ring: %s', (mode) => {
    draw(<ThemeProvider theme={themeOf(mode)}>{inABox(drawField(field))}</ThemeProvider>);
    for (const state of [':hover', '.Mui-focused']) {
      expect(rulesOf(state, 'background-image'), state).not.toEqual([]);
      expect(rulesOf(state, 'background-clip', 'border-box').map((rule) => rule.cssText), state).toEqual([]);
    }
  });

  it('but not while disabled', () => {
    draw(<ThemeProvider theme={themeOf('light')}>{drawField(field, { disabled: true })}</ThemeProvider>);
    expect(drawnValue(root(), 'background-clip')).toBe('padding-box');
  });

  it.each(['page', 'dialog'] as const)('and keeps the tint of a disabled field under the pointer: %s', (place) => {
    const theme = themeOf('light');
    draw(<ThemeProvider theme={theme}>{places[place](drawField(field, { disabled: true }))}</ThemeProvider>);
    const pointed = [':hover', '.Mui-disabled'].flatMap((state) => rulesOf(state, 'background-image')).sort(byWeight).at(-1);
    expect(pointed?.selectorText).toMatch(/\.Mui-disabled$/);
    const tints = disabledFieldTints(theme, disabledGround(theme, 'gradient'));
    expect(colours(pointed?.style.getPropertyValue('background-image')).map((stop) => rgbaValues(stop))).toEqual(tints.map((stop) => rgbaValues(stop)));
  });
});

it.each<Field>(['Input', 'Select'])('a disabled gradient %s inside a filled Box carries the tint of a disabled field', (field) => {
  const theme = themeOf('light');
  draw(<ThemeProvider theme={theme}><Box bg="success">{drawField(field, { disabled: true })}</Box></ThemeProvider>);
  const inside = wordsAsTyped(theme, theme.palette.success.main);
  const [disabled, rest] = [disabledFieldTints(inside, disabledGround(inside, 'gradient')), gradientStops(inside, 'rest')];
  expect(disabled).not.toEqual(rest);
  const drawn = colours(drawnValue(root(), 'background-image')).map((stop) => rgbaValues(stop));
  expect(drawn).toEqual(disabled.map((stop) => rgbaValues(stop)));
});

it('a disabled gradient Select on a paper keeps no outline', () => {
  draw(<ThemeProvider theme={themeOf('light')}>{onPaper('dialog', drawField('Select', { disabled: true }))}</ThemeProvider>);
  expect(outline()).toBe('none');
});

describe.each<Field>(['Input', 'Select'])('the lifted label of a gradient %s', (field) => {
  const ground = (): string[] => [drawnValue(document.querySelector('label') as Element, 'background-image')].flatMap(colours);
  const lifted = field === 'Input' ? { defaultValue: 'Typed' } : { placeholder: 'Choose' };

  it.each(['light', 'dark'] as const)('stands on the ground of its own field where the ring would cross it, on the page: %s', (mode) => {
    const theme = themeOf(mode);
    draw(<ThemeProvider theme={theme}>{drawField(field, lifted)}</ThemeProvider>);
    expect(ground()).toHaveLength(2);
    const [stop = '', under = ''] = ground();
    expect(under).toBe(paintedOver([theme.palette.background.paper], ['#fff'])[0]);
    const [seen = ''] = paintedOver([stop], [under]);
    const word = drawnValue(document.querySelector('label') as Element, 'color') ?? '';
    expect(exactSeen(word, seen)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([12, 14, 18])('covers the whole ring at a type scale of %i', (fontSize) => {
    const theme = createTheme(themeOf('light'), { typography: createTheme({ typography: { fontSize } }).typography });
    draw(<ThemeProvider theme={theme}>{drawField(field, lifted)}</ThemeProvider>);
    const lengths = (property: string): number[] =>
      Array.from(drawnValue(document.querySelector('label') as Element, property)?.matchAll(/-?[\d.]+(?=rem)/g) ?? [], Number);
    const [, lift = NaN] = lengths('transform');
    const [offset = NaN] = lengths('background-position');
    const [height = NaN] = lengths('background-size');
    const top = lift + offset * FLOATING_LABEL.scale;
    // The ring lies inside the transparent border of the field, so it runs from one border width to two.
    const border = Number.parseFloat(theme.typography.pxToRem(INPUT_GRADIENT.borderWidth));
    expect(top).toBeLessThan(border);
    expect(top + height * FLOATING_LABEL.scale).toBeGreaterThan(2 * border);
    // One strip and no more: repeated, it would lie behind the whole word.
    expect(drawnValue(document.querySelector('label') as Element, 'background-repeat')).toBe('no-repeat');
  });

  it('brings no ground on a paper, which hides the ring', () => {
    draw(<ThemeProvider theme={themeOf('light')}>{onPaper('dialog', drawField(field, lifted))}</ThemeProvider>);
    expect(ground()).toEqual([]);
  });

  it.each(['light', 'dark'] as const)('brings no ground in a filled Box, which shows no ring: %s', (mode) => {
    draw(<ThemeProvider theme={themeOf(mode)}>{inABox(drawField(field, lifted))}</ThemeProvider>);
    expect(part('label').classList).toContain('MuiInputLabel-shrink');
    expect(ground()).toEqual([]);
  });
});

it.each(['light', 'dark'] as const)('the lifted label of a floating gradient Input keeps the paper and the lift of its own, with no strip: %s', (mode) => {
  const theme = themeOf(mode);
  const { x, y } = FLOATING_LABEL.shrink;
  draw(<ThemeProvider theme={theme}>{drawField('Input', { floating: true })}</ThemeProvider>);
  expect(part('label').classList).toContain('MuiInputLabel-shrink');
  expect(rgbaValues(drawnColor(part('label'), 'background-color'))).toEqual(rgbaValues(theme.palette.background.paper));
  expect(drawnValue(part('label'), 'transform')).toBe(`translate(${theme.typography.pxToRem(x)}, ${theme.typography.pxToRem(y)}) scale(${FLOATING_LABEL.scale})`);
  expect(['background-image', 'background-size', 'background-position'].map((property) => drawnValue(part('label'), property))).toEqual([undefined, undefined, undefined]);
});

it('a disabled label brings no ground: its faded ink reads better on the ring', () => {
  draw(<ThemeProvider theme={themeOf('light')}>{drawField('Input', { disabled: true })}</ThemeProvider>);
  expect(drawnValue(part('label'), 'background-image')).toBeUndefined();
});

it.each<Field>(['Input', 'Select'])('the fill of a gradient %s deepens less on a paper, whose own colour can be lighter than the one of the theme', (field) => {
  const theme = themeOf('dark');
  const { paper } = theme.palette.background;
  const deepest = (drawn: React.ReactElement): number => {
    const { unmount } = draw(<ThemeProvider theme={theme}>{drawn}</ThemeProvider>);
    fireEvent.focusIn(part(field === 'Input' ? 'input' : '[role="combobox"]'));
    const stops = paintedOver(colours(drawnValue(root(), 'background-image')), [paper]);
    unmount();
    clearStyles();
    return Math.max(...stops.map((stop) => levelsApart(stop, paper)));
  };
  const [onCard, onThePage] = [deepest(onPaper('card', drawField(field))), deepest(drawField(field))];
  expect(onCard).toBeGreaterThan(0);
  expect(onCard).toBeLessThan(onThePage);
});
