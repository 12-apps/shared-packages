// @vitest-environment jsdom
/**
 * The store screens hand an unexpected failed read to the host's reporter
 * (ADR 0440, FUT-9248): the permissions read, the team read and the roles
 * read each say their sentence AND reach `onError`. A reporter that throws
 * never takes the sentence away. The member read reports too, except for its
 * 404, which is the not-found answer and no failure (FUT-9297).
 *
 * Each failure state says its sentence once, never the transport's raw text,
 * and offers "Tentar de novo" (FUT-9297).
 */
import { StrictMode } from 'react';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { DEMO_CATALOG } from '../../__tests__/demo-catalog';

import type { RbacApiClient } from '../api';
import { createWebRbac } from '../create-web-rbac';
import { createRbacLabels } from '../labels';
import { MemberScreen } from '../member-screen';
import { PT_BR_RBAC_WEB_COPY } from '../pt-BR';
import type { NetworkErrorReporter } from '../network-team/types';
import { RbacHttpError, type RbacTransport } from '../transport';
import { useRolesData } from '../use-roles-data';
import { useTeamData } from '../use-team-data';

const copy = PT_BR_RBAC_WEB_COPY;
const roster = { data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } };
const context = {
  data: { customRolesByMember: [], assignableRoles: [], pendingInvites: [], invitesEnabled: true },
};

/** A surface whose reads answer from `answer`; a path it throws for is a failed read. */
function surfaceWith(answer: (path: string) => unknown, onError: NetworkErrorReporter) {
  return createWebRbac({
    apiBase: '/x',
    tenantSlug: 'x',
    catalog: DEMO_CATALOG,
    copy,
    formatters: { date: String, dateTime: String },
    transport: {
      get: async (path: string) => answer(path),
    } as unknown as RbacTransport,
    defaultInviteRole: null,
    onError,
  });
}

const granted = (permissions: string[]) => ({ data: { permissions } });

describe('a failed read reaches the host’s reporter', () => {
  it('the permissions read', async () => {
    const failure = new TypeError('transport bug');
    const onError = vi.fn<NetworkErrorReporter>();
    const surface = surfaceWith(() => {
      throw failure;
    }, onError);
    render(
      <MemoryRouter>
        <surface.TeamScreen />
      </MemoryRouter>,
    );
    expect(await screen.findByText(copy.permissionsLoadFailed)).toBeTruthy();
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure, 'permissions-load');
  });

  it('the permissions read once under StrictMode: a cancelled effect does not report (FUT-9325)', async () => {
    const failure = new TypeError('transport bug');
    const onError = vi.fn<NetworkErrorReporter>();
    const surface = surfaceWith(() => Promise.reject(failure), onError);
    render(
      <StrictMode>
        <MemoryRouter>
          <surface.TeamScreen />
        </MemoryRouter>
      </StrictMode>,
    );
    expect(await screen.findByText(copy.permissionsLoadFailed)).toBeTruthy();
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure, 'permissions-load');
  });

  it('the team read', async () => {
    const failure = new Error('500');
    const onError = vi.fn<NetworkErrorReporter>();
    const surface = surfaceWith((path) => {
      if (path === '/x/permissions') return granted(['team:manage']);
      if (path === '/x/team/context') return context;
      throw failure;
    }, onError);
    render(
      <MemoryRouter>
        <surface.TeamScreen />
      </MemoryRouter>,
    );
    expect((await screen.findAllByText(copy.teamScreen.loadFailed)).length).toBeGreaterThan(0);
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure, 'team-load');
  });

  it('the roles read', async () => {
    const failure = new Error('500');
    const onError = vi.fn<NetworkErrorReporter>();
    const surface = surfaceWith((path) => {
      if (path === '/x/permissions') return granted(['roles:manage']);
      throw failure;
    }, onError);
    render(
      <MemoryRouter>
        <surface.RolesScreen />
      </MemoryRouter>,
    );
    expect((await screen.findAllByText(copy.rolesList.loadFailed)).length).toBeGreaterThan(0);
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure, 'roles-load');
  });

  it('keeps the sentence when the reporter itself throws, and reports nothing on a read that answers', async () => {
    const onError = vi.fn<NetworkErrorReporter>(() => {
      throw new Error('reporter bug');
    });
    const failing = surfaceWith((path) => {
      if (path === '/x/permissions') return granted(['team:manage']);
      if (path === '/x/team/context') return context;
      throw new Error('500');
    }, onError);
    const { unmount } = render(
      <MemoryRouter>
        <failing.TeamScreen />
      </MemoryRouter>,
    );
    expect((await screen.findAllByText(copy.teamScreen.loadFailed)).length).toBeGreaterThan(0);
    unmount();

    const quiet = vi.fn<NetworkErrorReporter>();
    const answering = surfaceWith((path) => {
      if (path === '/x/permissions') return granted(['team:manage']);
      if (path === '/x/team/context') return context;
      return roster;
    }, quiet);
    render(
      <MemoryRouter>
        <answering.TeamScreen />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.queryByText(copy.loading)).toBeNull();
      expect(screen.queryByText(copy.teamScreen.loadFailed)).toBeNull();
    });
    expect(quiet).not.toHaveBeenCalled();
  });
});

