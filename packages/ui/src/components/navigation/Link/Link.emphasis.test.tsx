import { createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Link, linkTapStyles } from './Link';
import type { NavigationBinding } from './Link.types';
import { NavigationProvider } from './navigation-context';

const binding: NavigationBinding = {
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useParams: () => ({}),
  useHref: (to) => `/admin${to}`,
};

describe('Link appearance="button" weight and minTapHeight (web)', () => {
  it('is the solid house button as an anchor, its label bold', () => {
    render(
      <NavigationProvider binding={binding}>
        <Link to="/config/caixa" appearance="button" variant="solid" size="md" weight="bold" minTapHeight={40} dataTestId="go">
          Ativar o caixa
        </Link>
      </NavigationProvider>,
    );
    const link = screen.getByTestId('go');
    expect(link.tagName).toBe('A');
    expect(link).toHaveAttribute('href', '/admin/config/caixa');
    expect(link).toHaveAttribute('data-variant', 'solid');
    expect(link).toHaveStyle({ fontWeight: '700' });
  });

  it('keeps the house weight when none is asked', () => {
    render(
      <NavigationProvider binding={binding}>
        <Link to="/x" appearance="button" dataTestId="plain">
          x
        </Link>
      </NavigationProvider>,
    );
    expect(screen.getByTestId('plain')).toHaveStyle({ fontWeight: '500' });
  });
});

describe('Link appearance="text" minTapHeight (web)', () => {
  it('grows only the box: the type is a plain text link\'s, and none of it reaches the DOM', () => {
    render(
      <NavigationProvider binding={binding}>
        <Link to="/x" minTapHeight={40} dataTestId="tall">x</Link>
        <Link to="/x" dataTestId="plain">x</Link>
      </NavigationProvider>,
    );
    const tall = screen.getByTestId('tall');
    const plain = getComputedStyle(screen.getByTestId('plain'));
    const style = getComputedStyle(tall);
    for (const key of ['fontSize', 'lineHeight', 'fontWeight', 'display', 'color'] as const) expect(style[key]).toBe(plain[key]);
    expect(tall).not.toHaveAttribute('mintapheight');
    // Only the one that asks takes the padding's class.
    expect(tall.className).not.toBe(screen.getByTestId('plain').className);
  });

  it('pads up to the floor and gives the room back, through the type scale', () => {
    expect(linkTapStyles(40)(createTheme())).toEqual({
      paddingBlock: 'max(0px, (2.5rem - 1em) / 2)',
      marginBlock: 'calc(-1 * max(0px, (2.5rem - 1em) / 2))',
    });
  });
});
