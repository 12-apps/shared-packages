// @vitest-environment jsdom
import { alpha, createTheme, getContrastRatio, ThemeProvider } from '@mui/material/styles';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EN_US_TENDER_SPLIT_COPY } from '../en-US';
import { TenderSplit } from '../tender-split';
import type { TenderOption } from '../tender-card';

/**
 * FUT-9364 — a picked card lies on a wash of the theme's primary, which takes a
 * quiet caption under 4.5:1 that the plain page still holds. The two captions
 * on it, the currency sign and the shared hint, are read as they are drawn.
 */
type Tender = 'CASH' | 'CREDIT';

const TENDERS: TenderOption<Tender>[] = [
  { id: 'CASH', label: 'Cash', icon: null, givesChange: true, priceCents: 8216 },
  { id: 'CREDIT', label: 'Credit', icon: null, givesChange: false, priceCents: 8470 },
];

/** A quiet caption that holds on both plain surfaces and not under the wash, by day and by night. */
const QUIET = {
  light: { background: { default: '#F4F6F3', paper: '#FFFFFF' }, text: { secondary: '#667065' } },
  dark: { background: { default: '#1C231C', paper: '#283127' }, text: { secondary: '#929A90' } },
};

const themeOf = (mode: 'light' | 'dark', quiet: boolean, main?: string) =>
  createTheme({ palette: { mode, ...(main && { primary: { main } }), ...(quiet && QUIET[mode]) } });

const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  [undefined, '#FACC15'].flatMap((main) =>
    [false, true].map((quiet) => ({ mode, main, quiet, name: `${mode}, ${main ?? 'default'} primary${quiet ? ', a quiet caption' : ''}` })),
  ),
);

const channels = (color: string): number[] => {
  const hex = /^#(..)(..)(..)$/.exec(color) ?? /^#(.)(.)(.)$/.exec(color);
  if (hex) return hex.slice(1).map((pair) => Number.parseInt(pair.padStart(2, pair), 16));
  return (color.match(/[\d.]+/g) ?? []).map(Number);
};

/** `top` as it is painted over the opaque `under`, its own alpha counted. */
const over = (top: string, under: string): string => {
  const [t, u] = [channels(top), channels(under)];
  const share = t[3] ?? 1;
  return `rgb(${[0, 1, 2].map((i) => Math.round((t[i] ?? 0) * share + (u[i] ?? 0) * (1 - share))).join(', ')})`;
};

const inkOf = (node: HTMLElement): string => getComputedStyle(node).color;
const ratioOn = (ink: string, ground: string): number => getContrastRatio(over(ink, ground), ground);

afterEach(cleanup);

describe('the captions on the cards read on what is under them', () => {
  it.each(CASES)('$name', ({ mode, main, quiet }) => {
    const theme = themeOf(mode, quiet, main);
    render(
      <ThemeProvider theme={theme}>
        <TenderSplit tenders={TENDERS} totalCents={8470} copy={EN_US_TENDER_SPLIT_COPY} locale="en-US" currency="BRL" onConfirm={vi.fn()} />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByTestId('tender-split-option-CREDIT'));
    const card = screen.getByTestId('tender-split-picked-CREDIT');
    const wash = getComputedStyle(card).backgroundColor;
    expect(channels(wash)).toEqual(channels(alpha(theme.palette.primary.main, 0.08)));
    const captions = [...card.querySelectorAll<HTMLElement>('.MuiTypography-caption')];
    expect(captions.map((node) => node.textContent)).toEqual(['R$', EN_US_TENDER_SPLIT_COPY.sharedHint]);
    const { default: page, paper } = theme.palette.background;
    for (const surface of [page, paper]) {
      for (const node of captions) {
        expect(ratioOn(inkOf(node), over(wash, surface)), `${node.textContent} over ${surface}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    // The card nobody picked has no wash, so its price stays quiet.
    const price = screen.getByTestId('tender-split-option-CASH-price');
    expect(channels(inkOf(price))).toEqual(channels(theme.palette.text.secondary));
  });
});
