/** EVERY WORD AND EDGE OF A WEB BUTTON READS AT THE NUMBER THE THEME DECLARES (FUT-8231), in every variant, colour, state and place. */
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider, useTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { resolveContrast } from '../../../tokens/contrast.core';
import { declaredPair } from '../../../tokens/declared-role';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box';
import { Card } from '../../layout/Card';
import { BRAND_GRADIENTS, COLORS, DECLARED, type Drawn, type Ends, endsLost, endsOn, groundsIn, lostIn, type Place, PLACES, VARIANTS } from './__tests__/Button.contrast.cases';
import { readingsAcross } from './__tests__/Button.disabled.cases';
import { focusRippleFor } from './Button.focus';
import { buttonGroundStyles } from './Button.ground.styles';
import { buttonProgressStyles } from './Button.progress';
import { buttonVariantStyles, getColorFromTheme } from './Button.styles';
import { offStyles } from './Button.variants';

afterEach(cleanup);

const IN: Record<Place, (inside: React.ReactElement) => React.ReactElement> = {
  page: (inside) => inside,
  'primary Box': (inside) => <Box bg="primary">{inside}</Box>,
  'danger Box': (inside) => <Box bg="danger">{inside}</Box>,
  'inverse Box': (inside) => <Box bg="inverse">{inside}</Box>,
  'soft-danger Box': (inside) => <Box bg="soft-danger">{inside}</Box>,
  'selected Box': (inside) => <Box bg="selected">{inside}</Box>,
  'gradient Card': (inside) => <Card variant="gradient">{inside}</Card>,
};

/** The theme a button reads in `place`. */
const themeIn = (place: Place, theme: UiTheme): Theme => {
  const seen: Theme[] = [];
  const Reader = (): null => {
    seen.push(useTheme());
    return null;
  };
  render(<ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>{IN[place](<Reader />)}</ThemeProvider>);
  return seen.at(-1)!;
};

const COLOUR = /rgba?\([^)]*\)|#[\da-f]{3,8}/giu;
const coloursOf = (...written: unknown[]): string[] => written.flatMap((value) => (typeof value === 'string' ? (value.match(COLOUR) ?? []) : []));

const STATES = { rest: undefined, hovered: '&:hover', active: '&.active' } as const;

/** What a variant draws in each state: its word on its fill, and its border on the ground and on that fill. */
const drawnBy = (styles: CSSObject): Drawn[] =>
  (Object.keys(STATES) as (keyof typeof STATES)[]).flatMap((state): Drawn[] => {
    const own = STATES[state] ? (styles[STATES[state]] as CSSObject | undefined) : styles;
    if (!own) return [];
    const over = { ...styles, ...own };
    const fills = coloursOf(over.background, over.backgroundColor);
    const edge = [...coloursOf(over.borderColor), ...coloursOf(styles.border)][0];
    return [
      { state, part: 'word', ink: String(over.color), fills },
      ...(edge ? [[], ...(fills.length > 0 ? [fills] : [])].map((under): Drawn => ({ state, part: 'edge', ink: edge, fills: under })) : []),
    ];
  });

/** The styles of `variant` in `place`. A tinted `Box` says nothing to what stands in it: the button is told that ground (`ground`, FUT-7256). */
const stylesIn = (place: Place, theme: Theme, variant: string, color: string): CSSObject => {
  const palette = getColorFromTheme(theme, color);
  const own = buttonVariantStyles(theme, variant, palette, color);
  if (place !== 'soft-danger Box') return own;
  const told = buttonGroundStyles(theme, variant, palette, color, 'soft-danger');
  return { ...own, ...told, ...(told['@media (hover: hover)'] as CSSObject | undefined) };
};

describe.each(DECLARED)('a web Button where the theme declares $declared', ({ cases }) => {
  it.each(cases.flatMap(({ name, theme }) => PLACES.map((place) => ({ name, theme, place }))))('reads in $name, $place', ({ name, theme, place }) => {
    const here = themeIn(place, theme);
    const grounds = groundsIn(place, theme, [theme.palette.primary.main, theme.palette.secondary.main]);
    const lost = VARIANTS.flatMap((variant) => COLORS.flatMap((color) =>
      lostIn(`web | ${name} | ${place} | ${variant} ${color}`, theme, drawnBy(stylesIn(place, here, variant, color)), grounds)));
    expect(lost).toEqual([]);
  });
});

