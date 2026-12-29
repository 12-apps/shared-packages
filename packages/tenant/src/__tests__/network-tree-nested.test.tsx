// @vitest-environment jsdom
/**
 * The network's tree screen on the network's one tree model (FUT-9271): a
 * unit under a unit under a unit, inside a group. The group's row and the
 * header count every unit at any depth; each unit row reads its own address,
 * with no count and no toggle, and the units under it are drawn under it.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createWebTenantNetwork, type TenantNetworkTreePlace } from '../network/react';
import { PACK, config, fakeClient } from './network-screen-fixtures';

afterEach(cleanup);

const place = (id: string, parentId: string | null, kind: TenantNetworkTreePlace['kind'], name: string): TenantNetworkTreePlace => ({
  id,
  parentId,
  kind,
  name,
  address: `addr-${id}`,
  code: null,
  canManage: false,
});

/** net › South (group) › Hotel (unit) › Rest A (unit) › Bar (unit), and Gamma beside Hotel. */
const DEEP: readonly TenantNetworkTreePlace[] = [
  place('net', null, 'network', 'Net'),
  place('south', 'net', 'group', 'South'),
  place('hotel', 'south', 'unit', 'Hotel'),
  place('rest-a', 'hotel', 'unit', 'Rest A'),
  place('bar', 'rest-a', 'unit', 'Bar'),
  place('u3', 'south', 'unit', 'Gamma'),
];

const row = (id: string): HTMLElement => screen.getByTestId(`tenant-network-row-${id}`);

describe('a unit under a unit in the tree screen (FUT-9271)', () => {
  it('counts every unit at any depth, and draws each nested unit with its address, under it, with no toggle', async () => {
    const { NetworkScreen } = createWebTenantNetwork(config(fakeClient({ places: [...DEEP], truncated: false }), { copy: PACK }));
    render(<NetworkScreen />);
    await screen.findByTestId('tenant-network-tree');
    expect(screen.getByTestId('tenant-network-units').textContent).toBe('«4 units»');
    expect(row('net').textContent).toContain('«4 units»');
    expect(row('south').textContent).toContain('«4 units»');
    for (const id of ['hotel', 'rest-a', 'bar']) {
      expect(row(id).textContent).toContain(`addr-${id}`);
      expect(row(id).textContent).not.toContain('units»');
      expect(within(row(id)).queryAllByRole('button')).toHaveLength(0);
    }
    const order = screen.getAllByTestId(/^tenant-network-row-/).map((each) => each.dataset.testid);
    expect(order).toEqual([
      'tenant-network-row-net',
      'tenant-network-row-south',
      'tenant-network-row-hotel',
      'tenant-network-row-rest-a',
      'tenant-network-row-bar',
      'tenant-network-row-u3',
    ]);

    fireEvent.click(screen.getByRole('button', { name: '«toggle South»' }));
    await waitFor(() => expect(screen.queryByTestId('tenant-network-row-bar')).toBeNull());
    await waitFor(() => expect(screen.queryByTestId('tenant-network-row-hotel')).toBeNull());
  });
});
