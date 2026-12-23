import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Link, linkTapStyle } from './Link.native';
import type { NavigationBinding } from './Link.types.native';
import { NavigationProvider } from './navigation-context';
import { Button } from '../../form/Button/Button.native';
import { createUiTheme } from '../../../tokens/theme';

/** The label: the first text node inside the pressable, as `Button.native.test.tsx` reads it. */
const labelOf = (testId: string): HTMLElement => screen.getByTestId(testId).querySelector('div, span') as HTMLElement;

const binding: NavigationBinding = {
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useParams: () => ({}),
};

describe('Button and Link weight and minTapHeight (native)', () => {
  it('draws a bold label and a 40dp floor on a button link', () => {
    render(
      <NavigationProvider binding={binding}>
        <Link to="/config" appearance="button" weight="bold" minTapHeight={40} dataTestId="go">
          Ativar
        </Link>
      </NavigationProvider>,
    );
    const link = screen.getByTestId('go');
    expect(link).toHaveStyle({ minHeight: '40px' });
    expect(labelOf('go').style.fontWeight).toBe('700');
  });

  it('never lowers a taller size, and keeps the house weight by default', () => {
    render(
      <Button size="xl" minTapHeight={40} dataTestId="xl">
        Grande
      </Button>,
    );
    const height = Number.parseFloat(getComputedStyle(screen.getByTestId('xl')).minHeight);
    expect(height).toBeGreaterThan(40);
    expect(labelOf('xl').style.fontWeight).toBe('500');
  });
});

describe('Link appearance="text" minTapHeight (native)', () => {
  const theme = createUiTheme();

  it('grows the box to the floor around the same line, and gives the room back', () => {
    render(
      <NavigationProvider binding={binding}>
        <Link to="/x" minTapHeight={40} dataTestId="tall">x</Link>
        <Link to="/x" dataTestId="plain">x</Link>
      </NavigationProvider>,
    );
    // The inline style: jsdom computes no line height.
    const tall = screen.getByTestId('tall').style;
    const plain = screen.getByTestId('plain').style;
    for (const key of ['fontSize', 'lineHeight', 'fontWeight', 'color'] as const) expect(tall[key]).toBe(plain[key]);
    const height = [tall.paddingTop, tall.lineHeight, tall.paddingBottom].reduce((sum, px) => sum + Number.parseFloat(px), 0);
    expect(height).toBeCloseTo(40);
    expect(tall.marginTop).toBe(`-${tall.paddingTop}`);
    expect(tall.marginBottom).toBe(`-${tall.paddingBottom}`);
  });

  it('adds nothing without the floor, or under one the line already passes', () => {
    expect(linkTapStyle(theme, undefined)).toBeNull();
    expect(Math.abs(Number(linkTapStyle(theme, 20)?.paddingVertical))).toBe(0);
  });
});
