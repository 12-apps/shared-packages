import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import type { BoxProps } from './Box.types';

/** `columns={{ min }}`: as many equal columns as fit (FUT-7354, FUT-7355), web half. */

/** Compiled, never rendered: `pnpm check-types` fails when a marked line starts to compile. */
export function typed(): React.ReactElement {
  return (
    <>
      <Box columns={{ min: '11em', atLeast: 2 }} below={{ width: 300, columns: { min: 120 } }} />
      {/* @ts-expect-error a column needs a width to be counted by */}
      <Box columns={{ atLeast: 2 }} />
      <Box columns={{ min: '4.25em + 11px', atMost: 3 }} />
      {/* @ts-expect-error a design px or an em, never another CSS length */}
      <Box columns={{ min: '11rem' }} />
    </>
  );
}

const draw = (props: Omit<Partial<BoxProps>, 'ref'>, theme = createTheme()) =>
  render(<ThemeProvider theme={theme}><Box dataTestId="grid" {...props} /></ThemeProvider>);
/** What emotion wrote for the box's own classes: jsdom drops a track list it cannot parse. */
const css = (): string => {
  const all = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
  return [...screen.getByTestId('grid').classList].flatMap((name) => all.match(new RegExp(`\\.${name}\\{[^}]*\\}`, 'gu')) ?? []).join('\n');
};

describe('Box columns={{ min }} (web)', () => {
  it('fills the row with columns of that em, never fewer than atLeast', () => {
    draw({ columns: { min: '11em', atLeast: 2 }, columnGap: 2, rowGap: 3 });
    expect(css()).toContain('grid-template-columns:repeat(auto-fill, minmax(min(calc((100% - 16px) / 2), 11em), 1fr));');
    expect(screen.getByTestId('grid')).toHaveStyle({ display: 'grid', columnGap: '16px', rowGap: '24px' });
  });

  it('takes the gaps between atLeast columns off, from gap where there is no columnGap', () => {
    draw({ columns: { min: '11em', atLeast: 3 }, gap: 1 });
    expect(css()).toContain('minmax(min(calc((100% - 16px) / 3), 11em), 1fr)');
  });

  it('follows the theme\'s spacing and type scale', () => {
    draw({ columns: { min: 120, atLeast: 2 }, gap: 1 }, createTheme({ spacing: 10, typography: { fontSize: 28 } }));
    expect(css()).toContain('minmax(min(calc((100% - 10px) / 2), 15rem), 1fr)');
  });

  it('with no atLeast, keeps one column that never overflows a narrower box', () => {
    draw({ columns: { min: 120 }, gap: 1 });
    expect(css()).toContain('grid-template-columns:repeat(auto-fill, minmax(min(100%, 7.5rem), 1fr));');
  });

  it.each([0, -2, Number.NaN])('reads atLeast %s as one', (atLeast) => {
    draw({ columns: { min: 120, atLeast } });
    expect(css()).toContain('minmax(min(100%, 7.5rem), 1fr)');
  });

  it('reads atLeast as a whole number', () => {
    draw({ columns: { min: 120, atLeast: 2.9 } });
    expect(css()).toContain('minmax(min(calc((100% - 0px) / 2), 7.5rem), 1fr)');
  });

  it('takes a min of so many em and px more, the px as they are', () => {
    draw({ columns: { min: '4.25em + 11px' } });
    expect(css()).toContain('grid-template-columns:repeat(auto-fill, minmax(min(100%, calc(4.25em + 11px)), 1fr));');
  });

  it('never draws more than atMost: a column over the share one more would leave', () => {
    draw({ columns: { min: '4.25em + 11px', atMost: 3 } });
    expect(css()).toContain('grid-template-columns:repeat(auto-fill, minmax(min(100%, max(25.01%, calc(4.25em + 11px))), 1fr));');
  });

  it('atMost holds a px min and an em the same way, and atLeast wins over it', () => {
    draw({ columns: { min: 120, atLeast: 2, atMost: 1 }, gap: 1 });
    expect(css()).toContain('minmax(min(calc((100% - 8px) / 2), max(50.01%, 7.5rem)), 1fr)');
  });

  it.each([0, Number.NaN])('reads atMost %s as one column', (atMost) => {
    draw({ columns: { min: '11em', atMost } });
    expect(css()).toContain('minmax(min(100%, max(50.01%, 11em)), 1fr)');
  });

  it('works under below, with the box\'s own gap', () => {
    draw({ columns: 4, columnGap: 2, below: { width: 400, columns: { min: '11em', atLeast: 2 } } });
    const all = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
    expect(all).toMatch(/@container \(width < 25rem\)\{\.[\w-]+\{grid-template-columns:repeat\(auto-fill, minmax\(min\(calc\(\(100% - 16px\) \/ 2\), 11em\), 1fr\)\);\}\}/u);
  });
});
