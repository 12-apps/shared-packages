import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Link } from './Link.native';
import type { NavigationBinding } from './Link.types.native';
import { NavigationProvider } from './navigation-context';
import { Button } from '../../form/Button/Button.native';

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
