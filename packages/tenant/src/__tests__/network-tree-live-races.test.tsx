// @vitest-environment jsdom
/**
 * The live tree's races and edges found in review (FUT-9278 round 1): a resync
 * during the first read, the echo of the screen's own create arriving before
 * its answer, a granted top renamed, a group moved out of reach and back, and
 * the open panel of a place that left.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type {
  TenantNetworkAnswer,
  TenantNetworkBulkResult,
  TenantNetworkLiveEvent,
  TenantNetworkLivePlace,
  TenantNetworkTree,
} from '../network/client-types';
import { createWebTenantNetwork, type TenantNetworkLiveConfig } from '../network/react';
import { PLACES, config, fakeClient, type FakeClient } from './network-screen-fixtures';

afterEach(cleanup);

interface Channel extends TenantNetworkLiveConfig {
  readonly emit: (event: TenantNetworkLiveEvent) => void;
}

function channel(): Channel {
  const listeners = new Set<(event: TenantNetworkLiveEvent) => void>();
  return {
    subscribe: (apply) => {
      listeners.add(apply);
      return () => listeners.delete(apply);
    },
    emit: (event) => act(() => listeners.forEach((apply) => apply(event))),
  };
}

const mount = (live: Channel, client: FakeClient = fakeClient()) => {
  const { NetworkScreen } = createWebTenantNetwork(config(client, { live }));
  return render(<NetworkScreen />);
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

describe('a resync during the first read', () => {
  it('ends with the tree when the first read answers first', async () => {
    const live = channel();
    const client = fakeClient();
    const reads = heldReads(client);
    mount(live, client);
    live.emit({ kind: 'resync' });
    await waitFor(() => expect(reads.answers).toHaveLength(2));
    await act(async () => reads.answers[0]?.({ places: [...PLACES], truncated: false }));
    await act(async () => reads.answers[1]?.({ places: [...PLACES], truncated: false }));
    await ready();
    await waitFor(() => expect(screen.queryByTestId('tenant-network-loading')).toBeNull());
  });

  it('ends with the tree when the resync answers first', async () => {
    const live = channel();
    const client = fakeClient();
    const reads = heldReads(client);
    mount(live, client);
    live.emit({ kind: 'resync' });
    await waitFor(() => expect(reads.answers).toHaveLength(2));
    await act(async () => reads.answers[1]?.({ places: [...PLACES], truncated: false }));
    await act(async () => reads.answers[0]?.({ places: [...PLACES], truncated: false }));
    await ready();
    await waitFor(() => expect(screen.queryByTestId('tenant-network-loading')).toBeNull());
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
