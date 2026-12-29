/**
 * WHAT IS DRAWN ON A RAISED SURFACE KEEPS ITS BOX AND ITS INK BY NIGHT (FUT-7379).
 *
 * A ghost button's soft box and an alert's fill were told from the ground by the
 * wash under them; each has an edge now. And a raw `<button>` with no colour of
 * its own is written in the browser's black, whatever the paper is.
 */
import { ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { over, paintedEdge, winning } from './painted-ground';
import { answerTheRunner, day, night, noop, open, plain, SURFACES, type Theme } from './raised-surfaces';
import { Alert } from '../components/data-display/Alert';
import { Dialog } from '../components/feedback/Dialog';
import { AddressAutocompleteField, type AddressAutocompleteFieldProps } from '../components/form/AddressAutocomplete/AddressAutocompleteField';
import { AddressFallbackField } from '../components/form/AddressAutocomplete/AddressFallbackField';
import { Button } from '../components/form/Button';
import { Card } from '../components/layout/Card';
import { DefaultError } from '../components/utility/InfiniteScroll/InfiniteScroll.parts';
import { PT_BR_ADDRESS_AUTOCOMPLETE_COPY } from '../pt-BR';
import { getContrastRatio } from '../tokens/color';
import { RAISED_EDGE_VAR } from '../utils/raised-paper';
import { raisedEdgeColor } from '../tokens/raised-paper.core';

afterEach(async () => {
  cleanup();
  document.body.replaceChildren();
  await answerTheRunner();
});

const NIGHTS = [['plain', plain], ['night', night]] as const;

describe('the soft box of a ghost button', () => {
  const ghost = <Button variant="ghost" dataTestId="ghost">x</Button>;
  const outline = (): string => getComputedStyle(screen.getByTestId('ghost')).outline;

  it.each([['plain', plain], ['night', night]] as const)('takes the edge of the dialog it is on: %s', (_name, theme) => {
    const paper = open(theme, <Dialog open onClose={noop}>{ghost}</Dialog>);
    const edge = getComputedStyle(paper).getPropertyValue(RAISED_EDGE_VAR);
    expect(getContrastRatio(edge, theme.palette.background.paper)).toBeGreaterThan(1.6);
    expect(outline()).toContain(`var(${RAISED_EDGE_VAR}`);
  });

  it('has no edge on the page, nor by day', () => {
    open(night, <Card>{ghost}</Card>);
    expect(getComputedStyle(screen.getByTestId('ghost')).getPropertyValue(RAISED_EDGE_VAR)).toBe('');
    expect(outline()).toContain('transparent');
    cleanup();
    open(day, <Dialog open onClose={noop}>{ghost}</Dialog>);
    expect(outline()).not.toContain(RAISED_EDGE_VAR);
  });
});

/** How well an alert's box reads on `paper`: by its fill or by its edge. */
function boxOn(alert: HTMLElement, paper: string, edge: string | undefined): number {
  const fill = getComputedStyle(alert).backgroundColor;
  return Math.max(getContrastRatio(fill, paper), edge === undefined ? 1 : getContrastRatio(edge, paper));
}

/** The alert's border as it was: MUI's own `Alert` has none. */
const oldEdge = (fill: string, hue: string, ours: boolean): string | undefined =>
  ours ? over(fill, `${hue.replace(')', ', 0.35)').replace('rgb(', 'rgba(')}`) : undefined;

const field = {
  copy: PT_BR_ADDRESS_AUTOCOMPLETE_COPY, floating: false, fullWidth: true, options: [], inputValue: '', loading: false, apiError: 'Falhou',
  handleInputChange: noop, handleSelect: noop, handleGetCurrentLocation: noop,
} as unknown as AddressAutocompleteFieldProps;
const ALERTS: Array<[string, ReactElement, 'info' | 'success' | 'warning' | 'error', boolean]> = [
  ['Alert info', <Alert variant="info" description="x" />, 'info', true],
  ['Alert success', <Alert variant="success" description="x" />, 'success', true],
  ['Alert warning', <Alert variant="warning" description="x" />, 'warning', true],
  ['Alert danger', <Alert variant="danger" description="x" />, 'error', true],
  ['InfiniteScroll error', <DefaultError error={new Error('x')} />, 'error', false],
  ['address maps error', <AddressFallbackField copy={field.copy} variant={field.variant} floating={false} fullWidth mapsError="x" />, 'error', false],
  ['address lookup error', <AddressAutocompleteField {...field} />, 'warning', false],
];

describe('the box of an alert on a raised surface', () => {
  const show = (theme: Theme, element: ReactElement): HTMLElement => {
    render(<ThemeProvider theme={theme}>{element}</ThemeProvider>);
    return document.querySelector<HTMLElement>('.MuiAlert-root')!;
  };

  it.each(NIGHTS.flatMap(([name, theme]) => ALERTS.map((alert) => [name, alert[0], theme, alert] as const)))(
    '%s theme, %s: reads as well as on the washed paper',
    (_theme, _name, theme, [, element, hue, ours]) => {
      const alert = show(theme, element);
      const { paper } = theme.palette.background;
      const fill = getComputedStyle(alert).backgroundColor;
      const was = oldEdge(fill, over('#000000', theme.palette[hue].main), ours);
      const before = boxOn(alert, raisedEdgeColor(paper, 24), was);
      expect(boxOn(alert, paper, paintedEdge(alert, fill))).toBeGreaterThanOrEqual(before - 0.01);
    },
  );

  it.each(ALERTS)('%s: by day its edge is as it was', (_name, element, hue, ours) => {
    const alert = show(day, element);
    const fill = getComputedStyle(alert).backgroundColor;
    expect(paintedEdge(alert, fill)).toBe(oldEdge(fill, over('#000000', day.palette[hue].main), ours));
  });
});

describe('a raw button on a raised surface', () => {
  it.each(SURFACES)('%s: is written in a colour of the theme', (_name, element, act) => {
    const paper = open(night, element, act);
    const black = [...paper.querySelectorAll('button')].filter((button) => winning(button, ['color']) === '');
    expect(black.map((button) => button.dataset.testid ?? button.outerHTML)).toEqual([]);
  });
});
