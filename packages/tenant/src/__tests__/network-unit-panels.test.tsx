// @vitest-environment jsdom
/**
 * The network's unit panels (FUT-8349): adding a unit with its address
 * proposed from the name and checked live, and a unit's edit with its code
 * and its move. Each write goes through the host's client once, the tree
 * changes in place, and every word is the host's.
 */
import { Box } from '@12-apps/ui/layout/Box';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { TenantNetworkAddressCheck, TenantNetworkAnswer } from '../network/client-types';
import { createWebTenantNetwork } from '../network/react';
import { UNITS, config, fakeClient, refuse, type FakeClient } from './network-screen-fixtures';

/** The textboxes this test already found, by name. */
const found = new Map<string, HTMLInputElement>();

/** The two properties the role lookups read: what is hidden, and where a name gets a space. */
const READ_BY_ROLES = /(display|visibility)\s*:/i;

/**
 * Only the style tags a role lookup reads reach the page. In jsdom each
 * computed style, which every role lookup and every opened panel reads, matches
 * the element against every rule in the head, and the head grew to about 690
 * tags over these cases: a third of their CPU, so a busy runner took one past
 * 5 s (FUT-9789). A tag that sets `display` or `visibility` stays, so a control
 * the product hides by a style class is still not found by its role. The others
 * (colour, size, space) never enter the page: assert none of them here.
 *
 * emotion puts a tag in the head empty and appends its rule after, so a tag
 * enters when its text first has one of the two, at the place it asked for.
 */
beforeAll(() => {
  const { head } = document;
  const insert = head.insertBefore.bind(head);
  vi.spyOn(head, 'insertBefore').mockImplementation((node, before) => {
    if (!(node instanceof HTMLStyleElement)) return insert(node, before);
    const append = node.appendChild.bind(node);
    node.appendChild = (child) => {
      const added = append(child);
      if (!node.isConnected && READ_BY_ROLES.test(node.textContent)) {
        insert(node, before?.parentNode === head ? before : null);
      }
      return added;
    };
    return node;
  });
});
afterAll(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
  found.clear();
  cleanup();
});

const LIVE = { timeout: 2000 };

const mount = async (client: FakeClient = fakeClient()) => {
  const notify = vi.fn();
  const onError = vi.fn();
  const { NetworkScreen } = createWebTenantNetwork(config(client, { notify, onError, units: UNITS }));
  render(<NetworkScreen />);
  await screen.findByTestId('tenant-network-tree');
  return { client, notify, onError };
};

/**
 * A textbox by its role and accessible name, looked up again only once it left
 * the page. In jsdom each such lookup reads the computed style of all it names,
 * about 40 ms here, and these cases ask for the same field up to five times
 * (FUT-8535).
 */
const field = (name: string): HTMLInputElement => {
  const known = found.get(name);
  if (known?.isConnected) return known;
  const input = screen.getByRole<HTMLInputElement>('textbox', { name });
  found.set(name, input);
  return input;
};
const type = (name: string, value: string): void => {
  fireEvent.change(field(name), { target: { value } });
};

const choose = (option: string): void => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: '«parent»' }));
  fireEvent.click(screen.getByRole('option', { name: option }));
};

const openNew = (): HTMLElement => {
  fireEvent.click(screen.getByTestId('tenant-network-new-unit-open'));
  return screen.getByTestId('tenant-network-new-unit');
};

const create = (panel: HTMLElement): void => {
  fireEvent.click(within(panel).getByTestId('tenant-network-create-unit'));
};

/** Opens a unit's edit from its own row, so only that row's buttons are named (FUT-8535). */
const openEdit = (id: string, name: string): HTMLElement => {
  const row = within(screen.getByTestId(`tenant-network-row-${id}`));
  fireEvent.click(row.getByRole('button', { name: `«edit ${name}»` }));
  return screen.getByTestId('tenant-network-edit-unit');
};

const save = (panel: HTMLElement): void => {
  fireEvent.click(within(panel).getByTestId('tenant-network-save'));
};

describe('this file’s style tags', () => {
  it('a control hidden by a style class is not found by its role', () => {
    render(
      <>
        <Box sx={{ display: 'none' }}><button type="button">undisplayed</button></Box>
        <Box sx={{ visibility: 'hidden' }}><button type="button">invisible</button></Box>
        <Box sx={{ color: 'red' }}><button type="button">shown</button></Box>
      </>,
    );
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['shown']);
  });
});

