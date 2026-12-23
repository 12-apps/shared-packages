// @vitest-environment jsdom
/**
 * The network's store panels (FUT-8349): "Adicionar loja" with its address
 * proposed from the name and checked live, and a store's edit with its code
 * and its move. Each write goes through the host's client once, the tree
 * changes in place, and every word is the host's.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createWebTenantNetwork } from '../network/react';
import { STORES, config, fakeClient, refuse, type FakeClient } from './network-screen-fixtures';

afterEach(cleanup);

const LIVE = { timeout: 2000 };

const mount = async (client: FakeClient = fakeClient()) => {
  const notify = vi.fn();
  const onError = vi.fn();
  const { NetworkScreen } = createWebTenantNetwork(config(client, { notify, onError, stores: STORES }));
  render(<NetworkScreen />);
  await screen.findByTestId('tenant-network-tree');
  return { client, notify, onError };
};

const field = (name: string): HTMLInputElement => screen.getByRole('textbox', { name }) as HTMLInputElement;
const type = (name: string, value: string): void => {
  fireEvent.change(field(name), { target: { value } });
};

const choose = (option: string): void => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: '«parent»' }));
  fireEvent.click(screen.getByRole('option', { name: option }));
};

const openNew = (): HTMLElement => {
  fireEvent.click(screen.getByTestId('tenant-network-new-store-open'));
  return screen.getByTestId('tenant-network-new-store');
};

const create = (panel: HTMLElement): void => {
  fireEvent.click(within(panel).getByTestId('tenant-network-create-store'));
};

const openEdit = (name: string): HTMLElement => {
  fireEvent.click(screen.getByRole('button', { name: `«edit ${name}»` }));
  return screen.getByTestId('tenant-network-edit-store');
};

const save = (panel: HTMLElement): void => {
  fireEvent.click(within(panel).getByTestId('tenant-network-save'));
};

describe('the toolbar', () => {
  it('offers "add store" next to "new group" only when the host turned the stores on', async () => {
    const { NetworkScreen } = createWebTenantNetwork(config(fakeClient()));
    const { unmount } = render(<NetworkScreen />);
    await screen.findByTestId('tenant-network-tree');
    expect(screen.getByTestId('tenant-network-new-group-open')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('tenant-network-new-store-open')).toBeNull());
    await waitFor(() => expect(screen.queryByRole('button', { name: '«edit Unit one»' })).toBeNull());
    unmount();
    await mount();
    expect(screen.getByTestId('tenant-network-new-store-open').textContent).toBe('«addStore»');
    expect(screen.getByRole('button', { name: '«edit Unit one»' })).toBeTruthy();
  });
});

describe('new store', () => {
  it('proposes the address from the name, asks once the typing stops, and says it is free', async () => {
    const { client } = await mount();
    const panel = openNew();
    expect(within(panel).getByText('«storeHint»')).toBeTruthy();
    expect(within(panel).getByText('«prefix»')).toBeTruthy();
    expect(field('«storeName»').placeholder).toBe('«storeNamePlaceholder»');
    type('«storeName»', 'Lourdes');
    await waitFor(() => expect(field('«address»').value).toBe('shop-lourdes'));
    const free = await within(panel).findByTestId('tenant-network-address-free', {}, LIVE);
    expect(free.textContent).toBe('«shop-lourdes is free»');
    expect(free.getAttribute('role')).toBe('status');
    expect(client.checkAddress).toHaveBeenLastCalledWith({ parentId: 'net', address: 'shop-lourdes' });
  });

  it('keeps a typed address, made an address by the host, when the name changes after it', async () => {
    await mount();
    openNew();
    type('«storeName»', 'Lourdes');
    type('«address»', 'Minha Loja');
    await waitFor(() => expect(field('«address»').value).toBe('minha-loja'));
    type('«storeName»', 'Lourdes two');
    await waitFor(() => expect(field('«address»').value).toBe('minha-loja'));
  });

  it('says a taken address in the danger words, and saving it sends nothing and goes back to it', async () => {
    const { client } = await mount();
    const panel = openNew();
    type('«storeName»', 'Taken');
    await waitFor(() => expect(within(panel).getByText('«shop-taken is taken»')).toBeTruthy(), LIVE);
    await waitFor(() => expect(within(panel).queryByTestId('tenant-network-address-free')).toBeNull());
    create(panel);
    await waitFor(() => expect(document.activeElement).toBe(field('«address»')));
    expect(client.writePlaces).not.toHaveBeenCalled();
  });

  it('refuses an empty name, then an empty address, at their fields, sending nothing', async () => {
    const { client } = await mount();
    const panel = openNew();
    create(panel);
    expect(await within(panel).findByText('«nameRequired»')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(field('«storeName»')));
    type('«storeName»', 'Lourdes');
    type('«address»', '');
    create(panel);
    expect(await within(panel).findByText('«addressRequired»')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(field('«address»')));
    expect(client.writePlaces).not.toHaveBeenCalled();
  });

  it('refuses an e-mail that is not one, at its field', async () => {
    const { client } = await mount();
    const panel = openNew();
    type('«storeName»', 'Lourdes');
    type('«contact»', 'ana@');
    create(panel);
    expect(await within(panel).findByText('«contactInvalid»')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(field('«contact»')));
    expect(client.writePlaces).not.toHaveBeenCalled();
  });

  it('writes one store row where it was put, with the e-mail, adds it, and says the store was created', async () => {
    const { client, notify } = await mount();
    const panel = openNew();
    type('«storeName»', '  Lourdes ');
    choose('North');
    type('«contact»', ' ana@example.com ');
    create(panel);
    await waitFor(() => expect(screen.queryByTestId('tenant-network-new-store')).toBeNull());
    expect(client.writePlaces).toHaveBeenCalledTimes(1);
    expect(client.writePlaces).toHaveBeenCalledWith({
      rows: [{ kind: 'unit', parentId: 'north', name: 'Lourdes', address: 'shop-lourdes', contactEmail: 'ana@example.com' }],
    });
    expect(screen.getByTestId('tenant-network-row-new-1').textContent).toContain('shop-lourdes');
    expect(screen.getByTestId('tenant-network-row-north').textContent).toContain('«3 units»');
    expect(notify).toHaveBeenCalledWith('«storeCreated»');
    expect(client.readTree).toHaveBeenCalledTimes(1);
  });

  it('sends no e-mail when none was given', async () => {
    const { client } = await mount();
    const panel = openNew();
    type('«storeName»', 'Lourdes');
    create(panel);
    await waitFor(() => expect(client.writePlaces).toHaveBeenCalledTimes(1));
    expect(client.writePlaces).toHaveBeenCalledWith({
      rows: [{ kind: 'unit', parentId: 'net', name: 'Lourdes', address: 'shop-lourdes' }],
    });
  });

  it('draws the server’s "address in use" at the address, naming it, and the rest at its field', async () => {
    const client = fakeClient();
    client.writePlaces.mockImplementationOnce(() =>
      refuse(409, [{ path: 'rows[0].address', code: 'address-taken', message: 'x' }]),
    );
    const { notify } = await mount(client);
    const panel = openNew();
    type('«storeName»', 'Lourdes');
    create(panel);
    expect(await within(panel).findByText('«shop-lourdes is taken»')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(field('«address»')));
    expect(notify).not.toHaveBeenCalled();
    client.writePlaces.mockImplementationOnce(() =>
      refuse(422, [{ path: 'rows[0].contactEmail', code: 'invalid', message: 'x' }]),
    );
    type('«contact»', 'ana@example.com');
    create(panel);
    expect(await within(panel).findByText('«r.invalid»')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(field('«contact»')));
  });

  it('says the answer was lost when none came, reports it, and keeps what was typed', async () => {
    const client = fakeClient();
    const offline = new Error('offline');
    client.writePlaces.mockImplementationOnce(() => Promise.reject(offline));
    const { notify, onError } = await mount(client);
    const panel = openNew();
    type('«storeName»', 'Lourdes');
    create(panel);
    expect((await within(panel).findByTestId('tenant-network-panel-refusal')).textContent).toContain('«r.lost»');
    expect(field('«storeName»').value).toBe('Lourdes');
    expect(onError).toHaveBeenCalledWith(offline, 'tenant-network.create-store');
    expect(notify).not.toHaveBeenCalled();
  });

  it('a check that throws is reported and says nothing; one refused says nothing and never blocks', async () => {
    const client = fakeClient();
    const offline = new Error('offline');
    client.checkAddress.mockImplementationOnce(() => Promise.reject(offline));
    const { onError } = await mount(client);
    const panel = openNew();
    type('«storeName»', 'Lourdes');
    await waitFor(() => expect(onError).toHaveBeenCalledWith(offline, 'tenant-network.check-address'), LIVE);
    client.checkAddress.mockImplementationOnce(() => refuse(403));
    type('«storeName»', 'Lourdes two');
    await waitFor(() => expect(client.checkAddress).toHaveBeenCalledTimes(2), LIVE);
    await waitFor(() => expect(within(panel).queryByTestId('tenant-network-address-free')).toBeNull());
    create(panel);
    await waitFor(() => expect(client.writePlaces).toHaveBeenCalledTimes(1));
  });
});

describe('edit store', () => {
  it('shows the store’s address, and sends only a changed code, and says it was saved', async () => {
    const { client, notify } = await mount();
    const panel = openEdit('Unit one');
    expect(within(panel).getByText('«prefix»addr-u1')).toBeTruthy();
    expect(within(panel).getByText('«codeHint»')).toBeTruthy();
    type('«code»', ' 021 ');
    save(panel);
    await waitFor(() => expect(screen.queryByTestId('tenant-network-edit-store')).toBeNull());
    expect(client.writePlaces).toHaveBeenCalledWith({ rows: [{ id: 'u1', code: '021' }] });
    expect(screen.getByTestId('tenant-network-row-u1').textContent).toContain('addr-u1 · 021');
    expect(notify).toHaveBeenCalledWith('«d.saved»');
  });

  it('a cleared code is sent as none', async () => {
    const { client } = await mount();
    const panel = openEdit('Unit two');
    expect(field('«code»').value).toBe('014');
    type('«code»', '');
    save(panel);
    await waitFor(() => expect(client.writePlaces).toHaveBeenCalledWith({ rows: [{ id: 'u2', code: null }] }));
  });

  it('a move sends only the parent, with the move’s hint, and says it was moved', async () => {
    const { client, notify } = await mount();
    const panel = openEdit('Unit one');
    expect(within(panel).getByText('«storeMoveHint»')).toBeTruthy();
    choose('Leaf');
    save(panel);
    await waitFor(() => expect(screen.queryByTestId('tenant-network-edit-store')).toBeNull());
    expect(client.writePlaces).toHaveBeenCalledWith({ rows: [{ id: 'u1', parentId: 'leaf' }] });
    expect(screen.getByTestId('tenant-network-row-leaf').textContent).toContain('«1 units»');
    expect(notify).toHaveBeenCalledWith('«d.moved»');
  });

  it('saving with no change closes with no call', async () => {
    const { client } = await mount();
    const panel = openEdit('Unit one');
    save(panel);
    await waitFor(() => expect(screen.queryByTestId('tenant-network-edit-store')).toBeNull());
    expect(client.writePlaces).not.toHaveBeenCalled();
  });

  it('draws a move refused for the address at "where it sits", with the move’s own words', async () => {
    const client = fakeClient();
    client.writePlaces.mockImplementationOnce(() =>
      refuse(409, [{ path: 'rows[0].address', code: 'address-taken', message: 'x' }]),
    );
    await mount(client);
    const panel = openEdit('Unit one');
    choose('Leaf');
    save(panel);
    expect(await within(panel).findByText('«moveAddressTaken»')).toBeTruthy();
  });

  it('draws a code in use at the code when the code changed, and at "where it sits" when only the place did', async () => {
    const client = fakeClient();
    const taken = () => refuse(409, [{ path: 'rows[0].code', code: 'code-taken', message: 'x' }]);
    client.writePlaces.mockImplementationOnce(taken).mockImplementationOnce(taken);
    await mount(client);
    let panel = openEdit('Unit one');
    type('«code»', '014');
    save(panel);
    expect(await within(panel).findByText('«r.codeTaken»')).toBeTruthy();
    expect(field('«code»').getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(within(panel).queryByText('«codeHint»')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(field('«code»')));
    fireEvent.click(within(panel).getByRole('button', { name: '«close»' }));
    await waitFor(() => expect(screen.queryByTestId('tenant-network-edit-store')).toBeNull());
    panel = openEdit('Unit two');
    choose('North');
    save(panel);
    expect(await within(panel).findByText('«r.codeTaken»')).toBeTruthy();
    expect(field('«code»').getAttribute('aria-invalid')).toBe('false');
    expect(within(panel).getByText('«codeHint»')).toBeTruthy();
  });

  it('says the answer was lost on a store’s edit when none came, reports it, and keeps what was typed', async () => {
    const client = fakeClient();
    const offline = new Error('offline');
    client.writePlaces.mockImplementationOnce(() => Promise.reject(offline));
    const { notify, onError } = await mount(client);
    const panel = openEdit('Unit one');
    type('«code»', '021');
    save(panel);
    expect((await within(panel).findByTestId('tenant-network-panel-refusal')).textContent).toContain('«r.lost»');
    expect(field('«code»').value).toBe('021');
    expect(onError).toHaveBeenCalledWith(offline, 'tenant-network.edit-store');
    expect(notify).not.toHaveBeenCalled();
  });
});
