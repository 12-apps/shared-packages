/** EVERY WORD AND EDGE OF A NATIVE BUTTON READS AT THE NUMBER THE THEME DECLARES (FUT-8231), in every variant, colour, state and place. */
import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import type { ViewStyle } from 'react-native';
import { afterAll, afterEach, describe, expect, it } from 'vitest';

import { UiProvider } from '../../../provider/UiProvider.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';
import { Card } from '../../layout/Card/Card.native';
import { COLORS, DECLARED, type Drawn, groundsIn, lostIn, type Place, PLACES, VARIANTS, writePairs } from './__tests__/Button.contrast.cases';
import { buttonPalette } from './Button.metrics';
import { paintFor } from './Button.native';
import { paintOnSoftGround } from './Button.native.ground';
import { heldHere, pressedLook } from './Button.native.press';

afterEach(cleanup);
afterAll(writePairs);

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
    return [
      { state, part: 'word', ink: String(paint.label.color), fills },
      ...(borderColor ? [[], ...(fills.length > 0 ? [fills] : [])].map((under): Drawn => ({ state, part: 'edge', ink: String(borderColor), fills: under })) : []),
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
