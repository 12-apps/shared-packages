import { UiProvider } from '@12-apps/ui/provider';
import { createUiTheme, getContrastRatio, type UiTheme } from '@12-apps/ui/tokens';
import { Text } from '@12-apps/ui/typography/Text';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { EN_US_TENDER_SPLIT_COPY, TenderSplit, type TenderOption } from '../index.native';

/**
 * FUT-9364, the native half of `caption-ink.test.tsx`: `Text` holds a muted ink
 * on the plain surfaces of the theme, and a picked card lays a wash of the
 * primary over them.
 */
type Tender = 'CASH' | 'CREDIT';

const TENDERS: TenderOption<Tender>[] = [
  { id: 'CASH', label: 'Cash', icon: null, givesChange: true, priceCents: 8216 },
  { id: 'CREDIT', label: 'Credit', icon: null, givesChange: false, priceCents: 8470 },
];

/** A muted ink that holds on both plain surfaces and not under the wash, by day and by night. */
const QUIET = {
  light: { background: { default: '#F4F6F3', paper: '#FFFFFF' }, secondary: '#667065' },
  dark: { background: { default: '#1C231C', paper: '#283127' }, secondary: '#929A90' },
};

function themeOf(mode: 'light' | 'dark', quiet: boolean, primary?: string): UiTheme {
  const { background, secondary } = QUIET[mode];
  const theme = createUiTheme({ mode, palette: { ...(primary && { primary }), ...(quiet && { background }) } });
  return quiet ? { ...theme, palette: { ...theme.palette, text: { ...theme.palette.text, secondary } } } : theme;
}

const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  [undefined, '#FACC15'].flatMap((primary) =>
    [false, true].map((quiet) => ({ mode, primary, quiet, name: `${mode}, ${primary ?? 'default'} primary${quiet ? ', a quiet caption' : ''}` })),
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

describe('the captions on the native cards read on what is under them', () => {
  it.each(CASES)('$name', ({ mode, primary, quiet }) => {
    const theme = themeOf(mode, quiet, primary);
    render(
      <UiProvider theme={theme}>
        <TenderSplit tenders={TENDERS} totalCents={8470} copy={EN_US_TENDER_SPLIT_COPY} locale="en-US" currency="BRL" onConfirm={vi.fn()} />
        <Text variant="caption" fade={false} color="secondary" testID="muted">muted</Text>
      </UiProvider>,
    );
    fireEvent.click(screen.getByTestId('tender-split-option-CREDIT'));
    const card = screen.getByTestId('tender-split-picked-CREDIT');
    const wash = getComputedStyle(card).backgroundColor;
    expect(channels(wash)).toEqual([...channels(theme.palette.primary.main), 0.08]);
    const captions = ['R$', EN_US_TENDER_SPLIT_COPY.sharedHint].map((said) => within(card).getByText(said));
    const { default: page, paper } = theme.palette.background;
    for (const surface of [page, paper]) {
      for (const node of captions) {
        expect(ratioOn(inkOf(node), over(wash, surface)), `${node.textContent} over ${surface}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    // The card nobody picked has no wash, so its price stays muted.
    expect(inkOf(screen.getByTestId('tender-split-option-CASH-price'))).toBe(inkOf(screen.getByTestId('muted')));
  });
});
