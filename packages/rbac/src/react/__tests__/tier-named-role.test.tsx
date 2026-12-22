// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type { RbacApiClient } from '../api';
import { RbacProvider } from '../context';
import { createRbacLabels } from '../labels';
import { MemberScreen } from '../member-screen';
import { PT_BR_RBAC_WEB_COPY } from '../pt-BR';
import { teamColumns, teamExportColumns, type TeamRow } from '../team-grid-config';
import { TeamScreen } from '../team-screen';
import { composeTeamRows } from '../use-team-data';

/**
 * A tenant's own role named like the member's tier, on every surface that lists
 * a member's roles. `HELPER` is the tier, read as "Ajudante"; the tenant's role
 * reads by its own name, as the role dialog and the filter write it.
 */

const COPY = PT_BR_RBAC_WEB_COPY;
const LABELS = createRbacLabels({ roles: { HELPER: 'Ajudante', CLERK: 'Atendente' } });
const PAGINATION = { page: 1, pageSize: 20, total: 1, totalPages: 1 };
const MEMBER = {
  userId: 'ana',
  role: 'HELPER',
  email: 'ana@example.com',
  name: 'Ana Souza',
  image: null,
  active: true,
  status: 'ENABLED' as const,
};

/** `own` is what the server states about the tenant's own roles; null states nothing. */
function contextOf(extras: string[], own: string[] | null = ['HELPER', 'Outra']) {
  return {
    customRolesByMember: [{ userId: 'ana', roles: extras }],
    assignableRoles: ['CLERK', 'HELPER', 'Outra'],
    ...(own ? { customRoleNames: own } : {}),
    pendingInvites: [],
    invitesEnabled: true,
  };
}

function apiOf(extras: string[], stated?: string[], role = MEMBER.role) {
  const ok = async () => ({ ok: true as const, data: { status: 'ok' } });
  return {
    listTeam: vi.fn(async () => ({
      data: [{ ...MEMBER, role, ...(stated ? { roles: stated } : {}) }],
      pagination: PAGINATION,
    })),
    teamContext: vi.fn(async () => contextOf(extras)),
    getMember: vi.fn(async () => ({
      ...MEMBER,
      role,
      customRoles: extras,
      memberSince: '2026-01-01T00:00:00.000Z',
      lastLoginAt: null,
    })),
    grantMemberRole: vi.fn(ok),
    revokeMemberRole: vi.fn(ok),
  };
}

function mountTeam(api: ReturnType<typeof apiOf>): void {
  render(
    <MemoryRouter>
      <RbacProvider permissions={['team:manage']}>
        <TeamScreen
          api={api as unknown as RbacApiClient}
          labels={LABELS}
          systemRoles={['CLERK']}
          ownerRoles={['DIRECTOR']}
          managePermission="team:manage"
          copy={COPY}
        />
      </RbacProvider>
    </MemoryRouter>,
  );
}

function rowOf(extras: string[], stated?: string[]): TeamRow {
  const members = [{ ...MEMBER, ...(stated ? { roles: stated } : {}) }];
  const [row] = composeTeamRows(members, contextOf(extras), new URLSearchParams());
  if (!row) throw new Error('no row composed');
  return row;
}

async function openEditor(api: ReturnType<typeof apiOf>): Promise<HTMLElement> {
  mountTeam(api);
  fireEvent.click(await screen.findByTestId('team-actions-ana'));
  fireEvent.click(await screen.findByText(COPY.teamRowMenu.editRoles));
  return screen.findByTestId('role-edit-dialog');
}

const boxOf = (name: string): HTMLInputElement => {
  const node = screen.getByTestId(`role-opt-${name}`);
  return node instanceof HTMLInputElement
    ? node
    : (within(node).getByRole('checkbox') as HTMLInputElement);
};

describe('the roster', () => {
  it('shows the tier and the role of the same name, each by its own word', async () => {
    mountTeam(apiOf(['HELPER', 'Outra']));
    await waitFor(() => {
      expect(screen.getByText('Ajudante')).toBeTruthy();
      expect(screen.getByText('HELPER')).toBeTruthy();
      expect(screen.getByText('Outra')).toBeTruthy();
    });
  });

  it('shows only the tier for a member who does not hold the role', async () => {
    mountTeam(apiOf([]));
    await waitFor(() => {
      expect(screen.getByText('Ajudante')).toBeTruthy();
      expect(screen.queryByText('HELPER')).toBeNull();
    });
  });

  it.each([
    ['derived from the context read', undefined],
    ['stated by the host', ['HELPER', 'Outra']],
  ])('lists both in the column text and the export, %s', (_case, stated) => {
    const row = rowOf(['HELPER', 'Outra'], stated);
    const column = teamColumns(LABELS, COPY.teamTable).find((c) => c.id === 'customRoles');
    const text = typeof column?.accessor === 'function' ? column.accessor(row) : null;
    expect(text).toBe('Ajudante, HELPER, Outra');

    const exported = teamExportColumns(LABELS, COPY.teamTable).find(
      (c) => c.header === COPY.teamTable.exportHeaders.customRoles,
    );
    expect(exported?.value(row)).toBe('HELPER, Outra');
  });
});

