// @vitest-environment jsdom
/**
 * The network's panels (FUT-8348): a new group, a group's edit with its
 * move and its confirmed delete, and the network's own name. Every write
 * goes through the host's client once, and the tree changes in place.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createWebTenantNetwork } from '../network/react';
import { config, fakeClient, refuse, type FakeClient } from './network-screen-fixtures';

afterEach(cleanup);

const mount = async (client: FakeClient = fakeClient()) => {
  const notify = vi.fn();
  const onError = vi.fn();
  const { NetworkScreen } = createWebTenantNetwork(config(client, { notify, onError }));
  render(<NetworkScreen />);
  await screen.findByTestId('tenant-network-tree');
  return { client, notify, onError };
};

const typeName = (value: string): void => {
  fireEvent.change(screen.getByRole('textbox', { name: /«(name|networkName)»/ }), { target: { value } });
};

const choose = (option: string): void => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: '«parent»' }));
  fireEvent.click(screen.getByRole('option', { name: option }));
};

const openEdit = (name: string): HTMLElement => {
  fireEvent.click(screen.getByRole('button', { name: `«edit ${name}»` }));
  return screen.getByTestId(name === 'Net' ? 'tenant-network-edit-network' : 'tenant-network-edit-group');
};

describe('new group', () => {
  const open = (): HTMLElement => {
    fireEvent.click(screen.getByTestId('tenant-network-new-group-open'));
    return screen.getByTestId('tenant-network-new-group');
  };

  it('refuses an empty name at the field, and sends nothing', async () => {
    const { client } = await mount();
    const panel = open();
    fireEvent.click(within(panel).getByTestId('tenant-network-create'));
    expect(await within(panel).findByText('«nameRequired»')).toBeTruthy();
    expect(client.writePlaces).not.toHaveBeenCalled();
  });

  it('writes one group row with the host’s address, adds it, and says so', async () => {
    const { client, notify } = await mount();
    const panel = open();
    expect(within(panel).getByText('«groupHint»')).toBeTruthy();
    typeName('  South ');
    choose('North');
    fireEvent.click(within(panel).getByTestId('tenant-network-create'));
    await waitFor(() => expect(screen.queryByTestId('tenant-network-new-group')).toBeNull());
    expect(client.writePlaces).toHaveBeenCalledTimes(1);
    expect(client.writePlaces).toHaveBeenCalledWith({
      rows: [{ kind: 'group', parentId: 'north', name: 'South', address: 'addr-north/south' }],
    });
    expect(screen.getByTestId('tenant-network-row-new-1').textContent).toContain('South');
    expect(notify).toHaveBeenCalledWith('«d.created»');
    expect(client.readTree).toHaveBeenCalledTimes(1);
  });

  it('offers the network itself as "straight in"', async () => {
    await mount();
    open();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: '«parent»' }));
    expect(screen.getByRole('option', { name: '«straight in Net»' })).toBeTruthy();
  });

  it('draws a taken name at the name field', async () => {
    const client = fakeClient();
    client.writePlaces.mockImplementationOnce(() =>
      refuse(409, [{ path: 'rows[0].address', code: 'address-taken', message: 'x' }]),
    );
    await mount(client);
    const panel = open();
    typeName('North');
    fireEvent.click(within(panel).getByTestId('tenant-network-create'));
    expect(await within(panel).findByText('«r.nameTaken»')).toBeTruthy();
    expect(screen.getByTestId('tenant-network-new-group')).toBeTruthy();
  });

  it('says the answer was lost when none came, reports it, and keeps what was typed', async () => {
    const client = fakeClient();
    const offline = new Error('offline');
    client.writePlaces.mockImplementationOnce(() => Promise.reject(offline));
    const { onError } = await mount(client);
    const panel = open();
    typeName('South');
    fireEvent.click(within(panel).getByTestId('tenant-network-create'));
    expect((await within(panel).findByTestId('tenant-network-panel-refusal')).textContent).toContain('«r.lost»');
    expect((screen.getByRole('textbox', { name: '«name»' }) as HTMLInputElement).value).toBe('South');
    expect(onError).toHaveBeenCalledWith(offline, 'tenant-network.create-group');
  });

  it('closing changes nothing', async () => {
    const { client } = await mount();
    open();
    typeName('South');
    fireEvent.click(screen.getByRole('button', { name: '«close»' }));
    await waitFor(() => expect(screen.queryByTestId('tenant-network-new-group')).toBeNull());
    expect(client.writePlaces).not.toHaveBeenCalled();
  });
});

describe('edit group', () => {
  it('sends only the changed name, and says it was saved', async () => {
    const { client, notify } = await mount();
    const panel = openEdit('Leaf');
    expect(within(panel).getByText('«0 units»')).toBeTruthy();
    expect(within(panel).getByText('«moveHint»')).toBeTruthy();
    typeName('Leaf two');
    fireEvent.click(within(panel).getByTestId('tenant-network-save'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('«d.saved»'));
    expect(client.writePlaces).toHaveBeenCalledWith({ rows: [{ id: 'leaf', name: 'Leaf two' }] });
    expect(screen.getByTestId('tenant-network-row-leaf').textContent).toContain('Leaf two');
  });

  it('a move sends only the parent, and says it was moved', async () => {
    const { client, notify } = await mount();
    const panel = openEdit('Leaf');
    choose('North A');
    fireEvent.click(within(panel).getByTestId('tenant-network-save'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('«d.moved»'));
    expect(client.writePlaces).toHaveBeenCalledWith({ rows: [{ id: 'leaf', parentId: 'north-a' }] });
    expect(screen.getByTestId('tenant-network-row-north-a').textContent).toContain('«1 units»');
  });

  it('never offers the group itself nor anything inside it', async () => {
    await mount();
    openEdit('North');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: '«parent»' }));
    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['«straight in Net»', 'Empty', 'Empty inside', 'Leaf']);
  });

  it('saving with no change closes with no call', async () => {
    const { client } = await mount();
    const panel = openEdit('Leaf');
    fireEvent.click(within(panel).getByTestId('tenant-network-save'));
    await waitFor(() => expect(screen.queryByTestId('tenant-network-edit-group')).toBeNull());
    expect(client.writePlaces).not.toHaveBeenCalled();
  });

  it('draws a refused move at "where it sits"', async () => {
    const client = fakeClient();
    client.writePlaces.mockImplementationOnce(() =>
      refuse(422, [{ path: 'rows[0].parentId', code: 'cycle', message: 'x' }]),
    );
    await mount(client);
    const panel = openEdit('Leaf');
    choose('North');
    fireEvent.click(within(panel).getByTestId('tenant-network-save'));
    expect(await within(panel).findByText('«r.badParent»')).toBeTruthy();
  });
});

describe('delete group', () => {
  it('a group with a unit cannot be deleted, and says why', async () => {
    await mount();
    const panel = openEdit('North');
    expect(within(panel).getByTestId('tenant-network-delete-blocked').textContent).toBe('«deleteBlocked»');
    expect(within(panel).queryByTestId('tenant-network-delete')).toBeNull();
  });

  it('a leaf group asks first; cancelling sends nothing', async () => {
    const { client } = await mount();
    const panel = openEdit('Leaf');
    fireEvent.click(within(panel).getByTestId('tenant-network-delete'));
    const confirm = within(panel).getByTestId('tenant-network-delete-confirm');
    expect(confirm.textContent).toContain('«delete Leaf?»');
    expect(confirm.textContent).toContain('«deleteIrreversible»');
    fireEvent.click(within(confirm).getByRole('button', { name: '«deleteCancel»' }));
    await waitFor(() => expect(within(panel).getByTestId('tenant-network-delete')).toBeTruthy());
    expect(client.deletePlace).not.toHaveBeenCalled();
  });

  it('confirming deletes with confirm, removes the group and what it held, and says so', async () => {
    const { client, notify } = await mount();
    const panel = openEdit('Empty');
    fireEvent.click(within(panel).getByTestId('tenant-network-delete'));
    const confirm = within(panel).getByTestId('tenant-network-delete-confirm');
    expect(confirm.textContent).toContain('«Empty goes with 1 groups»');
    fireEvent.click(within(confirm).getByRole('button', { name: '«deleteConfirm»' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('«d.deleted»'));
    expect(client.deletePlace).toHaveBeenCalledWith('empty', { confirm: true });
    expect(client.deletePlace).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('tenant-network-row-empty')).toBeNull();
    expect(screen.queryByTestId('tenant-network-row-empty-in')).toBeNull();
    expect(screen.queryByTestId('tenant-network-edit-group')).toBeNull();
  });

  it('a server refusal keeps the confirmation open with its words', async () => {
    const client = fakeClient();
    client.deletePlace.mockImplementationOnce(() =>
      refuse(409, [{ path: 'id', code: 'has-units', message: 'x' }]),
    );
    const { notify } = await mount(client);
    const panel = openEdit('Leaf');
    fireEvent.click(within(panel).getByTestId('tenant-network-delete'));
    const confirm = within(panel).getByTestId('tenant-network-delete-confirm');
    fireEvent.click(within(confirm).getByRole('button', { name: '«deleteConfirm»' }));
    expect(await within(confirm).findByText('«r.hasUnits»')).toBeTruthy();
    expect(screen.getByTestId('tenant-network-row-leaf')).toBeTruthy();
    expect(notify).not.toHaveBeenCalled();
  });
});

describe('edit network', () => {
  it('renames the network', async () => {
    const { client, notify } = await mount();
    const panel = openEdit('Net');
    typeName('Net two');
    fireEvent.click(within(panel).getByTestId('tenant-network-save'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('«d.saved»'));
    expect(client.writePlaces).toHaveBeenCalledWith({ rows: [{ id: 'net', name: 'Net two' }] });
    expect(screen.getByTestId('tenant-network-row-net').textContent).toContain('Net two');
  });

  it('refuses an empty name', async () => {
    const { client } = await mount();
    const panel = openEdit('Net');
    typeName('   ');
    fireEvent.click(within(panel).getByTestId('tenant-network-save'));
    expect(await within(panel).findByText('«nameRequired»')).toBeTruthy();
    expect(client.writePlaces).not.toHaveBeenCalled();
  });
});
