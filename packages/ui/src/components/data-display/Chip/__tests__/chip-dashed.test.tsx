/**
 * `dashed` on the web Chip: an outlined chip's border dashed, in the colour
 * the solid one has (a `neutral` chip's `text.secondary`); ignored on `filled` and `soft`.
 * The native half is `chip-dashed.native.test.tsx`.
 */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Chip } from '../Chip';
import { chipColours } from '../Chip.paint';

const theme = createTheme();

afterEach(cleanup);

function rgb(colour: string): string {
  const probe = document.createElement('div');
  probe.style.color = colour;
  document.body.appendChild(probe);
  const out = getComputedStyle(probe).color;
  probe.remove();
  return out;
}

const border = (id: string): [string, string, string] => {
  const painted = getComputedStyle(screen.getByTestId(id));
  return [painted.borderTopWidth, painted.borderTopStyle, painted.borderTopColor];
};

const renderIn = (node: React.ReactNode) => render(<ThemeProvider theme={theme}>{node}</ThemeProvider>);

describe('Chip dashed (web)', () => {
  it('dashes a neutral outlined chip in text.secondary', () => {
    renderIn(<Chip label="Papel" variant="outlined" color="neutral" dashed dataTestId="paper" />);
    expect(border('paper')).toEqual(['1px', 'dashed', rgb(theme.palette.text.secondary)]);
  });

  it.each(['primary', 'warning', 'info', 'success'] as const)('dashes a %s outlined chip in the colour of its solid border', (color) => {
    renderIn(<Chip label="x" variant="outlined" color={color} dashed dataTestId={color} />);
    expect(border(color)).toEqual(['1px', 'dashed', rgb(chipColours(theme, { variant: 'outlined', color }, 'rest').mark)]);
  });

  it('dashes a danger outlined chip in the colour of its solid border', () => {
    renderIn(<Chip label="x" variant="outlined" color="danger" dashed dataTestId="danger" />);
    expect(border('danger')).toEqual(['1px', 'dashed', rgb(chipColours(theme, { variant: 'outlined', color: 'danger' }, 'rest').mark)]);
  });

  it('keeps an outlined chip without dashed solid', () => {
    renderIn(<Chip label="x" variant="outlined" dataTestId="solid" />);
    expect(border('solid')[1]).toBe('solid');
  });

  it('is ignored on filled and soft chips, and never reaches the DOM', () => {
    renderIn(
      <>
        <Chip label="f" dashed dataTestId="filled" />
        <Chip label="s" variant="soft" color="warning" dashed dataTestId="soft" />
      </>,
    );
    for (const id of ['filled', 'soft']) {
      expect(getComputedStyle(screen.getByTestId(id)).borderTopStyle).not.toBe('dashed');
      expect(screen.getByTestId(id)).not.toHaveAttribute('dashed');
    }
  });

  it('keeps the label weight and the selected tint beside it', () => {
    renderIn(<Chip label="x" variant="outlined" color="neutral" dashed selected weight="bold" dataTestId="both" />);
    expect(border('both')[1]).toBe('dashed');
    expect(getComputedStyle(screen.getByTestId('both')).backgroundColor).toBe(rgb(theme.palette.action.selected));
    expect(getComputedStyle(screen.getByTestId('both-label').parentElement as HTMLElement).fontWeight).toBe('700');
  });
});
