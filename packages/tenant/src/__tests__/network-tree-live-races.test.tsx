// @vitest-environment jsdom
/**
 * The live tree's races and edges found in review (FUT-9278 round 1): a resync
 * during the first read, the echo of the screen's own create arriving before
 * its answer, a granted top renamed, a group moved out of reach and back, and
 * the open panel of a place that left; then round 2's: an event during the
 * first read, a move out and back in one batch, focus the person put
 * elsewhere, and a place read or managed by its own grant moved; then round
 * 3's: a quiet read reads once (first, so a loop fails by name), and a place
 * read by its own grant moved out of reach comes back with the quiet read.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type {
  TenantNetworkAnswer,
  TenantNetworkBulkResult,
  TenantNetworkLiveEvent,
  TenantNetworkLivePlace,
  TenantNetworkTree,
} from '../network/client-types';
import { createWebTenantNetwork, type TenantNetworkLiveConfig } from '../network/react';
import { PLACES, config, fakeClient, type FakeClient } from './network-screen-fixtures';
import { Still } from './network-still-theme';

afterEach(cleanup);

interface Channel extends TenantNetworkLiveConfig {
  readonly emit: (...events: TenantNetworkLiveEvent[]) => void;
}

function channel(): Channel {
  const listeners = new Set<(event: TenantNetworkLiveEvent) => void>();
  return {
    subscribe: (apply) => {
      listeners.add(apply);
      return () => listeners.delete(apply);
    },
    emit: (...events) => act(() => events.forEach((event) => listeners.forEach((apply) => apply(event)))),
  };
}

const mount = (live: Channel, client: FakeClient = fakeClient()) => {
  const { NetworkScreen } = createWebTenantNetwork(config(client, { live }));
  return render(
    <Still>
      <NetworkScreen />
    </Still>,
  );
};

const ready = (): Promise<HTMLElement> => screen.findByTestId('tenant-network-tree');
const shown = (id: string): Promise<void> =>
  waitFor(() => expect(screen.queryByTestId(`tenant-network-row-${id}`)).not.toBeNull());
const gone = (id: string): Promise<void> =>
  waitFor(() => expect(screen.queryByTestId(`tenant-network-row-${id}`)).toBeNull());
const held = (id: string): TenantNetworkLivePlace => {
  const { parentId, kind, name, address, code } = PLACES.find((each) => each.id === id)!;
  return { id, parentId, kind, name, address, code };
};

interface Reads {
  readonly answers: ((tree: TenantNetworkTree) => void)[];
}

/** Every read waits until the test answers it. */
function heldReads(client: FakeClient): Reads {
  const reads: Reads = { answers: [] };
  client.readTree.mockImplementation(
    () =>
      new Promise((resolve) => {
        reads.answers.push((data) => resolve({ ok: true, data }));
      }),
  );
  return reads;
}

/** The next write waits until the test answers it, as `new-1` created. */
function heldWrite(client: FakeClient): { answer?: () => void } {
  const pending: { answer?: () => void } = {};
  client.writePlaces.mockImplementationOnce(
    () =>
      new Promise<TenantNetworkAnswer<TenantNetworkBulkResult>>((resolve) => {
        pending.answer = () =>
          resolve({ ok: true, data: { validateOnly: false, results: [{ index: 0, id: 'new-1', action: 'created' }] } });
      }),
  );
  return pending;
}

// The first mount of a worker, and the first open of a panel and of the
// parent picker, pay for compiling the screen and its MUI parts: paid here,
// under the hook's own limit, not inside the first case that opens them.
beforeAll(async () => {
  mount(channel());
  await ready();
  fireEvent.click(screen.getByTestId('tenant-network-new-group-open'));
  fireEvent.mouseDown(screen.getByRole('combobox', { name: '«parent»' }));
  await screen.findByRole('option', { name: 'North' });
  cleanup();
});

describe('a quiet read asked for once', () => {
  it('reads once, and no read follows its answer', async () => {
    const live = channel();
    const client = fakeClient();
    const reads = heldReads(client);
    mount(live, client);
    await waitFor(() => expect(reads.answers).toHaveLength(1));
    await act(async () => reads.answers[0]?.({ places: [...PLACES], truncated: false }));
    await ready();
    live.emit({ kind: 'resync' });
    await waitFor(() => expect(reads.answers).toHaveLength(2));
    await act(async () => reads.answers[1]?.({ places: [...PLACES], truncated: false }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(reads.answers).toHaveLength(2);
  });
});

describe('a resync during the first read', () => {
  it('reads again once the first read has answered, and ends with the tree', async () => {
    const live = channel();
    const client = fakeClient();
    const reads = heldReads(client);
    mount(live, client);
    live.emit({ kind: 'resync' });
    await waitFor(() => expect(reads.answers).toHaveLength(1));
    await act(async () => reads.answers[0]?.({ places: PLACES.filter((each) => each.id !== 'u3'), truncated: false }));
    await ready();
    await waitFor(() => expect(reads.answers).toHaveLength(2));
    await act(async () => reads.answers[1]?.({ places: [...PLACES], truncated: false }));
    await shown('u3');
    await waitFor(() => expect(screen.queryByTestId('tenant-network-loading')).toBeNull());
  });

  it('keeps a failed first read’s error and reads nothing more', async () => {
    const live = channel();
    const client = fakeClient();
    const gate: { fail?: () => void } = {};
    client.readTree.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          gate.fail = () => resolve({ ok: false, status: 503, problems: [] });
        }),
    );
    mount(live, client);
    live.emit({ kind: 'resync' });
    await waitFor(() => expect(gate.fail).toBeDefined());
    await act(async () => gate.fail?.());
    await screen.findByTestId('tenant-network-error');
    expect(client.readTree).toHaveBeenCalledTimes(1);
  });
});

