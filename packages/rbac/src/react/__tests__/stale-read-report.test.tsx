// @vitest-environment jsdom
/**
 * A read the screen moved past is no failure (FUT-9248): when the team or
 * roles read the screen superseded fails late, the screen keeps the newer
 * answer, says no sentence and reports nothing to the host.
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { RbacApiClient } from '../api';
import type { RbacErrorReporter } from '../network-team/report-error';
import { useRolesData } from '../use-roles-data';
import { useTeamData } from '../use-team-data';

const empty = { data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } };
const context = { customRolesByMember: [], assignableRoles: [], pendingInvites: [], invitesEnabled: true };

/** The first read waits for `failFirst`; every later one answers at once. */
function lateFailure() {
  let failFirst: (error: Error) => void = () => undefined;
  const first = new Promise<never>((_resolve, reject) => {
    failFirst = reject;
  });
  let calls = 0;
  const next = () => (calls++ === 0 ? first : Promise.resolve(empty));
  return { next, failFirst: (error: Error) => failFirst(error) };
}

describe('FUT-9248 a superseded read that fails late', () => {
  it('the team read: no sentence, no report', async () => {
    const late = lateFailure();
    const api = {
      listTeam: vi.fn(() => late.next()),
      teamContext: vi.fn(() => Promise.resolve(context)),
    } as unknown as RbacApiClient;
    const onError = vi.fn<RbacErrorReporter>();
    const { result, rerender } = renderHook(({ search }) => useTeamData(api, search, 'falhou', onError), {
      initialProps: { search: 'page=1' },
    });
    rerender({ search: 'page=2' });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      late.failFirst(new Error('late'));
      await Promise.resolve();
    });
    expect(result.current.error).toBeNull();
    expect(onError).not.toHaveBeenCalled();
  });

  it('the roles read: no sentence, no report', async () => {
    const late = lateFailure();
    const api = { listRoles: vi.fn(() => late.next()) } as unknown as RbacApiClient;
    const onError = vi.fn<RbacErrorReporter>();
    const seeds = new Map();
    const { result, rerender } = renderHook(
      ({ search }) => useRolesData(api, search, seeds, 'falhou', true, onError),
      { initialProps: { search: 'page=1' } },
    );
    rerender({ search: 'page=2' });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      late.failFirst(new Error('late'));
      await Promise.resolve();
    });
    expect(result.current.error).toBeNull();
    expect(onError).not.toHaveBeenCalled();
  });
});
