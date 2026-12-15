import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { StatusMark } from './StatusMark';
import { STATUS_MARK_SOFT_OPACITY, statusMarkGlyphSize, statusMarkSize } from './StatusMark.metrics';
import { SOFT_SIGNAL_OPACITY, softSignal } from '../../../tokens/surfaces';

const theme = createTheme();
const draw = (ui: React.ReactElement) => render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

describe('StatusMark (web)', () => {
  it('is an image named by its label, its glyph in its tone on the soft ground', () => {
    draw(<StatusMark tone="success" glyph="✓" label="Done" dataTestId="m" />);
    const mark = screen.getByRole('img', { name: 'Done' });
    expect(mark).toHaveTextContent('✓');
    const style = getComputedStyle(mark);
    expect(style.color).toBe(asComputed(theme.palette.success.main));
    expect(style.backgroundColor).toBe(asComputed(softSignal(theme, 'success')));
    expect(style.borderRadius).toBe('50%');
  });

  it('is decoration without a label', () => {
    draw(<StatusMark tone="error" glyph="!" dataTestId="m" />);
    expect(screen.getByTestId('m')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('m')).not.toHaveAttribute('role');
  });

  it('draws neutral in the hover wash and the secondary ink', () => {
    draw(<StatusMark tone="neutral" glyph="–" dataTestId="m" />);
    const style = getComputedStyle(screen.getByTestId('m'));
    expect(style.color).toBe(asComputed(theme.palette.text.secondary));
    expect(style.backgroundColor).toBe(asComputed(theme.palette.action.hover));
  });

  it('is a solid dot in the ink without a glyph, currentColor for inherit', () => {
    draw(
      <>
        <StatusMark tone="warning" dataTestId="dot" />
        <StatusMark tone="inherit" dataTestId="inherit" />
      </>,
    );
    expect(screen.getByTestId('dot')).toBeEmptyDOMElement();
    expect(getComputedStyle(screen.getByTestId('dot')).backgroundColor).toBe(asComputed(theme.palette.warning.main));
    expect(getComputedStyle(screen.getByTestId('inherit')).backgroundColor).toBe(asComputed('currentColor'));
  });

  it('keeps the native soft opacity in step with the tokens', () => {
    expect(STATUS_MARK_SOFT_OPACITY).toBe(SOFT_SIGNAL_OPACITY);
  });

  it('sizes a glyph mark at 22 with a 13px glyph, a dot at 8, a caller size as given', () => {
    expect(statusMarkSize(undefined, '✓')).toBe(22);
    expect(statusMarkGlyphSize(22)).toBe(13);
    expect(statusMarkSize(undefined, undefined)).toBe(8);
    expect(statusMarkSize(undefined, '')).toBe(8);
    expect(statusMarkSize(30, undefined)).toBe(30);
  });
});

/** A colour as the document computes it, so the comparison ignores how it was spelled. */
function asComputed(color: string): string {
  const probe = document.createElement('span');
  probe.style.backgroundColor = color;
  probe.style.color = color;
  document.body.appendChild(probe);
  const value = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return value;
}
