// @vitest-environment jsdom
/**
 * The network's screen skeleton (FUT-8345): the host's heading behind the
 * host's closed flag. An invented word proves the heading is config.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createWebTenantNetwork } from '../network/react';
import { TenantConfigError } from '../validate';

afterEach(cleanup);

const COPY = { heading: '«hello»' };

describe('createWebTenantNetwork', () => {
  it('shows the host heading when the flag is open', () => {
    const { NetworkScreen } = createWebTenantNetwork({ isEnabled: () => true, copy: COPY });
    render(<NetworkScreen />);
    expect(screen.getByRole('heading', { level: 1, name: '«hello»' })).toBeTruthy();
    expect(screen.getByTestId('tenant-network')).toBeTruthy();
  });

  it('renders nothing when the flag is closed, and follows the flag on the next render', () => {
    let open = false;
    const { NetworkScreen } = createWebTenantNetwork({ isEnabled: () => open, copy: COPY });
    const { container, rerender } = render(<NetworkScreen />);
    expect(container.innerHTML).toBe('');
    open = true;
    rerender(<NetworkScreen />);
    expect(screen.getByTestId('tenant-network')).toBeTruthy();
  });

  it('refuses to build without the flag or the heading', () => {
    expect(() => createWebTenantNetwork({ copy: COPY } as never)).toThrow(TenantConfigError);
    expect(() => createWebTenantNetwork({ isEnabled: () => true, copy: { heading: ' ' } })).toThrow(
      /network\.copy\.heading/,
    );
    expect(() => createWebTenantNetwork({ isEnabled: () => true } as never)).toThrow(TenantConfigError);
  });
});
