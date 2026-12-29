/**
 * THE PICKED CARD'S DESCRIPTION MUST READ ON THE PICKED CARD (FUT-6802).
 *
 * `variant="cards"` tints the picked card with its colour (8% compact, 5%
 * roomy with a 10% wash at its centre) and drew every description in the muted
 * ink. A host whose muted ink clears 4.5:1 on paper, as it must, lost it on the
 * tint: 4.28:1 measured on a kitchen screen form. These tests read what the
 * browser resolves (`getComputedStyle`), flatten it over the paper, and hold
 * the description to WCAG AA in both modes, compact and roomy.
 */
import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { blend, decomposeColor, getContrastRatio } from '../../../../tokens/color';
import { RadioGroup } from '../RadioGroup';

afterEach(cleanup);

/** WCAG 2.1 AA for normal-size text. */
const MIN_CONTRAST = 4.5;
/** The roomy card's radial wash at its centre (`RadioGroup.styles.ts`, `cardBase`). */
const ROOMY_WASH = 0.1;

/** Hosts whose muted ink clears AA on paper: MUI's own, and slate inks as a host themes them. */
const HOSTS: Record<string, Theme> = {
  'MUI light': createTheme(),
  'MUI dark': createTheme({ palette: { mode: 'dark' } }),
  'slate light': createTheme({
    palette: { primary: { main: '#6366f1' }, text: { primary: '#0f172a', secondary: '#64748b' }, background: { paper: '#ffffff' } },
  }),
  'slate dark': createTheme({
    palette: { mode: 'dark', primary: { main: '#818cf8' }, text: { primary: '#f1f5f9', secondary: '#94a3b8' }, background: { paper: '#1e293b' } },
  }),
};

const OPTIONS = [
  { value: 'kds', label: 'Cozinha', description: 'Mostra os pedidos de uma praça' },
  { value: 'tv', label: 'TV', description: 'Mostra os pedidos para o salão' },
];

/** A colour drawn over `under`, its own alpha included. */
const over = (under: string, colour: string): string => blend(under, colour, decomposeColor(colour).values[3] ?? 1);

function descriptionContrast(theme: Theme, size: 'sm' | 'md'): { picked: number; paper: number } {
  render(
    <ThemeProvider theme={theme}>
      <RadioGroup variant="cards" size={size} aria-label="Uso" options={OPTIONS} value="kds" dataTestId="uses" />
    </ThemeProvider>,
  );
  const paper = theme.palette.background.paper;
  const card = screen.getByRole('radio', { checked: true });
  const tinted = over(paper, getComputedStyle(card).backgroundColor);
  const ground = size === 'md' ? blend(tinted, theme.palette.primary.main, ROOMY_WASH) : tinted;
  const [pickedNote, restingNote] = screen.getAllByText(/Mostra os pedidos/u);
  const ink = getComputedStyle(pickedNote as HTMLElement).color;
  const resting = getComputedStyle(restingNote as HTMLElement).color;
  return {
    picked: getContrastRatio(over(ground, ink), ground),
    paper: getContrastRatio(over(paper, resting), paper),
  };
}

describe('RadioGroup cards: the picked description clears AA on the tint', () => {
  for (const [host, theme] of Object.entries(HOSTS)) {
    for (const size of ['sm', 'md'] as const) {
      it(`${host}, ${size === 'sm' ? 'compact' : 'roomy'}`, () => {
        const { picked, paper } = descriptionContrast(theme, size);
        // The host is a fair one: its muted ink clears AA where it was designed to, on paper.
        expect(paper).toBeGreaterThanOrEqual(MIN_CONTRAST);
        expect(picked).toBeGreaterThanOrEqual(MIN_CONTRAST);
      });
    }
  }

  it('holds it at the number a theme declares', () => {
    expect(descriptionContrast(Object.assign(createTheme(), { contrast: { text: 12 } }), 'sm').picked).toBeGreaterThanOrEqual(12);
  });

  it('keeps the picked description quieter than the label: not the body ink', () => {
    render(
      <ThemeProvider theme={HOSTS['slate light'] as Theme}>
        <RadioGroup variant="cards" size="sm" aria-label="Uso" options={OPTIONS} value="kds" />
      </ThemeProvider>,
    );
    const [pickedNote] = screen.getAllByText(/Mostra os pedidos/u);
    expect(getComputedStyle(pickedNote as HTMLElement).color).not.toBe('rgb(15, 23, 42)');
  });
});
