import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Sidebar } from './Sidebar';
import type { SidebarProps } from './Sidebar.types';

const themeOf = (mode: 'light' | 'dark') => createTheme({ palette: { mode } });

const styleOf = (props: Partial<SidebarProps>, mode: 'light' | 'dark' = 'light'): CSSStyleDeclaration => {
  render(
    <ThemeProvider theme={themeOf(mode)}>
      <Sidebar {...props}>corpo</Sidebar>
    </ThemeProvider>,
  );
  return window.getComputedStyle(screen.getByTestId('sidebar'));
};

/** A colour as the DOM writes it, for comparing with a computed one. */
const asCss = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};

describe('Sidebar (web): fixed', () => {
  it.each([
    ['left', 'right'],
    ['right', 'left'],
  ] as const)('on the %s draws its line on its %s edge alone', (position, edge) => {
    const style = styleOf({ position });
    expect(style.getPropertyValue(`border-${edge}-width`)).toBe('1px');
    expect(style.getPropertyValue(`border-${edge}-style`)).toBe('solid');
    expect(style.getPropertyValue(`border-${position}-style`)).not.toBe('solid');
  });
});

describe('Sidebar (web): floating', () => {
  it.each(['light', 'dark'] as const)('covers the page with the paper of the %s theme', (mode) => {
    const { palette } = themeOf(mode);
    expect(styleOf({ variant: 'floating' }, mode).backgroundColor).toBe(asCss(palette.background.paper));
  });

  it('takes its height from the top and the bottom, so the footer stays in the window', () => {
    expect(styleOf({ variant: 'floating' })).toMatchObject({ height: 'auto', top: '16px', bottom: '16px' });
  });

  it('lets a ground given in `style` win', () => {
    expect(styleOf({ variant: 'floating', style: { backgroundColor: 'rgb(1, 2, 3)' } }).backgroundColor).toBe('rgb(1, 2, 3)');
  });

  it('lets a ground given by a class win', () => {
    const sheet = document.createElement('style');
    sheet.textContent = '.da-loja { background-color: rgb(1, 2, 3); }';
    document.head.prepend(sheet);
    const { backgroundColor } = styleOf({ variant: 'floating', className: 'da-loja' });
    sheet.remove();
    expect(backgroundColor).toBe('rgb(1, 2, 3)');
  });
});
