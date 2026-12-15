import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Link } from './Link';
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
