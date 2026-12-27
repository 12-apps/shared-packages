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
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { DEMO_CATALOG } from '../../__tests__/demo-catalog';

import { createWebRbac } from '../create-web-rbac';
import { PT_BR_RBAC_WEB_COPY } from '../pt-BR';
import type { NetworkErrorReporter } from '../network-team/types';
import { RbacHttpError, type RbacTransport } from '../transport';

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
