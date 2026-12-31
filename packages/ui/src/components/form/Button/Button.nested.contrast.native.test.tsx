/**
 * A NATIVE BUTTON READS IN EVERY NESTING OF GROUNDS (FUT-9516): glass in a gradient, a gradient in glass, a fill in glass,
 * glass in a fill, two glasses in a row, by day and by night, on and off. The ground is painted by the test itself.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { UiProvider } from '../../../provider/UiProvider.native';
import { Alert } from '../../data-display/Alert/index.native';
import { Banner } from '../../data-display/Banner/index.native';
import type { UiTheme } from '../../../tokens/theme';
import { FixedLayer } from '../../utility/FixedLayer/index.native';
import { Accordion, AccordionActions, AccordionDetails, AccordionSummary } from '../../layout/Accordion/index.native';
import { Box } from '../../layout/Box/index.native';
import { Card } from '../../layout/Card/index.native';
import { Sidebar } from '../../layout/Sidebar/index.native';
import { type Look, MODES } from './__tests__/Button.disabled.cases';
import { DRAWN, foundIn, type Layer, NESTINGS, NO_INK, said, STOPS, themeOf } from './__tests__/Button.nested.cases';
import { Button } from './Button.native';

afterEach(cleanup);

type Within = (inside: React.ReactElement) => React.ReactElement;

const accordion = (props: Partial<React.ComponentProps<typeof Accordion>>): Within => (inside) => (
  <Accordion {...props}><AccordionSummary>Title</AccordionSummary><AccordionDetails>{inside}</AccordionDetails></Accordion>
);

const LAYERS: Record<Layer, Within> = {
  'gradient Card': (inside) => <Card variant="gradient">{inside}</Card>,
  'primary Box': (inside) => <Box bg="primary">{inside}</Box>,
  'inverse Box': (inside) => <Box bg="inverse">{inside}</Box>,
  'selected Box': (inside) => <Box bg="selected">{inside}</Box>,
  'glass Card': (inside) => <Card variant="glass">{inside}</Card>,
  'section Card': (inside) => <Card variant="section">{inside}</Card>,
  'glass Alert': (inside) => <Alert variant="glass">{inside}</Alert>,
  Banner: (inside) => <Banner variant="info" dismissLabel="Close">{inside}</Banner>,
  'glass Sidebar': (inside) => <Sidebar open variant="glass">{inside}</Sidebar>,
  'glass Accordion': accordion({ variant: 'glass' }),
  'disabled Accordion': accordion({ variant: 'bordered', disabled: true }),
  'default Accordion': accordion({}),
  'Accordion actions': (inside) => <AccordionActions>{inside}</AccordionActions>,
  'bare FixedLayer': (inside) => <FixedLayer edge="bottom" disablePortal>{inside}</FixedLayer>,
};

const lookOf = (id: string): Look => {
  const button = screen.getByTestId(id);
  const fill = getComputedStyle(button).backgroundColor;
  return { ink: getComputedStyle(within(button).getByText('Save')).color, fills: fill && fill !== 'transparent' ? [fill] : [] };
};

type Mode = (typeof MODES)[number];

/** The buttons as they are drawn inside `nesting`. */
const looksIn = (nesting: readonly Layer[], theme: UiTheme): Record<string, Look> => {
  render(
    <UiProvider theme={theme}>
      {nesting.reduceRight<React.ReactElement>((inside, layer) => LAYERS[layer](inside), <Box>{DRAWN.map(({ id, ...props }) => <Button key={id} {...props} dataTestId={id}>Save</Button>)}</Box>)}
    </UiProvider>,
  );
  const looks = Object.fromEntries(DRAWN.map(({ id }) => [id, lookOf(id)]));
  cleanup();
  return looks;
};

const found = (nesting: readonly Layer[], mode: Mode, stops: keyof typeof STOPS): ReturnType<typeof foundIn> => {
  const theme = themeOf(mode, stops);
  // A native gradient Card paints its first stop flat.
  return foundIn(nesting, { theme, mode, stops: [theme.palette.primary.main] }, looksIn(nesting, theme), looksIn([], theme));
};

describe('a native Button in every nesting of grounds', () => {
  it.each(MODES.flatMap((mode) => (['near', 'far', 'opposite'] as const).flatMap((stops) => NESTINGS.map((nesting) => ({ mode, stops, nesting, name: said(nesting) })))))('reads on and off: $name, $mode, $stops stops', ({ mode, stops, nesting, name }) => {
    const { wrong, noInk } = found(nesting, mode, stops);
    expect({ wrong, isDeclared: noInk.length > 0 }, noInk.join('; ')).toEqual({ wrong: [], isDeclared: NO_INK.native[stops][mode].includes(name) });
  });
});
