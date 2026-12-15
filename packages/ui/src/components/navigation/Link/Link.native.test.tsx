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
        <Link to="/settings" replace dataTestId="go">
          Open settings
        </Link>
      </LinkPortProvider>,
    );
    expect(screen.getByTestId('go')).toHaveAttribute('role', 'link');
    fireEvent.click(screen.getByTestId('go'));
    expect(navigate).toHaveBeenCalledWith('/settings', { replace: true });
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

  it('with no navigator, leaves an in-app path alone rather than handing it to the OS', () => {
    const openURL = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    render(
      <Link to="/settings" dataTestId="go">
        Open settings
      </Link>,
    );
    fireEvent.click(screen.getByTestId('go'));
    expect(openURL).not.toHaveBeenCalled();
    openURL.mockRestore();
  });

  it('handles the OS refusing an outside address instead of leaving the rejection unhandled', () => {
    // The OS answer as a promise whose handlers are watched: a refusal must be caught here.
    const answer = { then: vi.fn(), catch: vi.fn() };
    const openURL = vi.spyOn(Linking, 'openURL').mockReturnValue(answer as unknown as Promise<true>);
    render(
      <Link to="https://example.com" external dataTestId="out">
        fora
      </Link>,
    );
    fireEvent.click(screen.getByTestId('out'));
    expect(openURL).toHaveBeenCalledWith('https://example.com');
    expect(answer.catch).toHaveBeenCalledTimes(1);
    openURL.mockRestore();
  });

  it('opens nothing for a refused scheme, with a navigator or without one', () => {
    const navigate = vi.fn();
    const openExternal = vi.fn();
    const openURL = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const { unmount } = render(
      <LinkPortProvider port={{ navigate, openExternal }}>
        <Link to="javascript:alert(1)" dataTestId="in">in</Link>
        <Link to="javascript:alert(1)" external dataTestId="out">out</Link>
      </LinkPortProvider>,
    );
    fireEvent.click(screen.getByTestId('in'));
    fireEvent.click(screen.getByTestId('out'));
    unmount();
    render(<Link to="javascript:alert(1)" external dataTestId="bare">bare</Link>);
    fireEvent.click(screen.getByTestId('bare'));
    expect(navigate).not.toHaveBeenCalled();
    expect(openExternal).not.toHaveBeenCalled();
    expect(openURL).not.toHaveBeenCalled();
    openURL.mockRestore();
  });
});
