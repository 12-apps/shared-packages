import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Linking } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Link } from './Link.native';

describe('Link (native) with no NavigationProvider above it', () => {
  beforeEach(() => {
    vi.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it.each(['text', 'button'] as const)('opens an external address through the system, as a %s', (appearance) => {
    const onClick = vi.fn();
    render(<Link to="https://example.com/ajuda" external appearance={appearance} onClick={onClick}>Ajuda</Link>);
    fireEvent.click(screen.getByRole('link', { name: 'Ajuda' }));
    expect(Linking.openURL).toHaveBeenCalledExactlyOnceWith('https://example.com/ajuda');
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])('keeps a refused address inert, external %s', (external) => {
    render(<Link to="javascript:alert(1)" external={external} dataTestId="off">X</Link>);
    const link = screen.getByTestId('off');
    expect(link).not.toHaveAttribute('href');
    fireEvent.click(link);
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it('names the missing provider for a path of the app, which only a navigator can open', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Link to="/pedidos">Pedidos</Link>)).toThrow(/useHref needs a <NavigationProvider/);
  });
});
