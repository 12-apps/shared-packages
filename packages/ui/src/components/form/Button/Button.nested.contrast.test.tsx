/**
 * A WEB BUTTON READS IN EVERY NESTING OF GROUNDS (FUT-9516): glass in a gradient, a gradient in glass, a fill in glass,
 * glass in a fill, two glasses in a row, by day and by night, on and off. The ground is painted by the test itself.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider, useTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { Alert } from '../../data-display/Alert';
import { Banner } from '../../data-display/Banner';
import { StyledTable } from '../../data-display/Table/TablePaper';
import { SonnerToast } from '../../feedback/Sonner/SonnerToast';
import { FixedLayer } from '../../utility/FixedLayer';
import { OnPage } from '../../../platform/on-page';
import { radioCardPaint } from '../RadioGroup/RadioGroup.card-ground';
import { Accordion, AccordionActions, AccordionDetails, AccordionSummary } from '../../layout/Accordion';
import { Box } from '../../layout/Box';
import { Card } from '../../layout/Card';
import { Sidebar } from '../../layout/Sidebar';
import { ForgetsItsRules, isBare, isHovered, isOff, paintedLook } from './__tests__/button-css';
import { type Look, MODES } from './__tests__/Button.disabled.cases';
import { DRAWN, foundIn, type Found, NO_INK, said, STOPS, themeOf, WEB_NESTINGS, type WebLayer } from './__tests__/Button.nested.cases';
import { Button } from './Button';

afterEach(cleanup);

type Within = (inside: React.ReactElement) => React.ReactElement;

const accordion = (props: Partial<React.ComponentProps<typeof Accordion>>): Within => (inside) => (
  <Accordion {...props}><AccordionSummary>Title</AccordionSummary><AccordionDetails>{inside}</AccordionDetails></Accordion>
);
const table = (variant: string): Within => (inside) => <StyledTable customVariant={variant}><tbody><tr><td>{inside}</td></tr></tbody></StyledTable>;

/** What a card of the group lays under its words, which are plain text: the button only reads what the card says it paints. */
const RadioCard = ({ children, ...flags }: React.PropsWithChildren<Parameters<typeof radioCardPaint>[1]>): React.JSX.Element => (
  <OnPage {...radioCardPaint(useTheme(), flags)}>{children}</OnPage>
);

const LAYERS: Record<WebLayer, Within> = {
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
  'glass Table': table('glass'),
  'gradient Table': table('gradient'),
  'minimal Table': table('minimal'),
  'glass radio card': (inside) => <RadioCard glass>{inside}</RadioCard>,
  'chosen radio card': (inside) => <RadioCard selected customSize="sm">{inside}</RadioCard>,
  'glass toast': (inside) => <SonnerToast id="toast" type="info" createdAt={0} variant="glass" title={inside} visible dismissLabel="Close" onDismiss={() => undefined} />,
};

type Mode = (typeof MODES)[number];

/** The buttons as they are drawn inside `nesting`, at rest and under a pointer. */
const looksIn = (nesting: readonly WebLayer[], mode: Mode, stops: keyof typeof STOPS): Record<string, Look>[] => {
  render(
    <ThemeProvider theme={createTheme(muiThemeOptionsFrom(themeOf(mode, stops)))}>
      <ForgetsItsRules />
      {nesting.reduceRight<React.ReactElement>((inside, layer) => LAYERS[layer](inside), <div>{DRAWN.map(({ id, ...props }) => <Button key={id} {...props} dataTestId={id}>Save</Button>)}</div>)}
    </ThemeProvider>,
  );
  const looks = [isBare, isHovered].map((isLit) => Object.fromEntries(DRAWN.map(({ id, disabled }) => [id, paintedLook(screen.getByTestId(id), disabled ? isOff : isLit)])));
  cleanup();
  return looks;
};

const found = (nesting: readonly WebLayer[], mode: Mode, stops: keyof typeof STOPS): ReturnType<typeof foundIn> => {
  const theme = themeOf(mode, stops);
  const painted = { theme, mode, stops: [theme.palette.primary.main, theme.palette.secondary.main] };
  const onPage = looksIn([], mode, stops);
  const [rest, hovered] = looksIn(nesting, mode, stops).map((looks, at) => foundIn(nesting, painted, looks, onPage[at] ?? {})) as [Found, Found];
  return { wrong: [...rest.wrong, ...hovered.wrong.map((each) => `hovered: ${each}`)], noInk: [...rest.noInk, ...hovered.noInk.map((each) => `hovered: ${each}`)] };
};

describe('a web Button in every nesting of grounds', () => {
  it.each(MODES.flatMap((mode) => (['near', 'far', 'opposite'] as const).flatMap((stops) => WEB_NESTINGS.map((nesting) => ({ mode, stops, nesting, name: said(nesting) })))))('reads on and off: $name, $mode, $stops stops', ({ mode, stops, nesting, name }) => {
    const { wrong, noInk } = found(nesting, mode, stops);
    expect({ wrong, isDeclared: noInk.length > 0 }, noInk.join('; ')).toEqual({ wrong: [], isDeclared: NO_INK.web[stops][mode].includes(name) });
  });
});