/** The member screen at `/u1`, its route param read the way the host routes it. */
function renderMember(surface: ReturnType<typeof surfaceWith>) {
  return render(
    <MemoryRouter initialEntries={['/u1']}>
      <Routes>
        <Route path=":userId" element={<surface.MemberScreen />} />
      </Routes>
    </MemoryRouter>,
  );
}

/** A surface granted the roster whose member read throws `failure`. */
function memberFailing(failure: Error, onError: NetworkErrorReporter) {
  return surfaceWith((path) => {
    if (path === '/x/permissions') return granted(['team:manage']);
    if (path === '/x/team/u1') throw failure;
    throw new Error(`unexpected read ${path}`);
  }, onError);
}

describe('the member read', () => {
  it('reports a failed read once, as member-load', async () => {
    const failure = new RbacHttpError(500, '/x/team/u1');
    const onError = vi.fn<NetworkErrorReporter>();
    renderMember(memberFailing(failure, onError));
    expect(await screen.findByText(copy.memberProfile.loadFailed)).toBeTruthy();
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure, 'member-load');
  });

  it('reports nothing for a 404, which is the not-found answer', async () => {
    const onError = vi.fn<NetworkErrorReporter>();
    renderMember(memberFailing(new RbacHttpError(404, '/x/team/u1'), onError));
    expect(await screen.findByText(copy.memberProfile.notFoundTitle)).toBeTruthy();
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('a failure state says its sentence once', () => {
  const retry = 'Tentar de novo';

  it('the team screen', async () => {
    const surface = surfaceWith((path) => {
      if (path === '/x/permissions') return granted(['team:manage']);
      if (path === '/x/team/context') return context;
      throw new Error('500');
    }, vi.fn<NetworkErrorReporter>());
    render(
      <MemoryRouter>
        <surface.TeamScreen />
      </MemoryRouter>,
    );
    expect(await screen.findAllByText(copy.teamScreen.loadFailed)).toHaveLength(1);
    expect(screen.getByRole('button', { name: retry })).toBeTruthy();
  });

  it('the roles screen', async () => {
    const surface = surfaceWith((path) => {
      if (path === '/x/permissions') return granted(['roles:manage']);
      throw new Error('500');
    }, vi.fn<NetworkErrorReporter>());
    render(
      <MemoryRouter>
        <surface.RolesScreen />
      </MemoryRouter>,
    );
    expect(await screen.findAllByText(copy.rolesList.loadFailed)).toHaveLength(1);
    expect(screen.getByRole('button', { name: retry })).toBeTruthy();
  });

  it('the member screen, without the transport’s raw text', async () => {
    renderMember(memberFailing(new RbacHttpError(500, '/x/team/u1'), vi.fn<NetworkErrorReporter>()));
    expect(await screen.findAllByText(copy.memberProfile.loadFailed)).toHaveLength(1);
    expect(screen.getByRole('button', { name: retry })).toBeTruthy();
    expect(document.body.textContent).not.toContain('HTTP 500');
  });
});

/** A read the test settles by hand, after the screen has moved on. */
function deferred<T>() {
  const handle: { promise: Promise<T>; reject: (cause: unknown) => void } = {
    promise: Promise.resolve() as Promise<T>,
    reject: () => undefined,
  };
  handle.promise = new Promise<T>((_, fail) => {
    handle.reject = fail;
  });
  return handle;
}

/**
 * A client whose reads come from `reads`, one pending read per call; any other
 * call is a test bug.
 */
function clientWith(reads: Partial<Record<'listTeam' | 'listRoles' | 'getMember', () => Promise<never>>>) {
  return new Proxy({} as RbacApiClient, {
    get: (_, name) => {
      if (name === 'teamContext') return async () => context.data;
      const stub = reads[name as keyof typeof reads];
      if (stub) return stub;
      throw new Error(`unexpected call ${String(name)}`);
    },
  });
}

describe('a read the screen moved past reports nothing (FUT-9297)', () => {
  it('team: a read whose search changed before it rejected', async () => {
    const first = deferred<never>();
    const second = deferred<never>();
    const queue = [first, second];
    const api = clientWith({ listTeam: () => queue.shift()!.promise });
    const onError = vi.fn<NetworkErrorReporter>();
    const { rerender } = renderHook(({ search }) => useTeamData(api, search, 'failed', onError), {
      initialProps: { search: 'page=1' },
    });
    rerender({ search: 'page=2' });
    first.reject(new Error('stale'));
    await act(async () => {});
    expect(onError).not.toHaveBeenCalled();
  });

  it('roles: a read whose search changed before it rejected', async () => {
    const first = deferred<never>();
    const second = deferred<never>();
    const queue = [first, second];
    const api = clientWith({ listRoles: () => queue.shift()!.promise });
    const onError = vi.fn<NetworkErrorReporter>();
    const seeds = new Map();
    const { rerender } = renderHook(
      ({ search }) => useRolesData(api, search, seeds, 'failed', true, onError),
      { initialProps: { search: 'page=1' } },
    );
    rerender({ search: 'page=2' });
    first.reject(new Error('stale'));
    await act(async () => {});
    expect(onError).not.toHaveBeenCalled();
  });

  it('team: a read still pending when the screen unmounts', async () => {
    const pending = deferred<never>();
    const api = clientWith({ listTeam: () => pending.promise });
    const onError = vi.fn<NetworkErrorReporter>();
    const { unmount } = renderHook(() => useTeamData(api, 'page=1', 'failed', onError));
    unmount();
    pending.reject(new Error('late'));
    await act(async () => {});
    expect(onError).not.toHaveBeenCalled();
  });

  it('roles: a read still pending when the screen unmounts', async () => {
    const pending = deferred<never>();
    const api = clientWith({ listRoles: () => pending.promise });
    const onError = vi.fn<NetworkErrorReporter>();
    const seeds = new Map();
    const { unmount } = renderHook(() => useRolesData(api, 'page=1', seeds, 'failed', true, onError));
    unmount();
    pending.reject(new Error('late'));
    await act(async () => {});
    expect(onError).not.toHaveBeenCalled();
  });

  it('member: a read still pending when the screen unmounts', async () => {
    const read = deferred<never>();
    const api = clientWith({ getMember: () => read.promise });
    const onError = vi.fn<NetworkErrorReporter>();
    const { unmount } = render(
      <MemoryRouter>
        <MemberScreen
          api={api}
          labels={createRbacLabels()}
          copy={copy}
          formatters={{ date: String, dateTime: String }}
          userId="u1"
          onError={onError}
        />
      </MemoryRouter>,
    );
    unmount();
    read.reject(new RbacHttpError(500, '/x/team/u1'));
    await act(async () => {});
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('a failed read reaches the newest reporter only (FUT-9297)', () => {
  it('team: under StrictMode the remounted read still reports', async () => {
    const pending = deferred<never>();
    const api = clientWith({ listTeam: () => pending.promise });
    const onError = vi.fn<NetworkErrorReporter>();
    renderHook(() => useTeamData(api, 'page=1', 'failed', onError), { wrapper: StrictMode });
    const failure = new Error('500');
    pending.reject(failure);
    await act(async () => {});
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure, 'team-load');
  });

  it('team', async () => {
    const read = deferred<never>();
    const api = clientWith({ listTeam: () => read.promise });
    const old = vi.fn<NetworkErrorReporter>();
    const newest = vi.fn<NetworkErrorReporter>();
    const { rerender } = renderHook(({ onError }) => useTeamData(api, 'page=1', 'failed', onError), {
      initialProps: { onError: old },
    });
    rerender({ onError: newest });
    const failure = new Error('500');
    read.reject(failure);
    await act(async () => {});
    expect(newest).toHaveBeenCalledExactlyOnceWith(failure, 'team-load');
    expect(old).not.toHaveBeenCalled();
  });

  it('roles', async () => {
    const read = deferred<never>();
    const api = clientWith({ listRoles: () => read.promise });
    const old = vi.fn<NetworkErrorReporter>();
    const newest = vi.fn<NetworkErrorReporter>();
    const seeds = new Map();
    const { rerender } = renderHook(
      ({ onError }) => useRolesData(api, 'page=1', seeds, 'failed', true, onError),
      { initialProps: { onError: old } },
    );
    rerender({ onError: newest });
    const failure = new Error('500');
    read.reject(failure);
    await act(async () => {});
    expect(newest).toHaveBeenCalledExactlyOnceWith(failure, 'roles-load');
    expect(old).not.toHaveBeenCalled();
  });

  it('member', async () => {
    const read = deferred<never>();
    const api = clientWith({ getMember: () => read.promise });
    const old = vi.fn<NetworkErrorReporter>();
    const newest = vi.fn<NetworkErrorReporter>();
    const view = (onError: NetworkErrorReporter) => (
      <MemoryRouter>
        <MemberScreen
          api={api}
          labels={createRbacLabels()}
          copy={copy}
          formatters={{ date: String, dateTime: String }}
          userId="u1"
          onError={onError}
        />
      </MemoryRouter>
    );
    const { rerender } = render(view(old));
    rerender(view(newest));
    const failure = new RbacHttpError(500, '/x/team/u1');
    read.reject(failure);
    await act(async () => {});
    expect(newest).toHaveBeenCalledExactlyOnceWith(failure, 'member-load');
    expect(old).not.toHaveBeenCalled();
  });
});
