import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AnimatedIcon } from './AnimatedIcon';
import type { AnimatedIconProps } from './AnimatedIcon.types';

const draw = (props: Partial<AnimatedIconProps> = {}): HTMLElement => {
  render(
    <ThemeProvider theme={createTheme()}>
      <AnimatedIcon variant="ringing" size="content" duration={2.2} dataTestId="moving" {...props}>
        <svg data-testid="glyph" width={22} height={22} />
      </AnimatedIcon>
    </ThemeProvider>,
  );
  return screen.getByTestId(props.dataTestId ?? 'moving');
};

const css = (): string => [...document.querySelectorAll('style')].map((sheet) => sheet.textContent + [...(sheet.sheet?.cssRules ?? [])].map((rule) => rule.cssText).join('')).join('');

describe('AnimatedIcon size="content" (web)', () => {
  it('moves what it holds and gives it no size, ink, pointer or shadow', () => {
    const style = getComputedStyle(draw());
    expect(style.animation).toMatch(/2\.2s ease-in-out infinite/);
    for (const key of ['width', 'height', 'cursor', 'box-shadow', 'transition', 'border-radius']) expect(style.getPropertyValue(key), key).toMatch(/^(auto|none|all|)$/);
    expect(getComputedStyle(screen.getByTestId('glyph')).width).not.toBe('28px');
  });

  it('has a role only when it is named', () => {
    expect(draw()).not.toHaveAttribute('role');
    expect(draw({ dataTestId: 'named', 'aria-label': 'Atrasado' })).toBe(screen.getByRole('img', { name: 'Atrasado' }));
  });

  it('swings 12 degrees at most, late in the lap, and stands still under reduced motion', () => {
    draw();
    expect(css()).toMatch(/82%\s*\{[^}]*rotate\(-12deg\)/);
    expect(css()).toMatch(/prefers-reduced-motion: ?reduce\)\s*\{[^}]*[;{]\s*animation: ?none/);
  });

  it('runs no animation for the variant none', () => {
    expect(getComputedStyle(draw({ variant: 'none' })).animation).toBe('none');
  });
});
