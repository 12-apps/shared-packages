// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode, type JSX } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { labelsOf } from '../../core/compose';
import { DEMO_CATALOG } from '../../__tests__/demo-catalog';

import type { RbacApiClient } from '../api';
import { RbacProvider } from '../context';
import { createWebRbac } from '../create-web-rbac';
import { createRbacLabels } from '../labels';
import type { NetworkRoleRecord, NetworkRoleWriteResult } from '../network-team/roles-types';
import { PT_BR_RBAC_WEB_COPY } from '../pt-BR';
import type { StoreChainOptions } from '../store-chain/options';
import { PT_BR_STORE_CHAIN_COPY, PT_BR_STORE_CHAIN_LOCKED } from '../store-chain/pt-BR';
import { StoreRolesScreen } from '../store-chain/store-roles-screen';
import type { StoreChainPort, StoreChainSnapshot } from '../store-chain/types';
import { TeamScreen } from '../team-screen';
import { matchingInvites } from '../use-team-data';
import { RbacHttpError, type RbacTransport } from '../transport';

/** What "Exportar" was asked to write: the file itself is not drawn here. */
const exported = vi.hoisted(() => ({ calls: [] as unknown[][] }));
vi.mock('@12-apps/ui/utils', async (actual) => ({
  ...(await actual<Record<string, unknown>>()),
  exportRows: (...args: unknown[]) => {
    exported.calls.push(args);
  },
}));

/** A store in a network: what its Equipe and Papéis add beside today's screens. */

vi.setConfig({ testTimeout: 30_000 });
afterEach(cleanup);

const COPY = PT_BR_RBAC_WEB_COPY;
const CHAIN = PT_BR_STORE_CHAIN_COPY;
const PAGINATION = { total: 1, page: 1, pageSize: 20, pageCount: 1, hasNextPage: false };
const LABELS = createRbacLabels(labelsOf(DEMO_CATALOG));

const holder = (key: string, label: string) => ({ key, label, placeId: 'savassi', invite: false });

const role = (
  name: string,
  label: string,
  level: NetworkRoleRecord['level'],
  extra: Partial<NetworkRoleRecord> = {},
): NetworkRoleRecord => ({
  id: name,
  name,
  label,
  level,
  system: false,
  owner: false,
  description: null,
  permissions: ['orders:read'],
  holders: [],
  ...extra,
});

function snapshot(extra: Partial<StoreChainSnapshot> = {}): StoreChainSnapshot {
  return {
    storeId: 'savassi',
    places: [
      { id: 'net', name: 'Rede Sabor', parentId: null, kind: 'network' },
      { id: 'bh', name: 'Belo Horizonte', parentId: 'net', kind: 'group' },
      { id: 'savassi', name: 'Savassi', parentId: 'bh', kind: 'store' },
    ],
    roles: [
      role('admin', 'Administrador', 'management'),
      role('waiter', 'Garçom', 'stores', { system: true }),
      role('sommelier', 'Sommelier', 'store', { storeId: 'savassi', holders: [holder('u-1', 'Camila')] }),
    ],
    viewer: { permissions: '*' },
    people: [
      { userId: 'u-ana', name: 'Ana Lima', email: 'ana@sabor.com', accesses: [{ placeId: 'net', roles: ['admin'] }] },
      {
        userId: 'chef-1',
        name: 'Camila Barbosa',
        email: 'camila@example.com',
        accesses: [{ placeId: 'bh', roles: ['waiter'] }],
      },
    ],
    elsewhere: ['chef-1'],
    rolesContact: 'Ana Lima',
    ...extra,
  };
}

const ok = async (): Promise<NetworkRoleWriteResult> => ({ ok: true });

function fakePort(value: StoreChainSnapshot | null = snapshot()) {
  return {
    load: vi.fn<StoreChainPort['load']>(async () => value),
    createRole: vi.fn<StoreChainPort['createRole']>(ok),
    saveRole: vi.fn<StoreChainPort['saveRole']>(ok),
    deleteRole: vi.fn<StoreChainPort['deleteRole']>(ok),
  } satisfies StoreChainPort;
}

/** A read the test answers when it chooses. */
function heldAnswer<T>() {
  const held: { answer: (value: T) => void } = { answer: () => {} };
  const promise = new Promise<T>((resolve) => {
    held.answer = resolve;
  });
  return { promise, answer: (value: T) => held.answer(value) };
}

const options = (port: StoreChainPort, notify = vi.fn()): StoreChainOptions => ({
  port,
  copy: CHAIN,
  defaultPermissions: ['orders:read'],
  notify,
});

const member = (userId: string, name: string, email: string) => ({
  userId,
  role: 'CONSERVATOR',
  email,
  name,
  image: null,
  active: true,
  status: 'ENABLED' as const,
});

type Invites = { id: string; email: string; role: string }[];

function fakeApi(pendingInvites: Invites = []): RbacApiClient {
  return {
    listTeam: vi.fn(async (query: string) => {
      const data = query.includes('zzz')
        ? []
        : [member('chef-1', 'Camila Barbosa', 'camila@example.com'), member('u-bia', 'Bia Souza', 'bia@example.com')];
      return { data, pagination: { ...PAGINATION, total: data.length } };
    }),
    teamContext: vi.fn(async () => ({
      customRolesByMember: [],
      assignableRoles: ['CLERK'],
      pendingInvites,
      invitesEnabled: true,
    })),
    getMember: vi.fn(async (userId: string) => ({
      ...member(userId, 'Camila Barbosa', 'camila@example.com'),
      customRoles: [],
      memberSince: '2026-01-01T00:00:00.000Z',
      lastLoginAt: null,
    })),
    listRoles: vi.fn(async () => ({ data: [], pagination: { ...PAGINATION, total: 0 } })),
  } as unknown as RbacApiClient;
}

function Query(): JSX.Element {
  return <output data-testid="query">{useLocation().search}</output>;
}