describe('the member profile', () => {
  it.each([
    ['HELPER', ['HELPER', 'CLERK'], ['Ajudante', 'HELPER', 'Atendente']],
    ['HELPER', [], ['Ajudante']],
    // A person with roles and no tier (a platform console): no empty chip.
    ['', ['CLERK'], ['Atendente']],
  ])('with the tier "%s", lists the roles %j beside it', async (tier, extras, shown) => {
    render(
      <MemoryRouter>
        <MemberScreen
          api={apiOf(extras, undefined, tier) as unknown as RbacApiClient}
          labels={LABELS}
          copy={COPY}
          formatters={{ date: (iso) => iso, dateTime: (iso) => iso }}
          userId="ana"
        />
      </MemoryRouter>,
    );
    const roles = await screen.findByTestId('member-roles');
    const chips = [...roles.querySelectorAll('.MuiChip-label')].map((chip) => chip.textContent);
    expect(chips).toEqual(shown);
    // The library's neutral ink: the accent one is under 4.5:1 on a dark card.
    expect(roles.querySelectorAll('.MuiChip-colorDefault')).toHaveLength(shown.length);
  });

  it('draws two roles that read the same, with no duplicate React key', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <MemoryRouter>
        <MemberScreen
          api={apiOf(['HELPER']) as unknown as RbacApiClient}
          labels={createRbacLabels()}
          copy={COPY}
          formatters={{ date: (iso) => iso, dateTime: (iso) => iso }}
          userId="ana"
        />
      </MemoryRouter>,
    );
    const roles = await screen.findByTestId('member-roles');
    expect(within(roles).getAllByText('HELPER')).toHaveLength(2);
    const duplicates = errors.mock.calls.filter((call) => String(call[0]).includes('same key'));
    errors.mockRestore();
    expect(duplicates).toEqual([]);
  });
});

/** An api whose context read states `own` about the tenant's roles. */
function apiStating(own: string[] | null, extras: string[]) {
  return {
    ...apiOf(extras),
    teamContext: vi.fn(async () => contextOf(extras, own)),
  };
}

describe('the role dialog', () => {
  it('opens with the role unticked for a member who has only the tier, and grants it', async () => {
    const api = apiOf([]);
    await openEditor(api);
    expect(boxOf('HELPER').checked).toBe(false);

    fireEvent.click(boxOf('HELPER'));
    fireEvent.click(screen.getByTestId('role-edit-save'));
    await waitFor(() => {
      expect(api.grantMemberRole.mock.calls).toEqual([['ana', 'HELPER']]);
      expect(api.revokeMemberRole).not.toHaveBeenCalled();
    });
  });

  it('still opens with the tier ticked when the tier is a role it offers', async () => {
    await openEditor(apiOf(['Outra'], undefined, 'CLERK'));
    expect([boxOf('CLERK').checked, boxOf('Outra').checked]).toEqual([true, true]);
    expect(boxOf('HELPER').checked).toBe(false);
  });

  it.each([
    ['the server does not say which roles are the tenant own', null, ['Outra']],
    ['the server does not say, and lists the name as held', null, ['HELPER']],
    ['the server says the name is not one of them', ['Outra'], ['Outra']],
  ])(
    'opens with the name of the tier ticked when %s, and revokes it',
    async (_case, own, extras) => {
      const api = apiStating(own, extras);
      await openEditor(api);
      expect(boxOf('HELPER').checked).toBe(true);
      if (!boxOf('Outra').checked) fireEvent.click(boxOf('Outra'));

      fireEvent.click(boxOf('HELPER'));
      fireEvent.click(screen.getByTestId('role-edit-save'));
      await waitFor(() => {
        expect(api.revokeMemberRole.mock.calls).toEqual([['ana', 'HELPER']]);
      });
    },
  );

  it('opens with the role ticked for a member who holds it, and revokes it', async () => {
    const api = apiOf(['HELPER', 'Outra']);
    await openEditor(api);
    expect(boxOf('HELPER').checked).toBe(true);

    fireEvent.click(boxOf('HELPER'));
    fireEvent.click(screen.getByTestId('role-edit-save'));
    await waitFor(() => {
      expect(api.revokeMemberRole.mock.calls).toEqual([['ana', 'HELPER']]);
      expect(api.grantMemberRole).not.toHaveBeenCalled();
    });
  });
});
