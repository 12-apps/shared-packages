// @vitest-environment jsdom
/**
 * The network's tree (FUT-8348): its rows at any depth, its own loading,
 * error and empty states, the open-and-close toggles, the controls a caller
 * sees only where it may act, and a second vocabulary.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createWebTenantNetwork, type TenantNetworkCopy } from '../network/react';
import { PACK, PLACES, config, fakeClient, refuse } from './network-screen-fixtures';

afterEach(cleanup);

const mount = (client = fakeClient(), copy: TenantNetworkCopy = PACK) => {
  const { NetworkScreen } = createWebTenantNetwork(config(client, { copy }));
  return render(<NetworkScreen />);
};

const row = (id: string): HTMLElement => screen.getByTestId(`tenant-network-row-${id}`);

describe('the tree', () => {
  it('draws the network, its groups and units at any depth, each with its line', async () => {
    mount();
    expect(screen.getByTestId('tenant-network-loading')).toBeTruthy();
    await screen.findByTestId('tenant-network-tree');
    expect(screen.getByTestId('tenant-network-units').textContent).toBe('«3 units»');
    expect(row('net').textContent).toContain('Net');
    expect(row('net').textContent).toContain('«3 units»');
    expect(row('north').textContent).toContain('«2 units»');
    expect(row('north-a').textContent).toContain('«1 units»');
    expect(row('u2').textContent).toContain('addr-u2 · 014');
    expect(row('u1').textContent).toContain('addr-u1');
    expect(row('u1').textContent).not.toContain('·');
    // A unit has no toggle, and no edit while the host has not turned the units on.
    expect(within(row('u1')).queryAllByRole('button')).toHaveLength(0);
  });

  it('draws the rows inside one bordered card, a unit name at medium and a group name at semibold (FUT-9277)', async () => {
    mount();
    const tree = await screen.findByTestId('tenant-network-tree');
    expect(screen.getByTestId('tenant-network-tree-card').contains(tree)).toBe(true);
    // The outlined card draws a hairline border; an elevated one draws none.
    const card = getComputedStyle(screen.getByTestId('tenant-network-tree-card'));
    expect([card.borderTopStyle, card.borderTopWidth]).toEqual(['solid', '1px']);
    const weight = (id: string, name: string): string =>
      getComputedStyle(within(row(id)).getByText(name)).fontWeight;
    expect(weight('u1', 'Unit one')).toBe('500');
    expect(weight('north', 'North')).toBe('600');
  });

  it('closes and opens a group in place, saying which way it is', async () => {
    mount();
    const toggle = await screen.findByRole('button', { name: '«toggle North»' });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(toggle);
    await waitFor(() => expect(screen.queryByTestId('tenant-network-row-u1')).toBeNull());
    await waitFor(() => expect(screen.queryByTestId('tenant-network-row-u2')).toBeNull());
    expect(screen.getByRole('button', { name: '«toggle North»' }).getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: '«toggle North»' }));
    expect(row('u2')).toBeTruthy();
  });

  it('offers edit and a new group only where the caller manages the place', async () => {
    const places = PLACES.map((place) => ({ ...place, canManage: place.id === 'north' }));
    mount(fakeClient({ places, truncated: false }));
    await screen.findByTestId('tenant-network-tree');
    await waitFor(() => expect(screen.queryByRole('button', { name: '«edit Net»' })).toBeNull());
    expect(screen.getByRole('button', { name: '«edit North»' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: '«edit North A»' })).toBeNull());
    expect(screen.getByTestId('tenant-network-new-group-open')).toBeTruthy();
  });

  it('offers no action at all to a caller who only reads', async () => {
    const places = PLACES.map((place) => ({ ...place, canManage: false }));
    mount(fakeClient({ places, truncated: false }));
    await screen.findByTestId('tenant-network-tree');
    expect(screen.queryAllByRole('button', { name: /«edit/ })).toHaveLength(0);
    await waitFor(() => expect(screen.queryByTestId('tenant-network-new-group-open')).toBeNull());
  });

  it('says when the server cut the list', async () => {
    mount(fakeClient({ places: [...PLACES], truncated: true }));
    expect((await screen.findByTestId('tenant-network-truncated')).textContent).toContain('«truncated»');
  });

  it('draws a place whose parent was cut as a top row, not nowhere', async () => {
    mount(fakeClient({ places: PLACES.filter((place) => place.id !== 'north'), truncated: true }));
    await screen.findByTestId('tenant-network-tree');
    expect(row('north-a')).toBeTruthy();
    expect(row('u1')).toBeTruthy();
  });
});

describe('the tree’s own states', () => {
  it('shows its empty state when there is no place', async () => {
    mount(fakeClient({ places: [], truncated: false }));
    expect((await screen.findByTestId('tenant-network-empty')).textContent).toContain('«emptyTitle»');
  });

  it('a refused read says so, with no retry', async () => {
    const client = fakeClient();
    client.readTree.mockImplementation(() => refuse(403, [{ path: 'id', code: 'forbidden', message: 'no' }]));
    mount(client);
    const error = await screen.findByTestId('tenant-network-error');
    expect(error.textContent).toContain('«readForbidden»');
    await waitFor(() => expect(within(error).queryByRole('button')).toBeNull());
  });

  it('a failed read says so, and retrying reads again', async () => {
    const client = fakeClient();
    client.readTree.mockImplementationOnce(() => refuse(500));
    mount(client);
    expect((await screen.findByTestId('tenant-network-error')).textContent).toContain('«readFailed»');
    fireEvent.click(screen.getByRole('button', { name: '«retry»' }));
    await screen.findByTestId('tenant-network-tree');
    expect(client.readTree).toHaveBeenCalledTimes(2);
  });

  it('a read with no answer says it was lost, reports it, and can retry', async () => {
    const client = fakeClient();
    const offline = new Error('offline');
    client.readTree.mockImplementationOnce(() => Promise.reject(offline));
    const onError = vi.fn();
    const { NetworkScreen } = createWebTenantNetwork(config(client, { onError }));
    render(<NetworkScreen />);
    expect((await screen.findByTestId('tenant-network-error')).textContent).toContain('«r.lost»');
    expect(onError).toHaveBeenCalledWith(offline, 'tenant-network.read');
    expect(screen.getByRole('button', { name: '«retry»' })).toBeTruthy();
  });
});

describe('another vocabulary', () => {
  it('draws every word from the pack it is given, and none of its own', async () => {
    const other: TenantNetworkCopy = {
      ...PACK,
      heading: 'Chain sites',
      unitCount: (count) => `${count} sites`,
      toggle: (name) => `Fold ${name}`,
      edit: 'Change',
      editLabel: (name) => `Change ${name}`,
      newGroup: 'New cluster',
    };
    mount(fakeClient(), other);
    await screen.findByTestId('tenant-network-tree');
    expect(screen.getByRole('heading', { level: 1, name: 'Chain sites' })).toBeTruthy();
    expect(screen.getByTestId('tenant-network-units').textContent).toBe('3 sites');
    expect(screen.getByRole('button', { name: 'Fold North' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Change North' }).textContent).toBe('Change');
    expect(screen.getByTestId('tenant-network-new-group-open').textContent).toBe('New cluster');
    await waitFor(() => expect(document.body.textContent).not.toMatch(/«(heading|edit|newGroup)»/));
  });
});
