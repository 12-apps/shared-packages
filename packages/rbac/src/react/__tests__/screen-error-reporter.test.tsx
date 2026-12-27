// @vitest-environment jsdom
/**
 * The store screens hand an unexpected failed read to the host's reporter
 * (ADR 0440, FUT-9248): the permissions read, the team read and the roles
 * read each say their sentence AND reach `onError`. A reporter that throws
 * never takes the sentence away.
 */
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { DEMO_CATALOG } from '../../__tests__/demo-catalog';

import { createWebRbac } from '../create-web-rbac';
import { PT_BR_RBAC_WEB_COPY } from '../pt-BR';
import type { NetworkErrorReporter } from '../network-team/types';
import type { RbacTransport } from '../transport';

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