function mountTeam(port?: StoreChainPort, invites?: Invites, strict = false) {
  const api = fakeApi(invites);
  render(
    <MemoryRouter>
      <RbacProvider permissions={['team:manage']}>
        <TeamScreen
          api={api}
          labels={LABELS}
          systemRoles={['CONSERVATOR', 'CLERK']}
          ownerRoles={DEMO_CATALOG.governance.ownerRoles}
          managePermission="team:manage"
          defaultInviteRole="CLERK"
          copy={COPY}
          storeChain={port && options(port)}
        />
        <Query />
      </RbacProvider>
    </MemoryRouter>,
    strict ? { wrapper: StrictMode } : undefined,
  );
  return api;
}

/** What today's roles screen lists for the store. */
function rolesApi(): RbacApiClient {
  const row = {
    id: 'r1',
    name: 'Voluntário',
    description: null,
    permissions: ['orders:read'],
    kind: 'CUSTOM',
    locked: false,
  };
  return {
    ...fakeApi(),
    listRoles: vi.fn(async () => ({ data: [row], pagination: PAGINATION })),
  };
}

/** A port whose every read waits for the test: `answer` gives the latest one a snapshot (or null), `refuse` fails it. */
function deferredPort() {
  const reads: { resolve: (value: StoreChainSnapshot | null) => void; reject: (error: Error) => void }[] = [];
  const port = fakePort();
  port.load.mockImplementation(() => new Promise((resolve, reject) => reads.push({ resolve, reject })));
  const latest = () => reads[reads.length - 1];
  return {
    port,
    answer: async (value: StoreChainSnapshot | null) => {
      await act(async () => latest()?.resolve(value));
    },
    refuse: async (error: Error) => {
      await act(async () => latest()?.reject(error));
    },
  };
}

function mountRoles(
  port: StoreChainPort,
  permissions = ['roles:manage'],
  notify = vi.fn(),
  readPermission?: string,
) {
  render(
    <MemoryRouter>
      <RbacProvider permissions={permissions}>
        <StoreRolesScreen
          api={rolesApi()}
          tenantSlug="savassi"
          permissions={DEMO_CATALOG.permissions}
          governance={DEMO_CATALOG.governance}
          labels={LABELS}
          managePermission="roles:manage"
          readPermission={readPermission}
          copy={COPY}
          seeds={new Map()}
          chain={options(port, notify)}
        />
      </RbacProvider>
    </MemoryRouter>,
  );
}

/** A test id that sits on the input or on its wrapper. */
function inputOf(testId: string): HTMLInputElement {
  const element = screen.getByTestId(testId);
  return (element.tagName === 'INPUT' ? element : element.querySelector('input')) as HTMLInputElement;
}

const searchFor = (value: string) => fireEvent.change(inputOf('store-chain-search'), { target: { value } });

/**
 * Types in the search and runs its 250 ms pause on a fake clock. On a loaded
 * runner that pause and the render after it outlast a wait's default second.
 */
async function searchPastThePause(value: string): Promise<void> {
  vi.useFakeTimers();
  try {
    searchFor(value);
    await act(async () => {
      vi.advanceTimersByTime(250);
    });
  } finally {
    vi.useRealTimers();
  }
}

/** The search boxes the roster's grid draws itself. */
const gridSearches = () => within(screen.getByTestId('team-grid-container')).queryAllByRole('textbox');

/** Where `later` sits after `earlier` in the page. */
const follows = (earlier: Node, later: Node) =>
  Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);

async function openEdit(userId: string) {
  fireEvent.click(await screen.findByTestId(`team-actions-${userId}`));
  fireEvent.click(await screen.findByText(COPY.teamRowMenu.editRoles));
  return screen.findByTestId('role-edit-dialog');
}