describe('the toolbar', () => {
  it('offers "add unit" next to "new group" only when the host turned the units on', async () => {
    const { NetworkScreen } = createWebTenantNetwork(config(fakeClient()));
    const { unmount } = render(<NetworkScreen />);
    await screen.findByTestId('tenant-network-tree');
    expect(screen.getByTestId('tenant-network-new-group-open')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('tenant-network-new-unit-open')).toBeNull());
    await waitFor(() => expect(screen.queryByRole('button', { name: '«edit Unit one»' })).toBeNull());
    unmount();
    await mount();
    expect(screen.getByTestId('tenant-network-new-unit-open').textContent).toBe('«addUnit»');
    expect(screen.getByRole('button', { name: '«edit Unit one»' })).toBeTruthy();
  });
});

describe('new unit', () => {
  it('proposes the address from the name, asks once the typing stops, and says it is free', async () => {
    const { client } = await mount();
    const panel = openNew();
    expect(within(panel).getByText('«unitHint»')).toBeTruthy();
    expect(within(panel).getByText('«prefix»')).toBeTruthy();
    expect(field('«unitName»').placeholder).toBe('«unitNamePlaceholder»');
    type('«unitName»', 'Lourdes');
    await waitFor(() => expect(field('«address»').value).toBe('shop-lourdes'));
    const free = await within(panel).findByTestId('tenant-network-address-free', {}, LIVE);
    expect(free.textContent).toBe('«shop-lourdes is free»');
    expect(free.getAttribute('role')).toBe('status');
    expect(client.checkAddress).toHaveBeenLastCalledWith({ parentId: 'net', address: 'shop-lourdes' });
  });

  it('keeps a typed address, made an address by the host, when the name changes after it', async () => {
    await mount();
    openNew();
    type('«unitName»', 'Lourdes');
    type('«address»', 'My Place');
    await waitFor(() => expect(field('«address»').value).toBe('my-place'));
    type('«unitName»', 'Lourdes two');
    await waitFor(() => expect(field('«address»').value).toBe('my-place'));
  });

  it('says a taken address in the danger words, and saving it sends nothing and goes back to it', async () => {
    const { client } = await mount();
    const panel = openNew();
    type('«unitName»', 'Taken');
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
    await waitFor(() => expect(document.activeElement).toBe(field('«unitName»')));
    type('«unitName»', 'Lourdes');
    type('«address»', '');
    create(panel);
    expect(await within(panel).findByText('«addressRequired»')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(field('«address»')));
    expect(client.writePlaces).not.toHaveBeenCalled();
  });

  it('refuses an e-mail that is not one, at its field', async () => {
    const { client } = await mount();
    const panel = openNew();
    type('«unitName»', 'Lourdes');
    type('«contact»', 'ana@');
    create(panel);
    expect(await within(panel).findByText('«contactInvalid»')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(field('«contact»')));
    expect(client.writePlaces).not.toHaveBeenCalled();
  });

  it('writes one unit row where it was put, with the e-mail, adds it, and says the unit was created', async () => {
    const { client, notify } = await mount();
    const panel = openNew();
    type('«unitName»', '  Lourdes ');
    choose('North');
    type('«contact»', ' ana@example.com ');
    create(panel);
    await waitFor(() => expect(screen.queryByTestId('tenant-network-new-unit')).toBeNull());
    expect(client.writePlaces).toHaveBeenCalledTimes(1);
    expect(client.writePlaces).toHaveBeenCalledWith({
      rows: [{ kind: 'unit', parentId: 'north', name: 'Lourdes', address: 'shop-lourdes', contactEmail: 'ana@example.com' }],
    });
    expect(screen.getByTestId('tenant-network-row-new-1').textContent).toContain('shop-lourdes');
    expect(screen.getByTestId('tenant-network-row-north').textContent).toContain('«3 units»');
    expect(notify).toHaveBeenCalledWith('«unitCreated»');
    expect(client.readTree).toHaveBeenCalledTimes(1);
  });

  it('sends no e-mail when none was given', async () => {
    const { client } = await mount();
    const panel = openNew();
    type('«unitName»', 'Lourdes');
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
    type('«unitName»', 'Lourdes');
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
    type('«unitName»', 'Lourdes');
    create(panel);
    expect((await within(panel).findByTestId('tenant-network-panel-refusal')).textContent).toContain('«r.lost»');
    expect(field('«unitName»').value).toBe('Lourdes');
    expect(onError).toHaveBeenCalledWith(offline, 'tenant-network.create-unit');
    expect(notify).not.toHaveBeenCalled();
  });

  it('checks and writes the final form of a typed address, the separator kept for typing taken off', async () => {
    const { client } = await mount();
    const panel = openNew();
    type('«unitName»', 'Lourdes');
    type('«address»', 'Lourdes ');
    await waitFor(() => expect(field('«address»').value).toBe('lourdes-'));
    await waitFor(() => expect(client.checkAddress).toHaveBeenLastCalledWith({ parentId: 'net', address: 'lourdes' }), LIVE);
    const free = await within(panel).findByTestId('tenant-network-address-free', {}, LIVE);
    expect(free.textContent).toBe('«lourdes is free»');
    create(panel);
    await waitFor(() => expect(client.writePlaces).toHaveBeenCalledTimes(1));
    expect(client.writePlaces.mock.calls[0]![0].rows[0]).toMatchObject({ address: 'lourdes' });
  });

  it('an older answer arriving after the newer one is dropped', async () => {
    const client = fakeClient();
    const pending: Array<(answer: TenantNetworkAnswer<TenantNetworkAddressCheck>) => void> = [];
    client.checkAddress.mockImplementation(() => new Promise((resolve) => pending.push(resolve)));
    await mount(client);
    const panel = openNew();
    type('«unitName»', 'A');
    await waitFor(() => expect(client.checkAddress).toHaveBeenCalledTimes(1), LIVE);
    type('«unitName»', 'B');
    await waitFor(() => expect(client.checkAddress).toHaveBeenCalledTimes(2), LIVE);
    pending[1]!({ ok: true, data: { address: 'shop-b', free: true } });
    await within(panel).findByTestId('tenant-network-address-free', {}, LIVE);
    await act(async () => {
      pending[0]!({ ok: true, data: { address: 'shop-a', free: false } });
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(within(panel).getByTestId('tenant-network-address-free').textContent).toBe('«shop-b is free»'),
    );
  });

  it('asks once for fast typing, when the typing stops', async () => {
    const { client } = await mount();
    openNew();
    // The debounce's clock is the test's, so a slow machine neither adds a check nor waits for one.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
    for (const value of ['L', 'Lo', 'Lou', 'Lour']) {
      type('«unitName»', value);
      await advance(300);
    }
    expect(client.checkAddress).not.toHaveBeenCalled();
    await advance(50);
    expect(client.checkAddress).toHaveBeenCalledTimes(1);
    type('«unitName»', 'Lourdes');
    await advance(350);
    expect(client.checkAddress).toHaveBeenLastCalledWith({ parentId: 'net', address: 'shop-lourdes' });
    expect(client.checkAddress.mock.calls.map(([query]) => query.address)).toEqual(['shop-lour', 'shop-lourdes']);
  });

  it('a check that throws is reported and says nothing; one refused says nothing and never blocks', async () => {
    const client = fakeClient();
    const offline = new Error('offline');
    client.checkAddress.mockImplementationOnce(() => Promise.reject(offline));
    const { onError } = await mount(client);
    const panel = openNew();
    type('«unitName»', 'Lourdes');
    await waitFor(() => expect(onError).toHaveBeenCalledWith(offline, 'tenant-network.check-address'), LIVE);
    client.checkAddress.mockImplementationOnce(() => refuse(403));
    type('«unitName»', 'Lourdes two');
    await waitFor(() => expect(client.checkAddress).toHaveBeenCalledTimes(2), LIVE);
    await waitFor(() => expect(within(panel).queryByTestId('tenant-network-address-free')).toBeNull());
    create(panel);
    await waitFor(() => expect(client.writePlaces).toHaveBeenCalledTimes(1));
  });
});

describe('edit unit', () => {
  it('shows the unit’s address, and sends only a changed code, and says it was saved', async () => {
    const { client, notify } = await mount();
    const panel = openEdit('u1', 'Unit one');
    expect(within(panel).getByText('«prefix»addr-u1')).toBeTruthy();
    expect(within(panel).getByText('«codeHint»')).toBeTruthy();
    type('«code»', ' 021 ');
    save(panel);
    await waitFor(() => expect(screen.queryByTestId('tenant-network-edit-unit')).toBeNull());
    expect(client.writePlaces).toHaveBeenCalledWith({ rows: [{ id: 'u1', code: '021' }] });
    expect(screen.getByTestId('tenant-network-row-u1').textContent).toContain('addr-u1 · 021');
    expect(notify).toHaveBeenCalledWith('«d.saved»');
  });

  it('a cleared code is sent as none', async () => {
    const { client } = await mount();
    const panel = openEdit('u2', 'Unit two');
    expect(field('«code»').value).toBe('014');
    type('«code»', '');
    save(panel);
    await waitFor(() => expect(client.writePlaces).toHaveBeenCalledWith({ rows: [{ id: 'u2', code: null }] }));
  });

  it('a move sends only the parent, with the move’s hint, and says it was moved', async () => {
    const { client, notify } = await mount();
    const panel = openEdit('u1', 'Unit one');
    expect(within(panel).getByText('«unitMoveHint»')).toBeTruthy();
    choose('Leaf');
    save(panel);
    await waitFor(() => expect(screen.queryByTestId('tenant-network-edit-unit')).toBeNull());
    expect(client.writePlaces).toHaveBeenCalledWith({ rows: [{ id: 'u1', parentId: 'leaf' }] });
    expect(screen.getByTestId('tenant-network-row-leaf').textContent).toContain('«1 units»');
    expect(notify).toHaveBeenCalledWith('«d.moved»');
  });

  it('saving with no change closes with no call', async () => {
    const { client } = await mount();
    const panel = openEdit('u1', 'Unit one');
    save(panel);
    await waitFor(() => expect(screen.queryByTestId('tenant-network-edit-unit')).toBeNull());
    expect(client.writePlaces).not.toHaveBeenCalled();
  });

  it('draws a move refused for the address at "where it sits", with the move’s own words', async () => {
    const client = fakeClient();
    client.writePlaces.mockImplementationOnce(() =>
      refuse(409, [{ path: 'rows[0].address', code: 'address-taken', message: 'x' }]),
    );
    await mount(client);
    const panel = openEdit('u1', 'Unit one');
    choose('Leaf');
    save(panel);
    expect(await within(panel).findByText('«moveAddressTaken»')).toBeTruthy();
  });

  const codeTaken = () => refuse(409, [{ path: 'rows[0].code', code: 'code-taken', message: 'x' }]);

  it('draws a code in use at the code when the code changed, and closes', async () => {
    const client = fakeClient();
    client.writePlaces.mockImplementationOnce(codeTaken);
    await mount(client);
    const panel = openEdit('u1', 'Unit one');
    type('«code»', '014');
    save(panel);
    expect(await within(panel).findByText('«r.codeTaken»')).toBeTruthy();
    expect(field('«code»').getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(within(panel).queryByText('«codeHint»')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(field('«code»')));
    fireEvent.click(within(panel).getByRole('button', { name: '«close»' }));
    await waitFor(() => expect(screen.queryByTestId('tenant-network-edit-unit')).toBeNull());
  });

  it('draws a code in use at "where it sits" when only the place changed', async () => {
    const client = fakeClient();
    client.writePlaces.mockImplementationOnce(codeTaken);
    await mount(client);
    const panel = openEdit('u2', 'Unit two');
    choose('North');
    save(panel);
    expect(await within(panel).findByText('«r.codeTaken»')).toBeTruthy();
    expect(field('«code»').getAttribute('aria-invalid')).toBe('false');
    expect(within(panel).getByText('«codeHint»')).toBeTruthy();
  });

  it('says the answer was lost on a unit’s edit when none came, reports it, and keeps what was typed', async () => {
    const client = fakeClient();
    const offline = new Error('offline');
    client.writePlaces.mockImplementationOnce(() => Promise.reject(offline));
    const { notify, onError } = await mount(client);
    const panel = openEdit('u1', 'Unit one');
    type('«code»', '021');
    save(panel);
    expect((await within(panel).findByTestId('tenant-network-panel-refusal')).textContent).toContain('«r.lost»');
    expect(field('«code»').value).toBe('021');
    expect(onError).toHaveBeenCalledWith(offline, 'tenant-network.edit-unit');
    expect(notify).not.toHaveBeenCalled();
  });
});
