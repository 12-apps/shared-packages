/**
 * A HELD NATIVE BUTTON'S WORD READS NO WORSE THAN AT REST (FUT-8231).
 *
 * The pressed wash took a light outline's label from 4.56:1 to 4.04:1. This
 * holds the button down, reads the fill and the ink it draws, and measures the
 * word on the page, on the paper and on grounds the button is not told.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Platform } from 'react-native';
import { afterEach, describe, expect, it } from 'vitest';

import { UiProvider } from '../../../provider/UiProvider.native';
import { decomposeColor } from '../../../tokens/color';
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
  mark: string;
  outline: string;
}

const lookOf = (button: HTMLElement): Look => {
  const own = getComputedStyle(button);
  return {
    ink: getComputedStyle(screen.getByText('Salvar')).color,
    fill: own.backgroundColor || 'rgba(0, 0, 0, 0)',
    mark: own.boxShadow,
    outline: `${own.outlineStyle} ${own.outlineWidth} ${own.outlineColor}`,
  };
};

/** One spelling for a colour: a shadow keeps the hex it was given. */
const painted = (color: string): string => decomposeColor(color).values.join(',');

/** An inset shadow's lengths and colour, in either order a browser writes them. */
const shadowOf = ({ mark }: Look): { lengths: string; ink: string } => {
  const ink = /(?:rgba?\([^)]*\)|#[0-9a-f]+)/iu.exec(mark)?.[0] ?? '';
  return { lengths: mark.replace(ink, '').replace('inset', '').trim().replace(/\b0px/gu, '0').replace(/\s+/gu, ' '), ink: painted(ink) };
};

async function looks(theme: UiTheme, props: ButtonProps): Promise<{ rest: Look; held: Look }> {
  render(
    <UiProvider theme={theme}>
      <Button {...props} dataTestId="b">
        Salvar
      </Button>
    </UiProvider>,
  );
  const button = screen.getByTestId('b');
  const rest = lookOf(button);
  fireEvent.mouseDown(button);
  await waitFor(() => expect(lookOf(button)).not.toEqual(rest));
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
    expect(rest.mark).not.toContain('inset');
    expect(shadowOf(held)).toEqual({ lengths: '0 0 0 2px', ink: painted(held.ink) });
  });

  it.each(VARIANTS)('%s: a press leaves the outline to the keyboard focus', async (variant) => {
    const { rest, held } = await looks(createUiTheme({ mode }), { variant, color: 'primary' });
    expect(held.outline).toBe(rest.outline);
  });

  it.each([{ inline: true }, { paddingX: 0 }, { paddingX: 'px(2)' }] as const)('%o: with no room beside the word the mark is a line under it', async (shape) => {
    const { held } = await looks(createUiTheme({ mode }), { variant: 'text', ...shape });
    expect(shadowOf(held)).toEqual({ lengths: '0 -2px 0 0', ink: painted(held.ink) });
  });

  it.each([{ dense: true, size: 'xs' }, { tapSize: 40, paddingX: 0 }] as const)('%o: with room beside the word the mark is a ring', async (shape) => {
    const { held } = await looks(createUiTheme({ mode }), { variant: 'text', ...shape });
    expect(shadowOf(held).lengths).toBe('0 0 0 2px');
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
  expect(lookOf(button).mark).not.toContain('inset');
});

describe('on Android', () => {
  const own = { OS: Platform.OS, Version: Platform.Version };
  const run = (OS: string, Version: number | string): void => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: OS });
    Object.defineProperty(Platform, 'Version', { configurable: true, value: Version });
  };
  afterEach(() => run(own.OS, own.Version));

  it.each(VARIANTS)('%s: before version 10, which paints no inset shadow, a press is still seen', async (variant) => {
    run('android', 28);
    const { rest, held } = await looks(createUiTheme({ mode: 'light' }), { variant, color: 'primary' });
    expect(held.fill).not.toBe(rest.fill);
    expect(held.mark).not.toContain('inset');
  });

  it.each(VARIANTS)('%s: from version 10 on it is the ring', async (variant) => {
    run('android', 29);
    const { rest, held } = await looks(createUiTheme({ mode: 'light' }), { variant, color: 'primary' });
    expect(held.fill).toBe(rest.fill);
    expect(held.mark).toContain('inset');
  });
});