describe('store Equipe in a network', () => {
  it('shows the roster under "Da loja" and the chain accesses under "Da rede" (R-Q8, T-Q6)', async () => {
    mountTeam(fakePort());
    const chain = await screen.findByTestId('store-chain-accesses');
    expect(screen.getByText(CHAIN.ownSection)).toBeTruthy();
    expect(within(chain).getByText(CHAIN.chainHint)).toBeTruthy();
    expect(within(chain).getByText('Toda a rede · Administrador')).toBeTruthy();
    await waitFor(() => expect(within(chain).queryByRole('button')).toBeNull());
    // Camila has both kinds of access, so she is in both (R-Q10).
    expect(within(chain).getByText('Belo Horizonte inteira · Garçom')).toBeTruthy();
    expect(await screen.findByTestId('team-actions-chef-1')).toBeTruthy();
  });

  it('has one search, which filters both sections (C-Q8)', async () => {
    const api = mountTeam(fakePort());
    await screen.findByTestId('store-chain-accesses');
    await screen.findByTestId('team-actions-chef-1');
    expect(gridSearches()).toHaveLength(0);
    await searchPastThePause('camila');
    await waitFor(() => expect(screen.queryByTestId('store-chain-person-u-ana')).toBeNull());
    expect(screen.getByTestId('store-chain-person-chef-1')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('query').textContent).toContain('q=camila'));
    await waitFor(() => expect(vi.mocked(api.listTeam).mock.lastCall?.[0]).toContain('camila'));
  });

  it('says "Ninguém encontrado." in a section with no match, and clears the one search', async () => {
    mountTeam(fakePort());
    await screen.findByTestId('store-chain-accesses');
    await screen.findByTestId('team-actions-chef-1');
    searchFor('zzz');
    expect(screen.getByTestId('store-chain-nobody').textContent).toBe(CHAIN.nobodyFound);
    const empty = await screen.findByTestId('team-empty-filtered', {}, { timeout: 5000 });
    expect(empty.textContent).toContain(CHAIN.nobodyFound);
    expect(empty.textContent).not.toContain(COPY.dataViews.grid.emptyFilteredHint);
    fireEvent.click(screen.getByTestId('team-empty-clear'));
    await waitFor(() => expect(inputOf('store-chain-search').value).toBe(''));
    expect(screen.getByTestId('query').textContent).not.toContain('q=');
    expect(await screen.findByTestId('team-actions-chef-1')).toBeTruthy();
  });

  it('lists a pending invite only when its e-mail matches the one search (C-Q8)', async () => {
    mountTeam(fakePort(), [{ id: 'i-1', email: 'nova@example.com', role: 'CLERK' }]);
    await screen.findAllByText('nova@example.com');
    searchFor('zzz');
    const empty = await screen.findByTestId('team-empty-filtered', {}, { timeout: 5000 });
    expect(empty.textContent).toContain(CHAIN.nobodyFound);
    expect(screen.queryAllByText('nova@example.com')).toHaveLength(0);
    await searchPastThePause('NOVA');
    expect(await screen.findAllByText('nova@example.com')).not.toHaveLength(0);
  });

  it("keeps a second search when the roster's grid would echo the first one back (FUT-8766)", async () => {
    mountTeam(fakePort(), [{ id: 'i-1', email: 'nova@example.com', role: 'CLERK' }]);
    await screen.findAllByText('nova@example.com');
    vi.useFakeTimers();
    try {
      searchFor('zzz');
      // The box writes `q=zzz` at 250 ms, and `NOVA` is typed before React
      // renders that write, so the box's next write is due right before the
      // grid's own 250 ms echo of `zzz` would be.
      await act(async () => {
        vi.advanceTimersByTime(250);
        searchFor('NOVA');
      });
      await act(async () => {
        vi.advanceTimersByTime(250);
      });
      await act(async () => {
        vi.advanceTimersByTime(250);
      });
      expect(screen.getByTestId('query').textContent).toBe('?q=NOVA');
      expect(inputOf('store-chain-search').value).toBe('NOVA');
    } finally {
      vi.useRealTimers();
    }
    expect(await screen.findAllByText('nova@example.com')).not.toHaveLength(0);
  });

  it('keeps the newer search when a filter is picked right after typing in the box (FUT-8766)', async () => {
    mountTeam(fakePort(), [{ id: 'i-1', email: 'nova@example.com', role: 'CLERK' }]);
    await screen.findAllByText('nova@example.com');
    vi.useFakeTimers();
    try {
      searchFor('zzz');
      for (let step = 0; step < 4; step += 1) {
        await act(async () => {
          vi.advanceTimersByTime(250);
        });
      }
      expect(screen.getByTestId('query').textContent).toBe('?q=zzz');
      // `NOVA` is typed, and the status pill picked 100 ms later: the pill's
      // query still carries the grid's `zzz` and is held on the search timer,
      // and the box writes `q=NOVA` before that timer fires.
      searchFor('NOVA');
      await act(async () => {
        vi.advanceTimersByTime(100);
      });
      const pill = screen.getByTestId('team-filter-status');
      fireEvent.click(pill.querySelector('button') ?? pill);
      const options = screen.getAllByText(COPY.teamTable.status.active);
      fireEvent.click(options[options.length - 1]!);
      // The box's write lands first, and is rendered, before the held timer fires.
      await act(async () => {
        vi.advanceTimersByTime(150);
      });
      for (let step = 0; step < 4; step += 1) {
        await act(async () => {
          vi.advanceTimersByTime(250);
        });
      }
      const url = screen.getByTestId('query').textContent ?? '';
      expect(url).toContain('q=NOVA');
      expect(url).toContain('status_in=ENABLED');
      expect(inputOf('store-chain-search').value).toBe('NOVA');
    } finally {
      vi.useRealTimers();
    }
  });

  it('says the invite holds only in this store (C-Q7)', async () => {
    mountTeam(fakePort());
    await screen.findByTestId('store-chain-accesses');
    fireEvent.click(await screen.findByTestId('add-admin-button'));
    const dialog = await screen.findByTestId('invite-dialog');
    expect(within(dialog).getByText('O acesso vale só na Savassi.')).toBeTruthy();
  });

  it('says on "Editar" that other stores keep their access, only for who has one (T-Q7)', async () => {
    mountTeam(fakePort());
    await screen.findByTestId('store-chain-accesses');
    const dialog = await openEdit('chef-1');
    expect(within(dialog).getByText('O acesso vale só na Savassi.')).toBeTruthy();
    expect(within(dialog).getByText(CHAIN.othersUnchanged)).toBeTruthy();
  });

  it('leaves the second line out for who works nowhere else', async () => {
    mountTeam(fakePort(snapshot({ elsewhere: [] })));
    await screen.findByTestId('store-chain-accesses');
    const dialog = await openEdit('chef-1');
    expect(within(dialog).getByText('O acesso vale só na Savassi.')).toBeTruthy();
    await waitFor(() => expect(within(dialog).queryByText(CHAIN.othersUnchanged)).toBeNull());
  });

  it.each([
    { store: 'no port', port: () => undefined },
    { store: 'no network', port: () => fakePort(null) },
  ])("is today's screen with $store", async ({ port }) => {
    mountTeam(port());
    await screen.findByTestId('team-actions-chef-1');
    await waitFor(() => expect(screen.queryByTestId('store-chain-accesses')).toBeNull());
    await waitFor(() => expect(screen.queryByTestId('store-chain-search')).toBeNull());
    await waitFor(() => expect(screen.queryByText(CHAIN.ownSection)).toBeNull());
    expect(gridSearches()).toHaveLength(1);
  });

  it('holds "Exportar" while the first chain read is out, then exports the drawn rows (FUT-8315)', async () => {
    exported.calls.length = 0;
    const { port, answer } = deferredPort();
    await settle(mountTeam(port));
    await screen.findByTestId('store-chain-loading');
    const held = screen.getByRole('button', { name: COPY.teamScreen.exportAction });
    expect((held as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(held);
    await waitFor(() => expect(screen.queryByRole('menuitem', { name: 'CSV (.csv)' })).toBeNull());
    expect(exported.calls).toHaveLength(0);

    await answer(null);
    await screen.findByTestId('team-actions-chef-1');
    fireEvent.click(screen.getByRole('button', { name: COPY.teamScreen.exportAction }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'CSV (.csv)' }));
    await waitFor(() => expect(exported.calls).toHaveLength(1));
    expect((exported.calls[0]?.[1] as unknown[]).length).toBeGreaterThan(0);
  });

  /** Lets the team data land while the chain read is still out. */
  async function settle(api: RbacApiClient): Promise<void> {
    await waitFor(() => expect(api.teamContext).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  }

  it('holds one placeholder while the first read is out, and draws the frame in its place for a network (F6, F8-R4)', async () => {
    const { port, answer } = deferredPort();
    await settle(mountTeam(port));
    const header = screen.getByTestId('add-admin-button');
    const placeholder = await screen.findByTestId('store-chain-loading');
    expect(follows(header, placeholder)).toBe(true);
    await waitFor(() => {
      expect(screen.queryByTestId('store-chain-search')).toBeNull();
      expect(screen.queryByText(CHAIN.ownSection)).toBeNull();
      expect(screen.queryByTestId('team-grid-container')).toBeNull();
    });
    await answer(snapshot());
    const accesses = await screen.findByTestId('store-chain-accesses');
    const search = screen.getByTestId('store-chain-search');
    const own = screen.getByText(CHAIN.ownSection);
    const roster = screen.getByTestId('team-grid-container');
    expect(screen.getByTestId('add-admin-button')).toBe(header);
    expect(follows(header, search) && follows(search, own) && follows(own, roster) && follows(roster, accesses)).toBe(
      true,
    );
    expect(gridSearches()).toHaveLength(0);
    await waitFor(() => expect(screen.queryByTestId('store-chain-loading')).toBeNull());
  });

  it('keeps what was typed in the search when the read after a failure answers (F6)', async () => {
    const { port, answer, refuse } = deferredPort();
    await settle(mountTeam(port));
    await refuse(new Error('down'));
    const failed = await screen.findByTestId('store-chain-failed');
    fireEvent.click(within(failed).getByRole('button', { name: CHAIN.retry }));
    searchFor('Bruno');
    await answer(snapshot());
    await screen.findByTestId('store-chain-accesses');
    expect(inputOf('store-chain-search').value).toBe('Bruno');
    await waitFor(() => expect(screen.getByTestId('query').textContent).toContain('q=Bruno'));
  });

  it('takes nothing away from a store in no network: the roster comes in the placeholder\'s place, and focus stays (F8-R4)', async () => {
    const { port, answer } = deferredPort();
    await settle(mountTeam(port));
    const placeholder = await screen.findByTestId('store-chain-loading');
    const body = placeholder.parentElement!;
    const slot = [...body.children].indexOf(placeholder);
    const header = screen.getByTestId('add-admin-button');
    await userEvent.tab();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
    const focusedBefore = [document.activeElement];
    // Nothing a store in no network would lose is on screen while the read is out.
    await waitFor(() => {
      expect(screen.queryByTestId('store-chain-search')).toBeNull();
      expect(screen.queryByText(CHAIN.ownSection)).toBeNull();
    });
    await answer(null);
    const roster = await screen.findByTestId('team-grid-container');
    expect(within(roster).queryAllByTestId(/^team-actions-/).length).toBeGreaterThan(0);
    // The roster sits where the placeholder sat, under the same header.
    expect(body.isConnected).toBe(true);
    expect(body.children.item(slot)?.contains(roster)).toBe(true);
    expect(screen.getByTestId('add-admin-button')).toBe(header);
    expect(follows(header, roster)).toBe(true);
    await waitFor(() => {
      expect(document.activeElement).toBe(focusedBefore[0]);
      expect(screen.queryByTestId('store-chain-loading')).toBeNull();
      expect(gridSearches()).toHaveLength(1);
    });
  });

  it('reports a failed chain read once, as store-chain-load, and never the plan’s 402 (FUT-9325)', async () => {
    const failure = new Error('500');
    const onError = vi.fn<NonNullable<StoreChainPort['onError']>>();
    const port = { ...fakePort(), onError };
    port.load.mockRejectedValueOnce(failure);
    mountTeam(port);
    await screen.findByTestId('store-chain-failed');
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure, 'store-chain-load');
    cleanup();
    onError.mockClear();
    port.load.mockRejectedValueOnce(new RbacHttpError(402, '/store-chain'));
    mountTeam(port);
    await screen.findByTestId('store-chain-failed');
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports a chain read that keeps failing once under StrictMode, with the fallback drawn (FUT-9325)', async () => {
    const failure = new Error('500');
    const onError = vi.fn<NonNullable<StoreChainPort['onError']>>();
    const port = { ...fakePort(), onError };
    port.load.mockRejectedValue(failure);
    mountTeam(port, undefined, true);
    await screen.findByTestId('store-chain-failed');
    expect(await screen.findByTestId('team-grid-container')).toBeTruthy();
    expect(screen.getByText(CHAIN.ownSection)).toBeTruthy();
    await waitFor(() => expect(port.load).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure, 'store-chain-load');
  });

  it('keeps the search and "Da loja" when the chain read fails, with a retry in "Da rede"\'s place', async () => {
    const port = fakePort();
    port.load.mockRejectedValueOnce(new Error('down'));
    mountTeam(port);
    const failed = await screen.findByTestId('store-chain-failed');
    const roster = await screen.findByTestId('team-grid-container');
    const search = screen.getByTestId('store-chain-search');
    expect(follows(roster, failed)).toBe(true);
    await waitFor(() => {
      expect(screen.queryByText(CHAIN.chainSection)).toBeNull();
      expect(screen.getByText(CHAIN.ownSection)).toBeTruthy();
      expect(gridSearches()).toHaveLength(0);
    });
    fireEvent.click(within(failed).getByRole('button', { name: CHAIN.retry }));
    expect(await screen.findByTestId('store-chain-accesses')).toBeTruthy();
    expect(screen.getByTestId('store-chain-search')).toBe(search);
    await waitFor(() => {
      expect(screen.queryByTestId('store-chain-failed')).toBeNull();
    });
  });

  /** The roster's own search box, the one today's screen draws in the grid's bar. */
  function rosterSearch(): HTMLInputElement | null {
    const box = within(screen.getByTestId('team-grid-container')).queryByTestId('team-search-all');
    if (!box) return null;
    return (box.tagName === 'INPUT' ? box : box.querySelector('input')) as HTMLInputElement | null;
  }

  it('moves focus and what was typed to the roster\'s search when the read after a failure answers no network (F1-R4)', async () => {
    const { port, answer, refuse } = deferredPort();
    await settle(mountTeam(port));
    await refuse(new Error('down'));
    const failed = await screen.findByTestId('store-chain-failed');
    fireEvent.click(within(failed).getByRole('button', { name: CHAIN.retry }));
    const box = inputOf('store-chain-search');
    await userEvent.click(box);
    searchFor('Bru');
    await waitFor(() => expect(document.activeElement).toBe(box));
    await answer(null);
    await waitFor(() => expect(screen.queryByTestId('store-chain-search')).toBeNull());
    await waitFor(() => {
      const today = rosterSearch();
      expect(today).not.toBeNull();
      expect(today!.value).toBe('Bru');
      expect(document.activeElement).toBe(today);
      expect(today!.selectionStart).toBe(3);
      expect(today!.selectionEnd).toBe(3);
    });
  });

  it('moves focus to the roster\'s folded search on a phone when the read after a failure answers no network (FUT-9076)', async () => {
    // A 390-wide phone: the grid's bar has room only for the search's magnifier.
    class PhoneRow {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe(target: Element): void {
        this.callback(
          [{ target, contentRect: { width: 342 } } as unknown as ResizeObserverEntry],
          this as unknown as ResizeObserver,
        );
      }
      unobserve(): void {}
      disconnect(): void {}
    }
    vi.stubGlobal('ResizeObserver', PhoneRow);
    try {
      const { port, answer, refuse } = deferredPort();
      await settle(mountTeam(port));
      await refuse(new Error('down'));
      const failed = await screen.findByTestId('store-chain-failed');
      fireEvent.click(within(failed).getByRole('button', { name: CHAIN.retry }));
      const box = inputOf('store-chain-search');
      await userEvent.click(box);
      searchFor('An');
      await waitFor(() => expect(document.activeElement).toBe(box));
      await answer(null);
      await waitFor(() => expect(screen.queryByTestId('store-chain-search')).toBeNull());
      const folded = await screen.findByTestId('team-search-all-collapsed');
      expect(rosterSearch()).toBeNull();
      await waitFor(() => expect(document.activeElement).toBe(folded));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('leaves focus where it was when the search did not have it and the read answers no network', async () => {
    const { port, answer } = deferredPort();
    await settle(mountTeam(port));
    await answer(null);
    await waitFor(() => {
      expect(rosterSearch()).not.toBeNull();
      expect(document.activeElement).toBe(document.body);
    });
  });

  it('keeps the focused search, and what was typed, when the read after a failure fails again (F1-R4)', async () => {
    const { port, refuse } = deferredPort();
    await settle(mountTeam(port));
    await refuse(new Error('down'));
    fireEvent.click(within(await screen.findByTestId('store-chain-failed')).getByRole('button', { name: CHAIN.retry }));
    await waitFor(() => expect(port.load).toHaveBeenCalledTimes(2));
    const box = inputOf('store-chain-search');
    await userEvent.click(box);
    searchFor('Bru');
    await refuse(new Error('down'));
    await screen.findByTestId('store-chain-failed');
    expect(inputOf('store-chain-search')).toBe(box);
    expect(box.value).toBe('Bru');
    await waitFor(() => expect(document.activeElement).toBe(box));
  });

  it('keeps the search and "Da loja" when the plan lacks "Da rede" (M5)', async () => {
    const { port, refuse } = deferredPort();
    render(
      <MemoryRouter>
        <RbacProvider permissions={['team:manage']}>
          <TeamScreen
            api={fakeApi()}
            labels={LABELS}
            systemRoles={['CONSERVATOR', 'CLERK']}
            ownerRoles={DEMO_CATALOG.governance.ownerRoles}
            managePermission="team:manage"
            defaultInviteRole="CLERK"
            copy={COPY}
            storeChain={{
              ...options(port),
              planLock: {
                promptOf: (error) =>
                  error instanceof Error && error.message === '402' ? { feature: 'team.scoped_assignments' } : null,
                requestUpsell: vi.fn(),
              },
            }}
          />
        </RbacProvider>
      </MemoryRouter>,
    );
    await refuse(new Error('down'));
    fireEvent.click(within(await screen.findByTestId('store-chain-failed')).getByRole('button', { name: CHAIN.retry }));
    await screen.findByTestId('team-actions-chef-1');
    const search = screen.getByTestId('store-chain-search');
    const own = screen.getByText(CHAIN.ownSection);
    await refuse(new Error('402'));
    const locked = await screen.findByTestId('store-chain-locked');
    expect(screen.getByTestId('store-chain-search')).toBe(search);
    expect(screen.getByText(CHAIN.ownSection)).toBe(own);
    expect(follows(screen.getByTestId('team-grid-container'), locked)).toBe(true);
    expect(gridSearches()).toHaveLength(0);
  });

  it('U2-R5 keeps "Tentar de novo" mounted, busy, over the roster while Equipe reads again, and drops it when the read answers', async () => {
    const port = fakePort();
    const second = heldAnswer<StoreChainSnapshot>();
    port.load.mockRejectedValueOnce(new Error('down'));
    port.load.mockReturnValueOnce(second.promise);
    mountTeam(port);
    const failed = await screen.findByTestId('store-chain-failed');
    await screen.findByTestId('team-actions-chef-1');
    fireEvent.click(within(failed).getByRole('button', { name: CHAIN.retry }));
    await waitFor(() => expect(port.load).toHaveBeenCalledTimes(2));
    const retry = within(screen.getByTestId('store-chain-failed')).getByRole('button', { name: CHAIN.retry });
    expect((retry as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('team-actions-chef-1')).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByTestId('store-chain-loading')).toBeNull();
      expect(screen.queryByTestId('team-loading')).toBeNull();
      expect(screen.queryByText(CHAIN.chainSection)).toBeNull();
    });
    second.answer(snapshot());
    expect(await screen.findByTestId('store-chain-accesses')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('store-chain-failed')).toBeNull());
  });
});

