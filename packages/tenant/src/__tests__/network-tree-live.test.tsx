// @vitest-environment jsdom
/**
 * The network's tree kept current by the host's live events (FUT-9278): each
 * kind applied to the rows with no re-read and no remount, what is folded and
 * the open panel kept, an event for a place the caller does not read dropped,
 * events during the read applied over its answer, and a quiet re-read on a
 * `resync`.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { TenantNetworkLiveEvent, TenantNetworkLivePlace, TenantNetworkTree } from '../network/client-types';
import { createWebTenantNetwork, type TenantNetworkLiveConfig } from '../network/react';
import { TenantConfigError } from '../validate';
import { PLACES, config, fakeClient, type FakeClient } from './network-screen-fixtures';

afterEach(cleanup);

interface Channel extends TenantNetworkLiveConfig {
  readonly emit: (event: TenantNetworkLiveEvent) => void;
  readonly listeners: () => number;
}

function channel(): Channel {
  const listeners = new Set<(event: TenantNetworkLiveEvent) => void>();
  return {
    subscribe: (apply) => {
      listeners.add(apply);
      return () => listeners.delete(apply);
    },
    emit: (event) => act(() => listeners.forEach((apply) => apply(event))),
    listeners: () => listeners.size,
  };
}

const mount = (live: Channel, client: FakeClient = fakeClient()) => {
  const { NetworkScreen } = createWebTenantNetwork(config(client, { live }));
  return render(<NetworkScreen />);
};

const ready = (): Promise<HTMLElement> => screen.findByTestId('tenant-network-tree');
const row = (id: string): HTMLElement => screen.getByTestId(`tenant-network-row-${id}`);
const gone = (id: string): Promise<void> =>
  waitFor(() => expect(screen.queryByTestId(`tenant-network-row-${id}`)).toBeNull());
const held = (id: string): TenantNetworkLivePlace => {
  const { parentId, kind, name, address, code } = PLACES.find((each) => each.id === id)!;
  return { id, parentId, kind, name, address, code };
};
const placeEvent = (place: TenantNetworkLivePlace): TenantNetworkLiveEvent => ({ kind: 'place', place });
const createdEvent = (place: TenantNetworkLivePlace): TenantNetworkLiveEvent => ({ kind: 'place', place, created: true });
const fold = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name: `«toggle ${name}»` }));
};

describe('a live place event', () => {
  it('adds a place created under a held parent, managed where its parent is, in the same tree', async () => {
    const live = channel();
    const client = fakeClient();
    mount(live, client);
    const tree = await ready();
    live.emit(createdEvent({ id: 'u9', parentId: 'leaf', kind: 'unit', name: 'Unit nine', address: 'addr-u9', code: null }));
    expect(row('u9').textContent).toContain('Unit nine');
    expect(row('leaf').textContent).toContain('«1 units»');
    expect(screen.getByTestId('tenant-network-units').textContent).toBe('«4 units»');
    live.emit(createdEvent({ id: 'g9', parentId: 'net', kind: 'group', name: 'Group nine', address: 'addr-g9', code: null }));
    expect(within(row('g9')).getByRole('button', { name: '«edit Group nine»' })).toBeTruthy();
    expect(screen.getByTestId('tenant-network-tree')).toBe(tree);
    expect(client.readTree).toHaveBeenCalledTimes(1);
  });

  it('takes a held place’s new name and code', async () => {
    const live = channel();
    mount(live);
    await ready();
    live.emit(placeEvent({ ...held('u2'), name: 'Unit two renamed', code: '099' }));
    expect(row('u2').textContent).toContain('Unit two renamed');
    expect(row('u2').textContent).toContain('addr-u2 · 099');
  });

  it('moves a held place under another held parent, its units counted where it went', async () => {
    const live = channel();
    mount(live);
    await ready();
    live.emit(placeEvent({ ...held('north-a'), parentId: 'leaf' }));
    expect(row('north').textContent).toContain('«1 units»');
    expect(row('leaf').textContent).toContain('«1 units»');
    expect(row('u2')).toBeTruthy();
  });

  it('removes a place moved under a parent the caller does not read, with what is below it, and reads again', async () => {
    const live = channel();
    const client = fakeClient();
    mount(live, client);
    await ready();
    const left = PLACES.filter((each) => each.id !== 'north-a' && each.id !== 'u2');
    client.readTree.mockResolvedValue({ ok: true, data: { places: left, truncated: false } });
    live.emit(placeEvent({ ...held('north-a'), parentId: 'elsewhere' }));
    await gone('north-a');
    await gone('u2');
    await waitFor(() => expect(client.readTree).toHaveBeenCalledTimes(2));
    expect(row('north').textContent).toContain('«1 units»');
  });

  it('drops a place the caller does not read, and the echo of its own act changes nothing', async () => {
    const live = channel();
    const client = fakeClient();
    mount(live, client);
    await ready();
    const before = screen.getByTestId('tenant-network-tree').innerHTML;
    live.emit(placeEvent({ id: 'far', parentId: 'elsewhere', kind: 'unit', name: 'Far', address: 'addr-far', code: null }));
    live.emit(placeEvent(held('u1')));
    live.emit({ kind: 'deleted', ids: ['far'] });
    await gone('far');
    expect(screen.getByTestId('tenant-network-tree').innerHTML).toBe(before);
    expect(client.readTree).toHaveBeenCalledTimes(1);
  });
});

describe('a live delete', () => {
  it('removes the held places and everything below them, keeping what is folded', async () => {
    const live = channel();
    mount(live);
    await ready();
    fold('Empty');
    await gone('empty-in');
    live.emit({ kind: 'deleted', ids: ['north', 'far'] });
    for (const id of ['north', 'u1', 'north-a', 'u2']) await gone(id);
    expect(screen.getByTestId('tenant-network-units').textContent).toBe('«1 units»');
    expect(screen.getByRole('button', { name: '«toggle Empty»' }).getAttribute('aria-expanded')).toBe('false');
    await gone('empty-in');
  });
});

describe('the open panel', () => {
  it('keeps an event that came while its save was on its way', async () => {
    const live = channel();
    const client = fakeClient();
    const gate: { answer?: () => void } = {};
    client.writePlaces.mockImplementationOnce(
      (body) =>
        new Promise((resolve) => {
          gate.answer = () =>
            resolve({ ok: true, data: { validateOnly: false, results: [{ index: 0, id: 'leaf', action: 'updated' }] } });
          expect(body.rows).toEqual([{ id: 'leaf', name: 'Leaf two' }]);
        }),
    );
    mount(live, client);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: '«edit Leaf»' }));
    const panel = screen.getByTestId('tenant-network-edit-group');
    fireEvent.change(within(panel).getByRole('textbox', { name: '«name»' }), { target: { value: 'Leaf two' } });
    fireEvent.click(within(panel).getByTestId('tenant-network-save'));
    await waitFor(() => expect(gate.answer).toBeDefined());
    live.emit(placeEvent({ ...held('u3'), name: 'Unit three renamed' }));
    await act(async () => gate.answer?.());
    await waitFor(() => expect(row('leaf').textContent).toContain('Leaf two'));
    expect(row('u3').textContent).toContain('Unit three renamed');
  });

  it('stays open, with what was typed, while an event changes the tree', async () => {
    const live = channel();
    mount(live);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: '«edit Leaf»' }));
    const panel = screen.getByTestId('tenant-network-edit-group');
    const name = within(panel).getByRole('textbox', { name: '«name»' });
    fireEvent.change(name, { target: { value: 'Leaf typed' } });
    live.emit(placeEvent({ ...held('north'), name: 'North renamed' }));
    live.emit(createdEvent({ id: 'u9', parentId: 'net', kind: 'unit', name: 'Unit nine', address: 'addr-u9', code: null }));
    expect(row('north').textContent).toContain('North renamed');
    expect(screen.getByTestId('tenant-network-edit-group')).toBe(panel);
    expect((within(panel).getByRole('textbox', { name: '«name»' }) as HTMLInputElement).value).toBe('Leaf typed');
  });

  it('closes when its own place is deleted elsewhere', async () => {
    const live = channel();
    mount(live);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: '«edit Leaf»' }));
    expect(screen.getByTestId('tenant-network-edit-group')).toBeTruthy();
    live.emit({ kind: 'deleted', ids: ['leaf'] });
    await waitFor(() => expect(screen.queryByTestId('tenant-network-edit-group')).toBeNull());
  });
});

describe('the read and the channel', () => {
  it('applies an event that came during the read over its answer', async () => {
    const live = channel();
    const client = fakeClient();
    const gate: { answer?: (tree: TenantNetworkTree) => void } = {};
    client.readTree.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          gate.answer = (data) => resolve({ ok: true, data });
        }),
    );
    mount(live, client);
    expect(screen.getByTestId('tenant-network-loading')).toBeTruthy();
    live.emit(placeEvent({ ...held('u3'), name: 'Unit three renamed' }));
    await act(async () => gate.answer?.({ places: [...PLACES], truncated: false }));
    expect((await screen.findByTestId('tenant-network-row-u3')).textContent).toContain('Unit three renamed');
  });

  it('reads again quietly on a resync, keeping the tree, the folds and the open panel', async () => {
    const live = channel();
    const client = fakeClient();
    mount(live, client);
    const tree = await ready();
    fold('Empty');
    fireEvent.click(screen.getByRole('button', { name: '«edit Leaf»' }));
    const panel = screen.getByTestId('tenant-network-edit-group');
    const eight = { ...PLACES[0]!, id: 'u8', parentId: 'net', kind: 'unit' as const, name: 'Unit eight' };
    const places = [...PLACES.filter((each) => each.id !== 'u3'), eight];
    client.readTree.mockResolvedValueOnce({ ok: true, data: { places, truncated: false } });
    live.emit({ kind: 'resync' });
    await waitFor(() => expect(screen.queryByTestId('tenant-network-row-u8')).not.toBeNull());
    await waitFor(() => expect(screen.queryByTestId('tenant-network-loading')).toBeNull());
    await gone('u3');
    expect(client.readTree).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('tenant-network-tree')).toBe(tree);
    expect(screen.getByTestId('tenant-network-edit-group')).toBe(panel);
    await gone('empty-in');
  });

  it('keeps the tree when the quiet re-read fails', async () => {
    const live = channel();
    const client = fakeClient();
    mount(live, client);
    await ready();
    client.readTree.mockResolvedValueOnce({ ok: false, status: 503, problems: [] });
    live.emit({ kind: 'resync' });
    await waitFor(() => expect(client.readTree).toHaveBeenCalledTimes(2));
    expect(row('u3')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('tenant-network-error')).toBeNull());
  });

  it('subscribes once while on screen and lets go when it leaves', async () => {
    const live = channel();
    const { unmount } = mount(live);
    await ready();
    expect(live.listeners()).toBe(1);
    unmount();
    expect(live.listeners()).toBe(0);
  });

  it('refuses a live input with no subscribe', () => {
    const build = (): unknown => createWebTenantNetwork(config(fakeClient(), { live: {} as never }));
    expect(build).toThrow(TenantConfigError);
    expect(build).toThrow(/network\.live\.subscribe/);
  });
});
