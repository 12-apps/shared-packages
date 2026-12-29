import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Progress } from './Progress';

const theme = createTheme();
const inTheme = (ui: React.ReactElement): React.ReactElement => (
  <ThemeProvider theme={theme}>{ui}</ThemeProvider>
);
const track = (): HTMLElement => screen.getByTestId('progress-linear');
const bars = (): NodeListOf<HTMLElement> => track().querySelectorAll('.MuiLinearProgress-bar');
const barStyle = (): CSSStyleDeclaration => getComputedStyle(bars()[0] as HTMLElement);
const css = (): string =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .map((rule) => rule.cssText)
    .join('\n');
const hex = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};

describe('Progress that fills by itself (web)', () => {
  // First on purpose: React reports an unknown prop once per name.
  it('keeps its own props off the element', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      render(inTheme(<Progress fillMs={3000} paused track="divider" />));
      for (const name of ['fillms', 'paused', 'track']) expect(track()).not.toHaveAttribute(name);
      expect(logged).not.toHaveBeenCalled();
    } finally {
      logged.mockRestore();
    }
  });

  it('draws one bar that runs once over the time asked for', () => {
    render(inTheme(<Progress fillMs={3000} />));
    expect(bars()).toHaveLength(1);
    expect(barStyle().animation).toMatch(/3000ms linear forwards/);
    expect(barStyle().animationPlayState).not.toBe('paused');
    expect(barStyle().transition).toBe('none');
    expect(barStyle().borderRadius).toBe('0');
  });

  it('holds the same animation while paused, in the secondary text colour, and lets it go on', () => {
    const view = render(inTheme(<Progress fillMs={3000} />));
    const running = barStyle().animation;
    const drawn = bars()[0];
    view.rerender(inTheme(<Progress fillMs={3000} paused />));
    expect(barStyle().animationPlayState).toBe('paused');
    expect(barStyle().animation).toContain(running.split(' ')[0]);
    expect(barStyle().background).toBe(hex(theme.palette.text.secondary));
    view.rerender(inTheme(<Progress fillMs={3000} />));
    expect(bars()[0]).toBe(drawn);
    expect(barStyle().animation).toBe(running);
    expect(barStyle().animationPlayState).not.toBe('paused');
  });

  it('steps once a second for someone who asked for less motion', () => {
    render(inTheme(<Progress fillMs={7000} />));
    expect(css()).toMatch(/prefers-reduced-motion: reduce[\s\S]*steps\(7\)/);
  });

  it('takes at least one step when the time is under a second', () => {
    render(inTheme(<Progress fillMs={200} />));
    expect(css()).toContain('steps(1)');
  });

  it('is hidden and reports no value, and a caller can name it instead', () => {
    const view = render(inTheme(<Progress fillMs={3000} value={40} />));
    expect(track()).toHaveAttribute('aria-hidden', 'true');
    expect(track()).not.toHaveAttribute('aria-valuenow');
    view.rerender(inTheme(<Progress fillMs={3000} aria-hidden={false} aria-label="Next" />));
    expect(screen.getByRole('progressbar', { name: 'Next' })).toBe(track());
  });

  it('draws the track in the divider or in a named colour', () => {
    const view = render(inTheme(<Progress fillMs={3000} track />));
    expect(getComputedStyle(track()).backgroundColor).toBe(hex(theme.palette.divider));
    view.rerender(inTheme(<Progress fillMs={3000} track="danger" />));
    expect(getComputedStyle(track()).backgroundColor).toBe(hex(theme.palette.error.main));
  });

  it('draws a bar with a value as before, whatever track and paused say', () => {
    const view = render(inTheme(<Progress value={40} />));
    const plain = view.container.innerHTML;
    view.rerender(inTheme(<Progress value={40} track paused />));
    expect(view.container.innerHTML).toBe(plain);
  });
});