describe('the echo of the screen’s own create before its answer', () => {
  it('draws the row once, under the parent picked', async () => {
    const live = channel();
    const client = fakeClient();
    const gate = heldWrite(client);
    mount(live, client);
    await ready();
    fireEvent.click(screen.getByTestId('tenant-network-new-group-open'));
    const panel = screen.getByTestId('tenant-network-new-group');
    fireEvent.change(within(panel).getByRole('textbox', { name: '«name»' }), { target: { value: 'South' } });
    fireEvent.mouseDown(screen.getByRole('combobox', { name: '«parent»' }));
    fireEvent.click(screen.getByRole('option', { name: 'North' }));
    fireEvent.click(within(panel).getByTestId('tenant-network-create'));
    await waitFor(() => expect(gate.answer).toBeDefined());
    const south = { id: 'new-1', parentId: 'north', kind: 'group' as const, name: 'South', address: 'addr-north/south', code: null };
    live.emit({ kind: 'place', place: south, created: true });
    await act(async () => gate.answer?.());
    await waitFor(() => expect(screen.queryByTestId('tenant-network-new-group')).toBeNull());
    expect(screen.getAllByTestId('tenant-network-row-new-1')).toHaveLength(1);
    expect(client.readTree).toHaveBeenCalledTimes(1);
  });

  it('draws the row once under the default parent', async () => {
    const live = channel();
    const client = fakeClient();
    const gate = heldWrite(client);
    mount(live, client);
    await ready();
    fireEvent.click(screen.getByTestId('tenant-network-new-group-open'));
    const panel = screen.getByTestId('tenant-network-new-group');
    fireEvent.change(within(panel).getByRole('textbox', { name: '«name»' }), { target: { value: 'South' } });
    fireEvent.click(within(panel).getByTestId('tenant-network-create'));
    await waitFor(() => expect(gate.answer).toBeDefined());
    const sent = client.writePlaces.mock.calls[0]?.[0].rows[0] as { parentId: string; address: string };
    const south = { id: 'new-1', parentId: sent.parentId, kind: 'group' as const, name: 'South', address: sent.address, code: null };
    live.emit({ kind: 'place', place: south, created: true });
    await act(async () => gate.answer?.());
    await waitFor(() => expect(screen.queryByTestId('tenant-network-new-group')).toBeNull());
    expect(screen.getAllByTestId('tenant-network-row-new-1')).toHaveLength(1);
  });
});

describe('a place whose parent the caller does not read', () => {
  it('is renamed in place, keeping everything below it', async () => {
    const live = channel();
    const granted = PLACES.filter((each) => ['north', 'u1', 'north-a', 'u2'].includes(each.id));
    mount(live, fakeClient({ places: granted, truncated: false }));
    await ready();
    live.emit({ kind: 'place', place: { ...held('north'), name: 'North renamed' } });
    expect(screen.getByTestId('tenant-network-row-north').textContent).toContain('North renamed');
    expect(screen.getByTestId('tenant-network-row-u2')).toBeTruthy();
  });
});

describe('a group moved out of reach and back', () => {
  it('comes back with what is below it, read again quietly', async () => {
    const live = channel();
    const client = fakeClient();
    mount(live, client);
    await ready();
    live.emit({ kind: 'place', place: { ...held('north-a'), parentId: 'elsewhere' } });
    await gone('u2');
    live.emit({ kind: 'place', place: held('north-a') });
    await shown('north-a');
    await shown('u2');
    expect(client.readTree).toHaveBeenCalledTimes(2);
  });

  it('a top group comes back with its units', async () => {
    const live = channel();
    mount(live);
    await ready();
    live.emit({ kind: 'place', place: { ...held('north'), parentId: 'elsewhere' } });
    await gone('u1');
    live.emit({ kind: 'place', place: held('north') });
    await shown('north');
    await shown('u1');
  });
});

