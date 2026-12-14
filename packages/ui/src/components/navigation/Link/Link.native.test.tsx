import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Linking } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { Link } from './Link.native';
import { LinkPortProvider } from './Link.port';

describe('Link (native)', () => {
  it('is announced as a link and goes through the host navigator', () => {
    const navigate = vi.fn();
    render(
      <LinkPortProvider port={{ navigate }}>
        <Link to="/config/caixa" replace dataTestId="go">
          Ligar
        </Link>
      </LinkPortProvider>,
    );
    expect(screen.getByTestId('go')).toHaveAttribute('role', 'link');
    fireEvent.click(screen.getByTestId('go'));
    expect(navigate).toHaveBeenCalledWith('/config/caixa', { replace: true });
  });

  it('sends an outside address to the host opener, else to the OS', () => {
    const openExternal = vi.fn();
    const { unmount } = render(
      <LinkPortProvider port={{ navigate: vi.fn(), openExternal }}>
        <Link to="https://example.com" external dataTestId="out">
          fora
        </Link>
      </LinkPortProvider>,
    );
    fireEvent.click(screen.getByTestId('out'));
    expect(openExternal).toHaveBeenCalledWith('https://example.com');
    unmount();
    const openURL = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    render(
      <Link to="https://example.com" external dataTestId="out">
        fora
      </Link>,
    );
    fireEvent.click(screen.getByTestId('out'));
    expect(openURL).toHaveBeenCalledWith('https://example.com');
  });
});