describe('a glass button beside an outlined one', () => {
  const cases = DECLARED.flatMap(({ declared, cases }) => cases.map(({ name, theme }) => ({ name: `${name} at ${declared}`, theme })));
  const ratio = (ink: unknown, ground: string): number => readingsAcross(String(ink), [], [ground]).low;

  // It asked its own paper for the number, and wrote a paler word than the outline: on a tint of the page (`soft-danger`) that read 4.26.
  it.each(cases)('writes no paler word than it in $name', ({ theme }) => {
    const mui = createTheme(muiThemeOptionsFrom(theme));
    const paler = COLORS.filter((color) => color !== 'neutral').flatMap((color) => {
      const [glass, outline] = ['glass', 'outline'].map((variant) => buttonVariantStyles(mui, variant, getColorFromTheme(mui, color), color).color);
      const { paper } = theme.palette.background;
      return ratio(glass, paper) < ratio(outline, paper) - 0.01 ? [`${color} ${String(glass)} beside ${String(outline)}`] : [];
    });
    expect(paler).toEqual([]);
  });
});

describe('a glass button on a fill', () => {
  // What the browser painted under it by night, its blur carrying in the shadows of the buttons beside it: the word read 4.44, 4.23 and 4.17 there.
  const PAINTED = { rest: '#757fe0', hovered: '#6770c2', pressed: '#717bd7' };
  it.each(Object.entries(PAINTED))('reads as the browser paints it, %s', (state, ground) => {
    const theme = createUiTheme({ mode: 'dark' });
    const here = themeIn('primary Box', theme);
    const low = COLORS.flatMap((color) => {
      const styles = buttonVariantStyles(here, 'glass', getColorFromTheme(here, color), color);
      const { color: ink } = state === 'hovered' ? (styles['&:hover'] as CSSObject) : styles;
      const { low: ratio } = readingsAcross(String(ink), [], [ground]);
      return ratio < 4.5 ? [`${color} ${ratio.toFixed(2)}`] : [];
    });
    expect(low).toEqual([]);
  });
});

describe('a solid signal whose fill a stricter number moves', () => {
  const at = DECLARED.flatMap(({ declared, cases }) => cases.map(({ name, theme }) => ({ name, theme, declared })));
  const outlined = (styles: CSSObject): string | undefined => coloursOf(styles.outline)[0];

  /** What shows its end at rest and hovered: a line written at rest stays under the pointer unless the hover writes its own. */
  const endsOf = (styles: CSSObject): { at: string; marks: Ends }[] => {
    const hover = { ...styles, ...(styles['&:hover'] as CSSObject) };
    return [['rest', styles], ['hovered', hover]].map(([state, look]) => ({ at: state as string, marks: [String((look as CSSObject).backgroundColor), outlined(look as CSSObject)] }));
  };

  it.each(at.flatMap((each) => PLACES.map((place) => ({ ...each, place }))))('still shows where it ends in $name at $declared, $place', ({ theme, declared, place }) => {
    const here = themeIn(place, theme);
    const plain = themeIn(place, { ...theme, contrast: {} });
    const grounds = endsOn(place, theme, [theme.palette.primary.main, theme.palette.secondary.main]);
    const lost = COLORS.flatMap((color) => {
      const [now, before] = [here, plain].map((mui) => endsOf(buttonVariantStyles(mui, 'solid', getColorFromTheme(mui, color), color))) as [ReturnType<typeof endsOf>, ReturnType<typeof endsOf>];
      return now.flatMap(({ at: state, marks }, index) =>
        declared === 4.5 ? (marks[1] ? [`${color} drew a line ${state}`] : []) : endsLost(theme, marks, before[index]!.marks, grounds).map((each) => `${color} ${state} ${each}`));
    });
    expect(lost).toEqual([]);
  });

  it('draws no line, and the stops the default number holds, while it is off', () => {
    for (const mode of ['light', 'dark'] as const) {
      const [strict, plain] = [{ text: 7 }, {}].map((contrast) => createTheme(muiThemeOptionsFrom({ ...createUiTheme({ mode }), contrast })));
      for (const color of COLORS) {
        expect(offStyles(strict!, 'solid', getColorFromTheme(strict!, color), color).outline).toBe('none');
        expect(offStyles(strict!, 'gradient', getColorFromTheme(strict!, color), color).backgroundImage).toBe(buttonVariantStyles(plain!, 'gradient', getColorFromTheme(plain!, color), color).background);
      }
    }
  });
});

