/**
 * A soft chip's label reads at 4.5:1 under the pointer too (FUT-7781): the hover
 * wash (22%) is stronger than the resting one (14%), and a picked chip in a host's
 * dark theme fell to 4.32:1 on it. jsdom hovers nothing, so the `:hover` rule is
 * read from the emitted CSS and measured as it is painted.
 */
import { ThemeProvider, createTheme, type Theme } from '@mui/material/styles';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactRatio, inkOn } from '../../../form/Button/Button.hover';
import { rgbValues } from '../../../../tokens/color';
import { Chip } from '../Chip';

const COLOURS = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'neutral'] as const;
/** `neutral` keeps MUI's own delete glyph. */
const ACCENTED = COLOURS.filter((color) => color !== 'neutral');
const MIN_CONTRAST = 4.5;

const signal = (main: string): { main: string } => ({ main });
/** The host themes the defect was seen in: a tinted dark paper, and a cool light one. */
const THEMES: Record<string, Theme> = {
  'the default light theme': createTheme(),
  'the default dark theme': createTheme({ palette: { mode: 'dark' } }),
  'a host dark theme': createTheme({
    palette: {
      mode: 'dark',
      background: { default: '#1C231C', paper: '#283127' },
      text: { primary: '#F4F6F3', secondary: '#A5AEA3' },
      success: signal('#45B466'),
      error: signal('#DF8D81'),
    },
  }),
  'a host light theme': createTheme(createTheme(), {
    palette: {
      background: { default: '#F4F6F3', paper: '#F4F6F3' },
      text: { primary: '#1C231C', secondary: '#667065' },
      success: signal('#2F7A45'),
      error: signal('#A83A2A'),
    },
  }),
};

/** The last value emitted for a selector ending in `state` on the chip's own class. */
function emitted(chip: HTMLElement, state: string, property: 'background-color' | 'color'): string | undefined {
  const own = [...chip.classList].filter((name) => name.startsWith('css-'));
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]) as CSSStyleRule[];
  return rules
    .filter((rule) => own.some((name) => rule.selectorText?.startsWith(`.${name}`)) && rule.selectorText.endsWith(state))
    .map((rule) => rule.style.getPropertyValue(property))
    .filter(Boolean)
    .at(-1);
}

const emittedInk = (chip: HTMLElement, state: string): string | undefined => emitted(chip, state, 'color');

/** A state's own background and ink. */
function painted(chip: HTMLElement, state: string): { background: string; ink: string } {
  const rest = getComputedStyle(chip);
  return {
    background: emitted(chip, state, 'background-color') ?? rest.backgroundColor,
    ink: emittedInk(chip, state) ?? rest.color,
  };
}

const ratioOver = (page: string, { background, ink }: { background: string; ink: string }): number => {
  const ground = inkOn(background, page);
  return exactRatio(rgbValues(inkOn(ink, ground)), rgbValues(ground));
};

afterEach(cleanup);

describe.each(Object.entries(THEMES))('a soft chip in %s', (_name, theme) => {
  it.each(COLOURS)('keeps %s at 4.5:1 at rest, hovered and focused, on the paper and the page', (color) => {
    render(
      <ThemeProvider theme={theme}>
        <Chip label="Sempre" variant="soft" color={color} selected onClick={() => undefined} dataTestId="chip" />
      </ThemeProvider>,
    );
    const chip = screen.getByTestId('chip');
    for (const page of [theme.palette.background.paper, theme.palette.background.default]) {
      for (const state of [':rest', '.MuiChip-clickable:hover', '.Mui-focusVisible']) {
        expect(ratioOver(page, painted(chip, state)), `${state} over ${page}`).toBeGreaterThanOrEqual(MIN_CONTRAST);
      }
    }
  });

  it.each(ACCENTED)('hovers the icon and the delete glyph of %s in the label\'s ink', (color) => {
    render(
      <ThemeProvider theme={theme}>
        <Chip
          label="Sempre"
          variant="soft"
          color={color}
          icon={<svg />}
          onClick={() => undefined}
          deletable
          onDelete={() => undefined}
          dataTestId="chip"
        />
      </ThemeProvider>,
    );
    const chip = screen.getByTestId('chip');
    const { ink } = painted(chip, '.MuiChip-clickable:hover');
    for (const part of ['.MuiChip-icon', '.MuiChip-deleteIcon']) {
      expect(chip.querySelector(part), part).not.toBeNull();
      expect(emittedInk(chip, `.MuiChip-clickable:hover ${part}`), part).toBe(ink);
    }
  });
});
