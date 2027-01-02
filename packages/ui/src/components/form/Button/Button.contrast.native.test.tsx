/** EVERY WORD AND EDGE OF A NATIVE BUTTON READS AT THE NUMBER THE THEME DECLARES (FUT-8231), in every variant, colour, state and place. */
import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { Platform, type ViewStyle } from 'react-native';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UiProvider } from '../../../provider/UiProvider.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { isBrand } from '../../../tokens/brand-fill';
import { resolveContrast } from '../../../tokens/contrast.core';
import { declaredPair } from '../../../tokens/declared-role';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';
import { Card } from '../../layout/Card/Card.native';
import { BRAND_GRADIENTS, COLORS, DECLARED, type Drawn, type Ends, endsLost, endsOn, groundsIn, lostIn, type Place, PLACES, VARIANTS } from './__tests__/Button.contrast.cases';
import { readingsAcross } from './__tests__/Button.disabled.cases';
import { buttonPalette } from './Button.metrics';
import { Button, paintFor } from './Button.native';
import { waitingPaint } from './Button.native.activity';
import { paintOnSoftGround } from './Button.native.ground';
import { heldHere, pressedLook } from './Button.native.press';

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
const themeIn = (place: Place, theme: UiTheme): UiTheme => {
  const seen: UiTheme[] = [];
  const Reader = (): null => {
    seen.push(useUiTheme());
    return null;
  };
  render(<UiProvider theme={theme}>{IN[place](<Reader />)}</UiProvider>);
  return seen.at(-1)!;
};

type Color = (typeof COLORS)[number];
type Variant = (typeof VARIANTS)[number];

/**
 * What `variant` draws at rest and under a finger: its word on its fill, and its border on the ground and on that fill.
 * A tinted `Box` says nothing to what stands in it: the button is told that ground (`ground`, FUT-7256).
 */
const drawnBy = (theme: UiTheme, place: Place, variant: Variant, color: Color): Drawn[] => {
  const palette = buttonPalette(theme, color);
  const own = heldHere(theme, variant, palette, paintFor(theme, variant, color, palette, false));
  const paint = place === 'soft-danger Box' ? paintOnSoftGround(theme, variant, color === 'neutral', palette, own, 'soft-danger') : own;
  const looks: [Drawn['state'], ViewStyle][] = [['rest', {}], ['pressed', pressedLook(paint, own, variant)]];
  return looks.flatMap(([state, over]): Drawn[] => {
    const { backgroundColor, borderColor } = { ...paint.container, ...over };
    const fills = backgroundColor && backgroundColor !== 'transparent' ? [String(backgroundColor)] : [];
    // One label stands over both stops of a brand, and neither moves for a stricter number: it is asked what one ink reads on the two.
    const under = variant === 'gradient' && isBrand(color) ? [paint.container.backgroundColor, paint.pressed.backgroundColor].map(String) : fills;
    return [
      { state, part: 'word', ink: String(paint.label.color), fills: under },
      // The line of a solid is compared with its fill of before, below.
      ...(borderColor && variant !== 'solid' ? [[], ...(fills.length > 0 ? [fills] : [])].map((under): Drawn => ({ state, part: 'edge', ink: String(borderColor), fills: under })) : []),
    ];
  });
};

describe.each(DECLARED)('a native Button where the theme declares $declared', ({ cases }) => {
  it.each(cases.flatMap(({ name, theme }) => PLACES.map((place) => ({ name, theme, place }))))('reads in $name, $place', ({ name, theme, place }) => {
    const here = themeIn(place, theme);
    // A native gradient Card paints its first stop flat.
    const grounds = groundsIn(place, theme, [theme.palette.primary.main]);
    expect(VARIANTS.flatMap((variant) => COLORS.flatMap((color) =>
      lostIn(`native | ${name} | ${place} | ${variant} ${color}`, theme, drawnBy(here, place, variant, color), grounds)))).toEqual([]);
  });
});

/** Every theme of every declared number, with that number. */
const declaredThemes = () => DECLARED.flatMap(({ declared, cases }) => cases.map(({ name, theme }) => ({ name, theme, declared })));

// No ring there: the wash stays under the finger, and the edge is read on it, not on the fill at rest.
describe('a held native glass button on an Android before version 10, which paints no inset shadow', () => {
  const own = { OS: Platform.OS, Version: Platform.Version };
  const run = (device: { OS: string; Version: number | string }): void => {
    for (const [key, value] of Object.entries(device)) Object.defineProperty(Platform, key, { configurable: true, value });
  };
  beforeEach(() => run({ OS: 'android', Version: 28 }));
  afterEach(() => run(own));

  it.each(declaredThemes().flatMap((each) => PLACES.map((place) => ({ ...each, place }))))('reads on its wash in $name at $declared, $place', ({ name, theme, place }) => {
    const drawn = drawnBy(themeIn(place, theme), place, 'glass', 'primary').filter(({ state, part }) => state === 'pressed' && part === 'edge');
    expect(lostIn(`old Android | ${name} | ${place} | glass`, theme, drawn, groundsIn(place, theme, [theme.palette.primary.main]))).toEqual([]);
  });
});

