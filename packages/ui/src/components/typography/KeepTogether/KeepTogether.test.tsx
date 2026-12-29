import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { KeepTogether } from './index';

const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
/** The container query the words' own class is written in, and what it sets there. */
const queryOf = (text: string): string => {
  const own = screen.getByText(text).className.split(' ').filter(Boolean).at(-1) ?? 'none';
  return new RegExp(`@container ([^{]*)\\{\\.${own}\\{([^}]*)\\}`).exec(allCss())?.slice(1).join(' | ') ?? '';
};

describe('KeepTogether (web)', () => {
  it('is one box in the line, no wider than it, the text itself unchanged', () => {
    render(<KeepTogether>Souza - DRIVER</KeepTogether>);
    const piece = screen.getByText('Souza - DRIVER');
    expect(piece.textContent).toBe('Souza - DRIVER');
    expect(getComputedStyle(piece)).toMatchObject({ display: 'inline-block', width: 'max-content', maxWidth: '100%', overflowWrap: 'anywhere' });
  });

  it('holds from the width it is given, of the container it names', () => {
    render(
      <>
        <KeepTogether from={800}>near</KeepTogether>
        <KeepTogether from="px(640)" container="list">
          named
        </KeepTogether>
      </>,
    );
    expect(queryOf('near')).toMatch(/^\((min-width: ?|width ?>= ?)50rem\) ?\|.*inline-block.*width: ?max-content/);
    expect(queryOf('named')).toMatch(/^box-list \((min-width: ?|width ?>= ?)640px\) ?\|.*inline-block.*width: ?max-content/);
  });

  it('moves a design width with the type scale', () => {
    render(
      <ThemeProvider theme={createTheme({ typography: { fontSize: 28 } })}>
        <KeepTogether from={800}>large</KeepTogether>
      </ThemeProvider>,
    );
    expect(queryOf('large')).toContain('100rem');
  });

  it('lets go by a prop, on the element it already has', () => {
    const { rerender } = render(<KeepTogether>Souza · DRIVER</KeepTogether>);
    const piece = screen.getByText('Souza · DRIVER');
    rerender(<KeepTogether held={false}>Souza · DRIVER</KeepTogether>);
    expect(screen.getByText('Souza · DRIVER')).toBe(piece);
    // Text as any other: not a box that would still go down whole.
    const { display, overflowWrap, width } = getComputedStyle(piece);
    expect(overflowWrap).toBe('anywhere');
    expect(display).not.toBe('inline-block');
    expect(width).not.toBe('max-content');
  });

  it('lets go at every width, `from` or not, so a long word breaks in a narrow container', () => {
    render(
      <KeepTogether from={800} held={false}>
        Souza
      </KeepTogether>,
    );
    const piece = screen.getByText('Souza');
    expect(getComputedStyle(piece).overflowWrap).toBe('anywhere');
    expect(queryOf('Souza')).toBe('');
  });

  it('breaks a long word under the width it is held from, and widens no column for it', () => {
    render(<KeepTogether from={800}>Montenegro</KeepTogether>);
    // Not `anywhere`: that would let a table narrow the column to one letter.
    expect(getComputedStyle(screen.getByText('Montenegro')).overflowWrap).toBe('break-word');
    expect(queryOf('Montenegro')).toContain('overflow-wrap:anywhere');
  });
});