describe('pending invites under a search, in any store', () => {
  const context = {
    customRolesByMember: [],
    assignableRoles: [],
    pendingInvites: [
      { id: 'i-1', email: 'jose@example.com', role: 'CLERK' },
      { id: 'i-2', email: 'nova@example.com', role: 'CLERK' },
    ],
    invitesEnabled: true,
  };
  const found = (query: string) =>
    matchingInvites(context, new URLSearchParams(query)).map((invite) => invite.id);

  it('matches the e-mail the way a person is matched: case and accents apart', () => {
    expect(found('')).toEqual(['i-1', 'i-2']);
    expect(found('q=%20JOS%C3%89%20')).toEqual(['i-1']);
    expect(found('q=zzz')).toEqual([]);
  });
});

describe('store Papéis in a network', () => {
  it('lists the store roles first, then the chain roles without the management ones (T-P3, R-P10)', async () => {
    mountRoles(fakePort());
    const own = await screen.findByTestId('network-roles-store');
    const chain = screen.getByTestId('network-roles-stores');
    expect(within(own).getByText('Só da Savassi')).toBeTruthy();
    expect(own.compareDocumentPosition(chain) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(chain).getByText(CHAIN.roles.chainHint)).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('network-roles-management')).toBeNull());
    expect(screen.getByRole('button', { name: 'Editar Sommelier' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ver Garçom' })).toBeTruthy();
  });

  it('hides "Só da <loja>" when the store has no role of its own', async () => {
    mountRoles(fakePort(snapshot({ roles: [role('waiter', 'Garçom', 'stores')] })));
    await screen.findByTestId('network-roles-stores');
    await waitFor(() => expect(screen.queryByTestId('network-roles-store')).toBeNull());
  });

  it('opens a chain role to read, saying whom to ask (R-P9)', async () => {
    mountRoles(fakePort());
    fireEvent.click(await screen.findByRole('button', { name: 'Ver Garçom' }));
    const panel = await screen.findByTestId('network-role-panel');
    expect(panel.textContent).toContain(CHAIN.roles.askContact('Ana Lima', 'Savassi'));
    await waitFor(() => expect(within(panel).queryByTestId('role-submit')).toBeNull());
  });

  it("tells a reader the store's own role is the store's, not the network's", async () => {
    mountRoles(fakePort(), ['roles:read'], vi.fn(), 'roles:read');
    fireEvent.click(await screen.findByRole('button', { name: 'Ver Sommelier' }));
    const panel = await screen.findByTestId('network-role-panel');
    expect(panel.textContent).toContain('Este papel só existe na Savassi.');
    expect(panel.textContent).not.toContain('é da rede');
  });

  it("leaves another store's own roles out", async () => {
    const roles = [
      role('sommelier', 'Sommelier', 'store', { storeId: 'savassi' }),
      role('caixa-pampulha', 'Caixa Pampulha', 'store', { storeId: 'pampulha' }),
    ];
    mountRoles(fakePort(snapshot({ roles })));
    await screen.findByText('Sommelier');
    await waitFor(() => expect(screen.queryByText('Caixa Pampulha')).toBeNull());
  });

  it("edits the store's role without listing who holds it (R-P8)", async () => {
    mountRoles(fakePort());
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Sommelier' }));
    const panel = await screen.findByTestId('network-role-panel');
    expect(panel.textContent).toContain('Este papel só existe na Savassi.');
    expect(panel.textContent).not.toContain('Camila');
    expect(within(panel).getByTestId('role-submit')).toBeTruthy();
  });

  it('creates a role of this store and reads again (R-P8)', async () => {
    const port = fakePort();
    const notify = vi.fn();
    mountRoles(port, ['roles:manage'], notify);
    await screen.findByTestId('network-roles-stores');
    fireEvent.click(screen.getByTestId('add-role-button'));
    const panel = await screen.findByTestId('network-role-panel');
    expect(panel.textContent).toContain('Este papel só existe na Savassi.');
    fireEvent.change(within(panel).getByTestId('role-name'), { target: { value: 'Adega' } });
    fireEvent.click(within(panel).getByTestId('role-submit'));
    await waitFor(() => expect(notify).toHaveBeenCalled());
    expect(port.createRole).toHaveBeenCalledWith({
      name: 'Adega',
      description: null,
      permissions: ['orders:read'],
      level: 'store',
      storeId: 'savassi',
    });
    await waitFor(() => expect(port.load).toHaveBeenCalledTimes(2));
  });

  it('lists every role the store owns under "Só da <loja>", every_store ones too, editable (F1)', async () => {
    const roles = [
      role('waiter', 'Garçom', 'stores'),
      role('sommelier', 'Sommelier', 'store', { storeId: 'savassi' }),
      role('caixa', 'Caixa da loja', 'stores', { storeId: 'savassi' }),
    ];
    const port = fakePort(snapshot({ roles }));
    mountRoles(port);
    const own = await screen.findByTestId('network-roles-store');
    const chain = screen.getByTestId('network-roles-stores');
    expect(within(own).getByText('Caixa da loja')).toBeTruthy();
    expect(within(own).getByText('Sommelier')).toBeTruthy();
    await waitFor(() => {
      expect(within(chain).getByText('Garçom')).toBeTruthy();
      expect(within(chain).queryByText('Caixa da loja')).toBeNull();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Editar Caixa da loja' }));
    const panel = await screen.findByTestId('network-role-panel');
    expect(panel.textContent).toContain('Este papel só existe na Savassi.');
    // The store saves it at the one level a store writes, so the server takes it (R3-code F1).
    fireEvent.click(within(panel).getByTestId('role-submit'));
    await waitFor(() => expect(port.saveRole).toHaveBeenCalledTimes(1));
    expect(port.saveRole).toHaveBeenCalledWith('caixa', expect.objectContaining({ level: 'store', storeId: 'savassi' }));
  });

  it('draws the header and "Novo papel" at once, with one skeleton where both blocks go (F3, F6)', async () => {
    const port = fakePort();
    const answers: ((value: StoreChainSnapshot | null) => void)[] = [];
    port.load.mockReturnValue(new Promise((resolve) => answers.push(resolve)));
    mountRoles(port);
    const title = await screen.findByText(COPY.rolesList.title);
    const create = screen.getByTestId('add-role-button');
    const loading = screen.getByTestId('store-chain-loading');
    expect(screen.getAllByTestId('store-chain-loading')).toHaveLength(1);
    expect(follows(create, loading)).toBe(true);
    await waitFor(() => {
      expect(screen.queryByTestId('roles-loading')).toBeNull();
      expect(screen.queryByTestId('roles-grid')).toBeNull();
      expect(screen.queryByText(CHAIN.chainSection)).toBeNull();
    });
    await act(async () => answers[0]?.(snapshot()));
    const stores = await screen.findByTestId('network-roles-stores');
    // The header is not drawn again: the same nodes before and after the answer.
    expect(screen.getByText(COPY.rolesList.title)).toBe(title);
    expect(screen.getByTestId('add-role-button')).toBe(create);
    expect(follows(create, screen.getByTestId('network-roles-store'))).toBe(true);
    expect(follows(create, stores)).toBe(true);
    await waitFor(() => expect(screen.queryByTestId('store-chain-loading')).toBeNull());
  });

  it.each([
    { answer: 'no network', failed: false },
    { answer: 'a failed read', failed: true },
  ])('holds "Novo papel" until the read answers, then creates on today\'s screen after $answer (F1-R4)', async ({
    failed,
  }) => {
    const { port, answer, refuse } = deferredPort();
    mountRoles(port);
    const pending = await screen.findByTestId('add-role-button');
    expect((pending as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(pending);
    await (failed ? refuse(new Error('down')) : answer(null));
    await screen.findByTestId('roles-grid');
    const create = screen.getByTestId('add-role-button') as HTMLButtonElement;
    expect(create.disabled).toBe(false);
    fireEvent.click(create);
    expect(await screen.findByTestId('role-dialog')).toBeTruthy();
  });

  it('reads nothing for who may not see roles', () => {
    const port = fakePort();
    mountRoles(port, []);
    expect(screen.getByTestId('roles-not-found')).toBeTruthy();
    expect(port.load).not.toHaveBeenCalled();
  });

  it("is today's screen in a store in no network", async () => {
    mountRoles(fakePort(null));
    expect(await screen.findByTestId('roles-grid')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('network-roles-stores')).toBeNull());
  });

  it("keeps today's roles when the chain read fails, with a retry that reaches the chain", async () => {
    const port = fakePort();
    port.load.mockRejectedValueOnce(new Error('down'));
    mountRoles(port);
    const failed = await screen.findByTestId('store-chain-failed');
    expect(await screen.findByText('Voluntário')).toBeTruthy();
    expect(screen.getByTestId('roles-grid')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(CHAIN.chainSection)).toBeNull());
    fireEvent.click(within(failed).getByRole('button', { name: CHAIN.retry }));
    expect(await screen.findByTestId('network-roles-stores')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('store-chain-failed')).toBeNull());
  });

  it('U2-R5 keeps "Tentar de novo" mounted, busy, while its own read runs, and drops it when the read answers', async () => {
    const port = fakePort();
    const second = heldAnswer<StoreChainSnapshot>();
    port.load.mockRejectedValueOnce(new Error('down'));
    port.load.mockReturnValueOnce(second.promise);
    mountRoles(port);
    const failed = await screen.findByTestId('store-chain-failed');
    fireEvent.click(within(failed).getByRole('button', { name: CHAIN.retry }));
    await waitFor(() => expect(port.load).toHaveBeenCalledTimes(2));
    const retry = within(screen.getByTestId('store-chain-failed')).getByRole('button', { name: CHAIN.retry });
    expect((retry as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Voluntário')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('store-chain-loading')).toBeNull());
    second.answer(snapshot());
    expect(await screen.findByTestId('network-roles-stores')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('store-chain-failed')).toBeNull());
  });

  it("after a failed read, a retry stays on today's screen when it answers no network", async () => {
    const port = fakePort();
    port.load.mockRejectedValueOnce(new Error('down'));
    port.load.mockReturnValueOnce(Promise.resolve(null));
    mountRoles(port);
    const failed = await screen.findByTestId('store-chain-failed');
    await screen.findByText('Voluntário');
    fireEvent.click(within(failed).getByRole('button', { name: CHAIN.retry }));
    await waitFor(() => expect(screen.queryByTestId('store-chain-failed')).toBeNull());
    expect(screen.getByText('Voluntário')).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByTestId('store-chain-loading')).toBeNull();
      expect(screen.queryByTestId('roles-loading')).toBeNull();
    });
  });
});

