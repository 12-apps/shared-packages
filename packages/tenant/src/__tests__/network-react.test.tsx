// @vitest-environment jsdom
/**
 * The network's screen (FUT-8345, grown by FUT-8348 and FUT-8349): the host's heading
 * behind the host's closed flag, and the config it refuses to build without.
 * An invented word proves the heading is config.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createWebTenantNetwork } from '../network/react';
import { TenantConfigError } from '../validate';
import { PACK, STORES, STORE_PACK, config, fakeClient } from './network-screen-fixtures';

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

  it('names each missing piece of the stores: a word, a sentence, the address functions, the address check', () => {
    const client = fakeClient();
    const build = (stores: unknown, withClient: unknown = client): (() => unknown) => () =>
      createWebTenantNetwork({ ...config(withClient as never), stores } as never);
    expect(build(STORES)).not.toThrow();
    expect(build(undefined)).not.toThrow();
    expect(build('stores')).toThrow(/network\.stores/);
    expect(build({ ...STORES, copy: { ...STORE_PACK, addStore: ' ' } })).toThrow(/network\.stores\.copy\.addStore/);
    expect(build({ ...STORES, copy: { ...STORE_PACK, addressFree: 'free' } })).toThrow(
      /network\.stores\.copy\.addressFree/,
    );
    expect(build({ ...STORES, copy: undefined })).toThrow(/network\.stores\.copy/);
    expect(build({ ...STORES, addressFor: undefined })).toThrow(/network\.stores\.addressFor/);
    expect(build({ ...STORES, normalizeAddress: 'x' })).toThrow(/network\.stores\.normalizeAddress/);
    expect(build(STORES, { ...client, checkAddress: undefined })).toThrow(/network\.client\.checkAddress/);
    expect(build(STORES, { ...client, checkAddress: undefined })).toThrow(TenantConfigError);
  });
});