describe('the open panel of a place that left', () => {
  it('closes, focus goes to its parent’s row, and it does not reopen when the place comes back', async () => {
    const live = channel();
    mount(live);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: '«edit North A»' }));
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
    live.emit({ kind: 'place', place: { ...held('north-a'), parentId: 'elsewhere' } });
    await waitFor(() => expect(screen.queryByTestId('tenant-network-edit-group')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: '«edit North»' })));
    live.emit({ kind: 'place', place: held('north-a') });
    await shown('north-a');
    await waitFor(() => expect(screen.queryByTestId('tenant-network-edit-group')).toBeNull());
  });
});

describe('a group that comes into reach while a read is on its way, or in one batch', () => {
  it('moved in during the first read, comes with its units', async () => {
    const live = channel();
    const client = fakeClient();
    const reads = heldReads(client);
    mount(live, client);
    await waitFor(() => expect(reads.answers).toHaveLength(1));
    live.emit({ kind: 'place', place: held('north-a') });
    const before = PLACES.filter((each) => each.id !== 'north-a' && each.id !== 'u2');
    await act(async () => reads.answers[0]?.({ places: before, truncated: false }));
    await shown('north-a');
    await waitFor(() => expect(reads.answers).toHaveLength(2));
    await act(async () => reads.answers[1]?.({ places: [...PLACES], truncated: false }));
    await shown('u2');
  });

  it('moved out and back in one batch, comes back with its units', async () => {
    const live = channel();
    const client = fakeClient();
    mount(live, client);
    await ready();
    live.emit({ kind: 'place', place: { ...held('north-a'), parentId: 'elsewhere' } }, { kind: 'place', place: held('north-a') });
    await shown('north-a');
    await shown('u2');
    expect(client.readTree).toHaveBeenCalledTimes(2);
  });
});

describe('the open panel of a place that left, focus elsewhere', () => {
  // The panel holds focus while it is open, so focus put elsewhere (a field
  // of the host's shell, a non-modal layout) is stood for by what the page
  // reports as focused when the event lands.
  it('closes and does not take focus the person put elsewhere', async () => {
    const live = channel();
    mount(live);
    await ready();
    fireEvent.click(screen.getByRole('button', { name: '«edit North A»' }));
    await screen.findByTestId('tenant-network-edit-group');
    const toggle = screen.getByTestId('tenant-network-toggle-empty');
    const parentEdit = screen.getByTestId('tenant-network-edit-north');
    const focused = vi.spyOn(parentEdit, 'focus');
    const active = vi.spyOn(document, 'activeElement', 'get').mockReturnValue(toggle);
    live.emit({ kind: 'deleted', ids: ['north-a'] });
    await waitFor(() => expect(screen.queryByTestId('tenant-network-edit-group')).toBeNull());
    active.mockRestore();
    expect(focused).not.toHaveBeenCalled();
  });
});

describe('a place read or managed by its own grant, moved', () => {
  it('keeps "edit" when managed by its own grant and moved under a read-only group', async () => {
    const live = channel();
    const own = PLACES.map((each) => ({ ...each, canManage: each.id === 'north-a' || each.id === 'u2' }));
    const client = fakeClient({ places: own, truncated: false });
    mount(live, client);
    await ready();
    live.emit({ kind: 'place', place: { ...held('north-a'), parentId: 'leaf' } });
    await waitFor(() => expect(client.readTree).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: '«edit North A»' })).toBeTruthy();
  });

  it('a granted top moved under another group not read stays, with all below it', async () => {
    const live = channel();
    const granted = PLACES.filter((each) => ['north', 'u1', 'north-a', 'u2'].includes(each.id));
    const client = fakeClient({ places: granted, truncated: false });
    mount(live, client);
    await ready();
    live.emit({ kind: 'place', place: { ...held('north'), parentId: 'other-unheld' } });
    await waitFor(() => expect(client.readTree).toHaveBeenCalledTimes(2));
    for (const id of ['north', 'u1', 'north-a', 'u2']) await shown(id);
  });

  it('read by its own grant and moved under a group not read, leaves and comes back with the quiet read', async () => {
    const live = channel();
    const client = fakeClient();
    const reads = heldReads(client);
    const below = ['north', 'u1', 'north-a', 'u2'];
    const own = PLACES.filter((each) => below.includes(each.id)).map((each) => ({
      ...each,
      canManage: each.id === 'north-a' || each.id === 'u2',
    }));
    mount(live, client);
    await waitFor(() => expect(reads.answers).toHaveLength(1));
    await act(async () => reads.answers[0]?.({ places: own, truncated: false }));
    await shown('u2');
    live.emit({ kind: 'place', place: { ...held('north-a'), parentId: 'leaf' } });
    await gone('north-a');
    await waitFor(() => expect(reads.answers).toHaveLength(2));
    const moved = own.map((each) => (each.id === 'north-a' ? { ...each, parentId: 'leaf' } : each));
    await act(async () => reads.answers[1]?.({ places: moved, truncated: false }));
    await shown('north-a');
    await shown('u2');
    expect(screen.getByRole('button', { name: '«edit North A»' })).toBeTruthy();
  });
});
