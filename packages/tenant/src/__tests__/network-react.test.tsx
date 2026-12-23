// @vitest-environment jsdom
/**
 * The network's screen (FUT-8345, grown by FUT-8348): the host's heading
 * behind the host's closed flag, and the config it refuses to build without.
 * An invented word proves the heading is config.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createWebTenantNetwork } from '../network/react';
import { TenantConfigError } from '../validate';
import { PACK, config, fakeClient } from './network-screen-fixtures';

afterEach(cleanup);

describe('createWebTenantNetwork', () => {
  it('shows the host heading when the flag is open', () => {
    const { NetworkScreen } = createWebTenantNetwork(config(fakeClient()));
    render(<NetworkScreen />);
    expect(screen.getByRole('heading', { level: 1, name: '«heading»' })).toBeTruthy();
    expect(screen.getByTestId('tenant-network')).toBeTruthy();
  });

  it('renders nothing when the flag is closed, and follows the flag on the next render', () => {
    let open = false;
    const { NetworkScreen } = createWebTenantNetwork(config(fakeClient(), { isEnabled: () => open }));
    const { container, rerender } = render(<NetworkScreen />);
    expect(container.innerHTML).toBe('');
    open = true;
    rerender(<NetworkScreen />);
    expect(screen.getByTestId('tenant-network')).toBeTruthy();
  });

  it('refuses to build without the flag or the heading', () => {
    const client = fakeClient();
    expect(() => createWebTenantNetwork({ ...config(client), isEnabled: undefined } as never)).toThrow(TenantConfigError);
    expect(() => createWebTenantNetwork(config(client, { copy: { ...PACK, heading: ' ' } }))).toThrow(
      /network\.copy\.heading/,
    );
    expect(() => createWebTenantNetwork({ ...config(client), copy: undefined } as never)).toThrow(TenantConfigError);
  });

  it('names each missing piece: a word, a sentence function, the client, the toast, the address', () => {
    const client = fakeClient();
    const without = (key: string, value: unknown = undefined): (() => unknown) => () =>
      createWebTenantNetwork({ ...config(client), [key]: value } as never);
    expect(() => createWebTenantNetwork(config(client, { copy: { ...PACK, unitCount: 'n' as never } }))).toThrow(
      /network\.copy\.unitCount/,
    );
    expect(() =>
      createWebTenantNetwork(config(client, { copy: { ...PACK, refusals: { ...PACK.refusals, lost: '' } } })),
    ).toThrow(/network\.copy\.refusals\.lost/);
    expect(() => createWebTenantNetwork(config(client, { copy: { ...PACK, done: undefined as never } }))).toThrow(
      /network\.copy\.done/,
    );
    expect(without('client')).toThrow(/network\.client/);
    expect(without('client', { readTree: () => null })).toThrow(/network\.client\.writePlaces/);
    expect(without('notify')).toThrow(/network\.notify/);
    expect(without('addressFor')).toThrow(/network\.addressFor/);
    expect(without('onError')).toThrow(/network\.onError/);
  });
});
