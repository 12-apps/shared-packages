/**
 * The switcher on a device (FUT-8746): `./network/react` under the
 * `react-native` condition gives the same factory with the switcher alone,
 * drawn by `@12-apps/ui`'s native renderers. Opening it, typing and the
 * return key choose the first hit, as Enter does on the web.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createWebTenantNetwork, type TenantNetworkSwitcherCopy, type TenantNetworkSwitcherProps } from '../network/react';
import { config, fakeClient } from './network-screen-fixtures';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const WORDS: TenantNetworkSwitcherCopy = {
  title: '«title»',
  open: (name) => `«${name}, switch»`,
  search: '«search»',
  nothingFound: '«nothingFound»',
  recent: '«recent»',
  network: '«network»',
  outside: '«outside»',
  add: '«add»',
  choose: (name) => `«go ${name}»`,
};

const place = (id: string, parentId: string | null, kind: 'network' | 'group' | 'unit', name: string) => ({
  id,
  parentId,
  kind,
  name,
  address: `addr-${id}`,
  code: null,
  canManage: false,
});

const TREE = [
  place('net', null, 'network', 'Net'),
  place('east', 'net', 'group', 'East'),
  place('c2', 'east', 'unit', 'Centro'),
  place('j', 'east', 'unit', 'Jardim'),
  place('x', 'net', 'unit', 'Extra'),
];

describe('the device entry', () => {
  it('gives the switcher alone, and nothing without a switcher config', () => {
    const client = fakeClient({ places: [...TREE], truncated: false });
    const surface = createWebTenantNetwork(config(client, { switcher: { copy: WORDS } }));
    expect(Object.keys(surface)).toEqual(['Switcher']);
    expect(createWebTenantNetwork(config(client))).toEqual({});
  });

  it('opens, searches and chooses the first hit on the return key', async () => {
    const client = fakeClient({ places: [...TREE], truncated: false });
    const { Switcher } = createWebTenantNetwork(config(client, { switcher: { copy: WORDS } }));
    if (!Switcher) throw new Error('no Switcher');
    const onChoose = vi.fn<TenantNetworkSwitcherProps['onChoose']>();
    render(<Switcher current={{ id: 'x', name: 'Extra' }} onChoose={onChoose} />);
    const button = await screen.findByTestId('switcher-trigger');
    // A phone-wide window: the trigger is the place's mark, named for a screen reader.
    expect(button.getAttribute('aria-label')).toBe('«Extra, switch»');
    fireEvent.click(button);
    const search = await screen.findByLabelText('«search»');
    fireEvent.change(search, { target: { value: 'centro' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onChoose).toHaveBeenCalledWith({ id: 'c2', name: 'Centro', kind: 'unit', outside: false });
    await waitFor(() => expect(screen.queryByLabelText('«search»')).toBeNull());
  });
});