/** A read the network's plan refuses (F2): the host names the offer, the screen asks for it on a tap. */
describe('"Da rede" under a plan that lacks it', () => {
  class PlanRefusal extends Error {}
  const PROMPT = { feature: 'team.scoped_assignments' };

  function lockedOptions(port: StoreChainPort, requestUpsell = vi.fn()): StoreChainOptions {
    return {
      ...options(port),
      planLock: {
        promptOf: (error) => (error instanceof PlanRefusal ? PROMPT : null),
        requestUpsell,
      },
    };
  }

  function lockedPort() {
    const port = fakePort();
    port.load.mockRejectedValue(new PlanRefusal('402'));
    return port;
  }

  function mountLockedTeam(chain: StoreChainOptions) {
    render(
      <MemoryRouter>
        <RbacProvider permissions={['team:manage']}>
          <TeamScreen
            api={fakeApi()}
            labels={LABELS}
            systemRoles={['CONSERVATOR', 'CLERK']}
            ownerRoles={DEMO_CATALOG.governance.ownerRoles}
            managePermission="team:manage"
            defaultInviteRole="CLERK"
            copy={COPY}
            storeChain={chain}
          />
        </RbacProvider>
      </MemoryRouter>,
    );
  }

  function mountLockedRoles(chain: StoreChainOptions) {
    render(
      <MemoryRouter>
        <RbacProvider permissions={['roles:manage']}>
          <StoreRolesScreen
            api={rolesApi()}
            tenantSlug="savassi"
            permissions={DEMO_CATALOG.permissions}
            governance={DEMO_CATALOG.governance}
            labels={LABELS}
            managePermission="roles:manage"
            copy={COPY}
            seeds={new Map()}
            chain={chain}
          />
        </RbacProvider>
      </MemoryRouter>,
    );
  }

  it.each([
    { screenName: 'Equipe', mount: mountLockedTeam, today: 'team-actions-chef-1' },
    { screenName: 'Papéis', mount: mountLockedRoles, today: 'roles-grid' },
  ])('$screenName draws a locked "Da rede" with one action, asking for the plan only on a tap', async ({
    mount,
    today,
  }) => {
    const requestUpsell = vi.fn();
    mount(lockedOptions(lockedPort(), requestUpsell));
    const locked = await screen.findByTestId('store-chain-locked');
    expect(await screen.findByTestId(today)).toBeTruthy();
    expect(within(locked).getByText(CHAIN.chainSection)).toBeTruthy();
    expect(within(locked).getByText(PT_BR_STORE_CHAIN_LOCKED.body)).toBeTruthy();
    const actions = within(locked).getAllByRole('button');
    expect(actions).toHaveLength(1);
    expect(actions[0]?.textContent).toBe(PT_BR_STORE_CHAIN_LOCKED.action);
    await waitFor(() => expect(screen.queryByTestId('store-chain-failed')).toBeNull());
    expect(requestUpsell).not.toHaveBeenCalled();
    const trigger = actions[0]!;
    const focusedOnRequest: (Element | null)[] = [];
    requestUpsell.mockImplementation(() => focusedOnRequest.push(document.activeElement));
    // A real tap: the pointer focuses the button, then clicks it.
    await userEvent.setup().click(trigger);
    expect(requestUpsell).toHaveBeenCalledTimes(1);
    expect(requestUpsell).toHaveBeenCalledWith(PROMPT);
    // The host's dialog opens over the focused trigger, so closing it returns focus there.
    expect(focusedOnRequest).toEqual([trigger]);
  });

  it('draws the bundled locked note for a host copy pack that has no "locked"', async () => {
    const hostPack: StoreChainOptions['copy'] = { ...CHAIN };
    delete hostPack.locked;
    const requestUpsell = vi.fn();
    mountLockedTeam({ ...lockedOptions(lockedPort(), requestUpsell), copy: hostPack });
    const locked = await screen.findByTestId('store-chain-locked');
    expect(within(locked).getByText(PT_BR_STORE_CHAIN_LOCKED.body)).toBeTruthy();
    const actions = within(locked).getAllByRole('button');
    expect(actions).toHaveLength(1);
    expect(actions[0]?.textContent).toBe(PT_BR_STORE_CHAIN_LOCKED.action);
    fireEvent.click(actions[0]!);
    expect(requestUpsell).toHaveBeenCalledWith(PROMPT);
  });

  it('reads the chain once when the host builds planLock anew on every render', async () => {
    const port = lockedPort();
    const requestUpsell = vi.fn();
    const api = fakeApi();
    // Each call builds the options, planLock included, anew, as an inline host does.
    const view = () => (
      <MemoryRouter>
        <RbacProvider permissions={['team:manage']}>
          <TeamScreen
            api={api}
            labels={LABELS}
            systemRoles={['CONSERVATOR', 'CLERK']}
            ownerRoles={DEMO_CATALOG.governance.ownerRoles}
            managePermission="team:manage"
            defaultInviteRole="CLERK"
            copy={COPY}
            storeChain={{ ...options(port), planLock: { promptOf: (e) => (e instanceof PlanRefusal ? PROMPT : null), requestUpsell } }}
          />
        </RbacProvider>
      </MemoryRouter>
    );
    const { rerender } = render(view());
    await screen.findByTestId('store-chain-locked');
    for (let i = 0; i < 3; i += 1) rerender(view());
    await screen.findByTestId('store-chain-locked');
    expect(port.load).toHaveBeenCalledTimes(1);
  });

  it("keeps a refusal that is not the plan's as a failed read with a retry", async () => {
    const port = fakePort();
    port.load.mockRejectedValueOnce(new Error('down'));
    const requestUpsell = vi.fn();
    mountLockedTeam(lockedOptions(port, requestUpsell));
    expect(await screen.findByTestId('store-chain-failed')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('store-chain-locked')).toBeNull());
    expect(requestUpsell).not.toHaveBeenCalled();
  });
});

/** The same two screens, reached through the host's config. */
describe("a host's storeChain", () => {
  function surface() {
    const answers: Record<string, unknown> = {
      '/x/permissions': { data: { permissions: ['team:manage', 'roles:manage'] } },
      '/x/team/context': {
        data: { customRolesByMember: [], assignableRoles: [], pendingInvites: [], invitesEnabled: true },
      },
    };
    return createWebRbac({
      apiBase: '/x',
      tenantSlug: 'savassi',
      catalog: DEMO_CATALOG,
      copy: COPY,
      formatters: { date: String, dateTime: String },
      transport: {
        get: async (path: string) => answers[path] ?? { data: [], pagination: { ...PAGINATION, total: 0 } },
      } as unknown as RbacTransport,
      defaultInviteRole: null,
      storeChain: options(fakePort()),
    });
  }

  it.each([
    { screenName: 'TeamScreen', shows: 'store-chain-accesses' },
    { screenName: 'RolesScreen', shows: 'network-roles-stores' },
  ] as const)('reaches $screenName', async ({ screenName, shows }) => {
    const Screen = surface()[screenName];
    render(
      <MemoryRouter>
        <Screen />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId(shows)).toBeTruthy();
  });
});