describe('the colours a store types as its brand', () => {
  it('keep the label of a gradient that is off, whatever number a word has', () => {
    const brand = { primary: '#f59e0b', secondary: '#c9862b' };
    const [strict, plain] = [{ text: 7 }, {}].map((contrast) => createTheme(muiThemeOptionsFrom({ ...createUiTheme({ palette: brand }), contrast })));
    const [now, before] = [strict!, plain!].map((theme) => {
      const palette = { ...getColorFromTheme(theme, 'primary'), contrastText: '#1f1f1f' };
      return { on: buttonVariantStyles(theme, 'gradient', palette, 'primary').color, off: offStyles(theme, 'gradient', palette, 'primary').color };
    });
    expect(now!.on).not.toBe(before!.on);
    expect(now!.off).toBe(before!.off);
  });

  // A declared 7 moved them: #6366F1 to rgb(142, 144, 244) in a gradient and to rgb(138, 140, 244) in a bar, beside a solid that kept it.
  it.each(BRAND_GRADIENTS)('run in a gradient as they do at the default number: $name', ({ theme: ui, color, stops, reads }) => {
    const theme = createTheme(muiThemeOptionsFrom(ui));
    const palette = getColorFromTheme(theme, color);
    const look = buttonVariantStyles(theme, 'gradient', palette, color);
    expect(coloursOf(look.background)).toEqual(stops);
    expect(coloursOf(offStyles(theme, 'gradient', palette, color).backgroundImage), 'off').toEqual(stops);
    expect(readingsAcross(String(look.color), [], stops).low).toBeGreaterThanOrEqual(reads);
  });

  const at = DECLARED.flatMap(({ declared, cases }) => cases.map(({ name, theme }) => ({ name, theme: createTheme(muiThemeOptionsFrom(theme)), declared })));

  it.each(at)('are the track of a bar, under the label of the solid, in $name at $declared', ({ theme }) => {
    for (const color of ['primary', 'secondary'] as const) {
      const palette = getColorFromTheme(theme, color);
      const bar = buttonProgressStyles(theme, palette, color)['&&'] as CSSObject;
      const { color: ink } = buttonVariantStyles(theme, 'solid', palette, color);
      expect({ track: bar.backgroundColor, ink: bar.color, line: bar.outline }, color).toEqual({ track: declaredPair(theme.palette[color]).main, ink, line: 'none' });
    }
  });
});

describe('a web button drawn as a bar', () => {
  const trackOf = (here: Theme, color: string): [string, string | undefined] => {
    const look = buttonProgressStyles(here, getColorFromTheme(here, color), color)['&&'] as CSSObject;
    return [String(look.backgroundColor), coloursOf(look.outline)[0]];
  };
  const at = DECLARED.flatMap(({ declared, cases }) => cases.map(({ name, theme }) => ({ name, theme, declared })));

  it.each(at.flatMap((each) => PLACES.map((place) => ({ ...each, place }))))('still shows where it ends in $name at $declared, $place', ({ theme, declared, place }) => {
    const grounds = groundsIn(place, theme, [theme.palette.primary.main, theme.palette.secondary.main]);
    const seen = ([fill, line]: [string, string | undefined]): number => Math.max(...[fill, line].map((ink) => (ink ? readingsAcross(ink, [], grounds).low : 0)));
    const lost = COLORS.flatMap((color) => {
      const [now, before] = [theme, { ...theme, contrast: {} }].map((own) => trackOf(themeIn(place, own), color)) as [[string, string | undefined], [string, string | undefined]];
      if (declared === 4.5) return now[1] ? [`${color} drew a line`] : [];
      const [is, was] = [seen(now), seen(before)];
      return is < resolveContrast(theme.contrast).nonText && is < was - 0.01 ? [`${color} ${was.toFixed(2)} > ${is.toFixed(2)}`] : [];
    });
    expect(lost).toEqual([]);
  });

  // The stops of a gradient one stood over the track, under a label chosen for the track: white on orange read 2.88.
  it('lays its track over the stops of a gradient one', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({})));
    expect(buttonProgressStyles(theme, getColorFromTheme(theme, 'warning'), 'warning')['&&']).toMatchObject({ backgroundImage: 'none' });
  });

  // A gradient's hover and a glow light the whole button, a step held for their own fill: white on info's bar read 4.42 under it.
  it('is not lit, at rest or hovered', () => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({})));
    const look = buttonProgressStyles(theme, getColorFromTheme(theme, 'info'), 'info');
    expect([look['&&'], look['&&:hover']]).toEqual([expect.objectContaining({ filter: 'none' }), expect.objectContaining({ filter: 'none' })]);
  });
});

describe('a web Button under the keyboard', () => {
  const theme = createTheme();
  it.each(VARIANTS)('%s draws a ring, and no wash of its own ink under the word', (variant) => {
    expect(focusRippleFor(variant)).toBe(false);
    expect(buttonVariantStyles(theme, variant, getColorFromTheme(theme, 'primary'), 'primary')['&&:focus-visible']).toMatchObject({ outline: expect.stringContaining('solid') });
  });
});
