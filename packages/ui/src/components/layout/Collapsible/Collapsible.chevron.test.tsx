import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import * as collapsible from './index';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { emittedCss } from '../SettingCard/__tests__/emitted-css';

const { CollapsibleChevron } = collapsible;
const theme = createTheme();
const draw = (chevron: React.ReactElement) => render(<ThemeProvider theme={theme}>{chevron}</ThemeProvider>);
const chevron = (): HTMLElement => screen.getByTestId('c');

describe('CollapsibleChevron (web)', () => {
  it('points down closed and up open, on the same element', () => {
    const { rerender } = draw(<CollapsibleChevron open={false} dataTestId="c" />);
    const drawn = chevron();
    expect(getComputedStyle(drawn).transform).toBe('none');
    rerender(
      <ThemeProvider theme={theme}>
        <CollapsibleChevron open dataTestId="c" />
      </ThemeProvider>,
    );
    expect(chevron()).toBe(drawn);
    expect(getComputedStyle(drawn).transform).toBe('rotate(180deg)');
  });

  it('turns in 150 ms, and at once for a person who asked for less motion', () => {
    draw(<CollapsibleChevron open dataTestId="c" />);
    expect(getComputedStyle(chevron()).transition).toContain('transform 150ms');
    expect(emittedCss(chevron())).toMatch(/@media \(prefers-reduced-motion: ?reduce\)\{[^}]*transition:none/u);
  });

  it('is 20px in the quiet text ink, a drawing no screen reader reads', () => {
    draw(<CollapsibleChevron open={false} dataTestId="c" />);
    expect(getComputedStyle(chevron()).fontSize).toBe('1.25rem');
    expect(emittedCss(chevron()).replace(/\s/gu, '')).toContain(`color:${theme.palette.text.secondary.replace(/\s/gu, '')}`);
    expect(chevron()).toHaveAttribute('aria-hidden', 'true');
    expect(chevron()).toHaveAttribute('data-icon', 'ExpandMore');
    expect(chevron()).not.toHaveAttribute('open');
  });

  it('takes a size and a colour of its own', () => {
    draw(<CollapsibleChevron open={false} size="md" color="primary" dataTestId="c" />);
    expect(getComputedStyle(chevron()).fontSize).toBe('1.5rem');
    expect(emittedCss(chevron())).toContain(theme.palette.primary.main);
  });
});