describe('a native solid signal whose fill a stricter number moves', () => {
  /** What shows its end at rest and under a finger; a line in the colour of the fill it is laid on is none, the room of one only. */
  const endsOf = ({ container, pressed }: { container: ViewStyle; pressed: ViewStyle }): { at: string; marks: Ends }[] =>
    [['rest', container], ['pressed', { ...container, ...pressed }]].map(([state, look]) => {
      const { backgroundColor, borderColor } = look as ViewStyle;
      return { at: state as string, marks: [String(backgroundColor), borderColor === undefined || borderColor === backgroundColor ? undefined : String(borderColor)] };
    });

  it.each(declaredThemes().flatMap((each) => PLACES.map((place) => ({ ...each, place }))))('still shows where it ends in $name at $declared, $place', ({ theme, declared, place }) => {
    const grounds = endsOn(place, theme, [theme.palette.primary.main]);
    const lost = COLORS.flatMap((color) => {
      const [now, before] = [theme, { ...theme, contrast: {} }].map((each) => {
        const here = themeIn(place, each);
        return endsOf(paintFor(here, 'solid', color, buttonPalette(here, color), false));
      }) as [ReturnType<typeof endsOf>, ReturnType<typeof endsOf>];
      return now.flatMap(({ at: state, marks }, index) =>
        declared === 4.5 ? (marks[1] ? [`${color} drew a line ${state}`] : []) : endsLost(theme, marks, before[index]!.marks, grounds).map((each) => `${color} ${state} ${each}`));
    });
    expect(lost).toEqual([]);
  });

  // A line that took room only while a finger is down would move the label, and what stands beside the button.
  it('takes the same room pressed as at rest', () => {
    const widths = declaredThemes().flatMap(({ theme }) => PLACES.flatMap((place) => {
      const here = themeIn(place, theme);
      return COLORS.map((color) => {
        const { container, pressed } = paintFor(here, 'solid', color, buttonPalette(here, color), false);
        return [container.borderWidth ?? 0, { ...container, ...pressed }.borderWidth ?? 0, pressed.borderColor === undefined || container.borderWidth !== undefined];
      });
    }));
    expect(widths.filter(([rest, held, hasRoom]) => rest !== held || !hasRoom)).toEqual([]);
  });

  it('draws at rest no line that only its pressed fill needs', () => {
    const resting = declaredThemes().flatMap(({ name, theme, declared }) => PLACES.flatMap((place) => COLORS.flatMap((color) => {
      const [now, before] = [theme, { ...theme, contrast: {} }].map((each) => {
        const here = themeIn(place, each);
        return paintFor(here, 'solid', color, buttonPalette(here, color), false);
      }) as [ReturnType<typeof paintFor>, ReturnType<typeof paintFor>];
      const { backgroundColor, borderColor } = now.container;
      const stayed = backgroundColor === before.container.backgroundColor;
      return stayed && now.pressed.borderColor !== undefined ? [{ at: `${name} at ${declared}, ${place}, ${color}`, line: borderColor, fill: backgroundColor }] : [];
    })));
    expect(resting.length).toBeGreaterThan(0);
    expect(resting.filter(({ line, fill }) => line !== fill)).toEqual([]);
  });
});

describe('the colours a store types as its brand', () => {
  it.each(BRAND_GRADIENTS)('run in a gradient, rest to pressed, as they do at the default number: $name', ({ theme, color, stops, reads }) => {
    const { container, pressed, label } = paintFor(theme, 'gradient', color, buttonPalette(theme, color), false);
    expect([container.backgroundColor, pressed.backgroundColor]).toEqual(stops);
    expect(readingsAcross(String(label.color), [], stops).low).toBeGreaterThanOrEqual(reads);
  });

  it.each(declaredThemes())('are the track of a bar, under the label of the solid, in $name at $declared', ({ theme }) => {
    for (const color of ['primary', 'secondary'] as const) {
      const palette = buttonPalette(theme, color);
      const { label } = paintFor(theme, 'solid', color, palette, false);
      expect(waitingPaint(theme, 'progress', palette, color), color).toEqual({ container: { backgroundColor: declaredPair(theme.palette[color]).main, borderColor: 'transparent' }, label });
    }
  });
});

describe('a native button drawn as a bar', () => {
  const trackOf = (here: UiTheme, color: Color): [string, string | undefined] => {
    const { backgroundColor, borderColor } = waitingPaint(here, 'progress', buttonPalette(here, color), color)!.container;
    return [String(backgroundColor), borderColor === 'transparent' ? undefined : String(borderColor)];
  };
  it.each(declaredThemes().flatMap((each) => PLACES.map((place) => ({ ...each, place }))))('still shows where it ends in $name at $declared, $place', ({ theme, declared, place }) => {
    const grounds = groundsIn(place, theme, [theme.palette.primary.main]);
    const seen = ([fill, line]: [string, string | undefined]): number => Math.max(...[fill, line].map((ink) => (ink ? readingsAcross(ink, [], grounds).low : 0)));
    const lost = COLORS.flatMap((color) => {
      const [now, before] = [theme, { ...theme, contrast: {} }].map((own) => trackOf(themeIn(place, own), color)) as [[string, string | undefined], [string, string | undefined]];
      if (declared === 4.5) return now[1] ? [`${color} drew a line`] : [];
      const [is, was] = [seen(now), seen(before)];
      return is < resolveContrast(theme.contrast).nonText && is < was - 0.01 ? [`${color} ${was.toFixed(2)} > ${is.toFixed(2)}`] : [];
    });
    expect(lost).toEqual([]);
  });
});

it.each(['color(display-p3 0.9 0.2 0.1)', 'var(--brand)', 'transparent'])('a glowing button in %s is drawn', (main) => {
  const stock = createUiTheme({});
  const theme = { ...stock, palette: { ...stock.palette, primary: { ...stock.palette.primary, main }, danger: { ...stock.palette.danger, main } } };
  for (const color of ['primary', 'danger'] as const)
    expect(() => render(<UiProvider theme={theme}><Button variant="glass" color={color} glow>Salvar</Button></UiProvider>), color).not.toThrow();
});
