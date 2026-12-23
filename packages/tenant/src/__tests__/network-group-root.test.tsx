// @vitest-environment jsdom
/**
 * A caller whose grant is on a group (FUT-8348 round 1, C1-1): the read
 * answers that group and what is under it (D5's `placesBelow(grantedId)`), so
 * the group is a top row whose parent is not in the list. Every act stays
 * inside it, as it does inside a network.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createWebTenantNetwork } from '../network/react';
import type { TenantNetworkTreePlace } from '../network/react';
import { PLACES, config, fakeClient } from './network-screen-fixtures';

afterEach(cleanup);

const leaf = PLACES.find((place) => place.id === 'leaf') as TenantNetworkTreePlace;

/** Granted at "north": north, u1, north-a, u2, and an empty group north-b. */
const GROUP_ROOTED: readonly TenantNetworkTreePlace[] = [
  ...PLACES.filter((place) => ['north', 'u1', 'north-a', 'u2'].includes(place.id)),
  { ...leaf, id: 'north-b', parentId: 'north', name: 'North B', address: 'addr-north-b' },
];

const mount = async () => {
  const client = fakeClient({ places: [...GROUP_ROOTED], truncated: false });
  const notify = vi.fn();
  const { NetworkScreen } = createWebTenantNetwork(config(client, { notify }));
  render(<NetworkScreen />);
  await screen.findByTestId('tenant-network-tree');
  return { client, notify };
};

const options = (): string[] => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: '«parent»' }));
  return screen.getAllByRole('option').map((option) => option.textContent ?? '');
};

describe('a tree rooted at a granted group', () => {
  it('opens the granted group’s edit, with no move for the granted group itself', async () => {
    await mount();
    fireEvent.click(screen.getByRole('button', { name: '«edit North»' }));
    const panel = await screen.findByTestId('tenant-network-edit-group');
    expect((within(panel).getByRole('textbox', { name: '«name»' }) as HTMLInputElement).value).toBe('North');
    expect(within(panel).getByTestId('tenant-network-delete-blocked')).toBeTruthy();
    await waitFor(() => expect(within(panel).queryByRole('combobox', { name: '«parent»' })).toBeNull());
    await waitFor(() => expect(within(panel).queryByText('«moveHint»')).toBeNull());
  });

  it('moves a group inside the granted group’s subtree', async () => {
    const { client, notify } = await mount();
    fireEvent.click(screen.getByRole('button', { name: '«edit North B»' }));
    const panel = await screen.findByTestId('tenant-network-edit-group');
    expect(options()).toEqual(['North', 'North A']);
    fireEvent.click(screen.getByRole('option', { name: 'North A' }));
    fireEvent.click(within(panel).getByTestId('tenant-network-save'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('«d.moved»'));
    expect(client.writePlaces).toHaveBeenCalledWith({ rows: [{ id: 'north-b', parentId: 'north-a' }] });
  });

  it('offers Novo grupo under the granted group', async () => {
    const { client, notify } = await mount();
    fireEvent.click(screen.getByTestId('tenant-network-new-group-open'));
    const panel = await screen.findByTestId('tenant-network-new-group');
    expect(options()).toEqual(['North', 'North A', 'North B']);
    fireEvent.click(screen.getByRole('option', { name: 'North' }));
    fireEvent.change(within(panel).getByRole('textbox', { name: '«name»' }), { target: { value: 'South' } });
    fireEvent.click(within(panel).getByTestId('tenant-network-create'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('«d.created»'));
    expect(client.writePlaces).toHaveBeenCalledWith({
      rows: [{ kind: 'group', parentId: 'north', name: 'South', address: 'addr-north/south' }],
    });
  });
});
