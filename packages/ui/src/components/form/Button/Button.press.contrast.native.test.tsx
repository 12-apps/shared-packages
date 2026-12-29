/**
 * A HELD NATIVE BUTTON'S WORD READS NO WORSE THAN AT REST (FUT-8231).
 *
 * The pressed wash took a light outline's label from 4.56:1 to 4.04:1. This
 * holds the button down, reads the fill and the ink it draws, and measures the
 * word on the page, on the paper and on grounds the button is not told.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { UiProvider } from '../../../provider/UiProvider.native';
import { inkOn, worstRatio } from '../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { Button } from './Button.native';
import type { ButtonProps } from './Button.types.native';

const VARIANTS = ['outline', 'text', 'ghost', 'glass'] as const;
const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const BRANDS = ['#ffe45c', '#101010', '#f5f5f5', '#767676', '#e4007c', '#00c2a8'] as const;
const UNKNOWN = ['#000000', '#767676', '#b9c4a0', '#ffffff'];

afterEach(cleanup);

interface Look {
  ink: string;
  fill: string;
  ring: string;
}

const lookOf = (button: HTMLElement): Look => {
  const own = getComputedStyle(button);
  return {
    ink: getComputedStyle(screen.getByText('Salvar')).color,
    fill: own.backgroundColor || 'rgba(0, 0, 0, 0)',
    ring: `${own.outlineStyle} ${own.outlineWidth} ${own.outlineOffset} ${own.outlineColor}`,
  };
};

async function looks(theme: UiTheme, props: ButtonProps): Promise<{ rest: Look; held: Look }> {
  render(
    <UiProvider theme={theme}>
      <Button {...props} dataTestId="b" style={({ pressed }) => ({ opacity: pressed ? 0.99 : 1 })}>
        Salvar
      </Button>
    </UiProvider>,
  );
  const button = screen.getByTestId('b');
  const rest = lookOf(button);
  fireEvent.mouseDown(button);
  await waitFor(() => expect(button).toHaveStyle({ opacity: '0.99' }));
  const held = lookOf(button);
  cleanup();
  return { rest, held };
}

/** Every reading of a held word under both the theme's number and the same word at rest. */
async function lost(theme: UiTheme, props: ButtonProps, text: number): Promise<string[]> {
  const { rest, held } = await looks(theme, props);
  const { default: page, paper } = theme.palette.background;
  return [page, paper, ...UNKNOWN].flatMap((ground) => {
    const read = ({ ink, fill }: Look): number => worstRatio(ink, [inkOn(fill, ground)], 1);
    const floor = Math.min(text, read(rest));
    return read(held) < floor ? [`${props.variant} ${props.color} on ${ground}: ${read(held).toFixed(2)} < ${floor.toFixed(2)}`] : [];
  });
}

describe.each(['light', 'dark'] as const)('a held native button, %s', (mode) => {
  describe.each([4.5, 7])('text at %s', (text) => {
    it.each(VARIANTS)('%s: the word of every role and brand keeps the theme number, or its reading at rest', async (variant) => {
      const readings: string[] = [];
      for (const color of COLORS) readings.push(...(await lost({ ...createUiTheme({ mode }), contrast: { text } }, { variant, color }, text)));
      for (const main of BRANDS) {
        const theme = { ...createUiTheme({ mode, palette: { primary: { main } } }), contrast: { text } };
        readings.push(...(await lost(theme, { variant, color: 'primary' }, text)));
      }
      expect(readings).toEqual([]);
    });
  });

  it.each(VARIANTS)('%s: a press draws a ring inside the edge in the word\'s ink', async (variant) => {
    const { rest, held } = await looks(createUiTheme({ mode }), { variant, color: 'primary' });
    expect(rest.ring).not.toContain('solid 2px');
    expect(held.ring).toBe(`solid 2px -2px ${held.ink}`);
  });
});

it('a disabled button draws no ring when it is touched', () => {
  render(
    <Button variant="outline" disabled dataTestId="b">
      Salvar
    </Button>,
  );
  const button = screen.getByTestId('b');
  fireEvent.mouseDown(button);
  expect(lookOf(button).ring).not.toContain('solid 2px');
});
