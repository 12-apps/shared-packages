/**
 * `inline`, `labelSize` and `weight="extrabold"` (FUT-7083): a status pill set in
 * a running line of text. The native half is `chip-inline.native.test.tsx`.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { afterEach, describe, expect, it } from 'vitest';

import { Chip } from '../Chip';

const theme = createTheme();

afterEach(cleanup);

const labelOf = (testId: string): HTMLElement => {
  const label = screen.getByTestId(`${testId}-label`).parentElement;
  if (!label) throw new Error(`no label element for ${testId}`);
  return label;
};

describe('Chip inline', () => {
  it('sets an outlined pill in the line: 2px ring in the label ink, raised, the gap before it, padding on the pill', () => {
    render(
      <ThemeProvider theme={theme}>
        <span>
          Pizza<Chip label="Cancelado" variant="outlined" color="danger" inline labelSize={22} weight="extrabold" dataTestId="cancelled" />
        </span>
      </ThemeProvider>,
    );
    const pill = getComputedStyle(screen.getByTestId('cancelled'));
    expect([pill.borderTopWidth, pill.borderTopColor, pill.verticalAlign, pill.marginLeft]).toEqual([
      '0.125rem', 'rgb(211, 47, 47)', '0.25rem', '0.625rem',
    ]);
    // Design px through rem, as the package writes every length (16px root).
    expect([pill.paddingLeft, pill.paddingRight, pill.height, pill.fontSize]).toEqual(['0.75rem', '0.75rem', 'auto', '1.375rem']);
    const label = getComputedStyle(labelOf('cancelled'));
    expect([label.fontWeight, label.color]).toEqual(['800', 'rgb(211, 47, 47)']);
    // jsdom cascades by source order, not specificity: the pill's label rule is read as emotion wrote it.
    const css = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
    expect(css).toMatch(/\.css-[\w-]+-MuiChip-root \.MuiChip-label\{padding-left:0px;padding-right:0px;\}/u);
  });

  it('rings a neutral inline chip in the body ink', () => {
    render(
      <ThemeProvider theme={theme}>
        <Chip label="Novo" variant="outlined" color="neutral" inline dataTestId="new" />
      </ThemeProvider>,
    );
    expect(getComputedStyle(screen.getByTestId('new')).borderTopColor).toBe('rgba(0, 0, 0, 0.87)');
  });

  it('leaves a chip in a row as it was', () => {
    render(
      <ThemeProvider theme={theme}>
        <Chip label="Rótulo" variant="outlined" dataTestId="plain" />
      </ThemeProvider>,
    );
    const pill = getComputedStyle(screen.getByTestId('plain'));
    expect([pill.borderTopWidth, pill.marginLeft, pill.height]).toEqual(['1px', '', '32px']);
    expect(getComputedStyle(labelOf('plain')).fontWeight).not.toBe('800');
  });
});
