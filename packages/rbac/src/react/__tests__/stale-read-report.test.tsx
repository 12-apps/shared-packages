// @vitest-environment jsdom
/**
 * A read the screen moved past is no failure (FUT-9248): when the team or
 * roles read the screen superseded fails late, the screen keeps the newer
 * answer, says no sentence and reports nothing to the host. A host that
 * passes a new reporter on every render (an inline arrow) gets one read, not
 * a read per render.
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { RbacApiClient } from '../api';
import type { NetworkErrorReporter } from '../network-team/types';
import { useRolesData } from '../use-roles-data';
import { useTeamData } from '../use-team-data';

const empty = { data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } };
const context = { customRolesByMember: [], assignableRoles: [], pendingInvites: [], invitesEnabled: true };

/** The first read waits for `failFirst`; every later one answers at once. */
function lateFailure() {
  const rejects: Array<(error: Error) => void> = [];
  const first = new Promise<never>((_resolve, reject) => {
    rejects.push(reject);
  });
  let calls = 0;
  const next = () => (calls++ === 0 ? first : Promise.resolve(empty));
  return { next, failFirst: (error: Error) => rejects.forEach((reject) => reject(error)) };
}

describe('FUT-9248 a superseded read that fails late', () => {
  it('the team read: no sentence, no report', async () => {
    const late = lateFailure();
    const api = {
      listTeam: vi.fn(() => late.next()),
      teamContext: vi.fn(() => Promise.resolve(context)),
    } as unknown as RbacApiClient;
    const onError = vi.fn<NetworkErrorReporter>();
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
    const onError = vi.fn<NetworkErrorReporter>();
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

/** Lets every answered read land and any read it set off start. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

describe('FUT-9248 an inline reporter', () => {
  it('the team screen reads once, and a later failure reaches the newest reporter', async () => {
    const listTeam = vi.fn(() => Promise.resolve(empty));
    const api = {
      listTeam,
      teamContext: vi.fn(() => Promise.resolve(context)),
    } as unknown as RbacApiClient;
    const seen: string[] = [];
    const { result, rerender } = renderHook(({ tag }) =>
      useTeamData(api, 'page=1', 'falhou', (_error, where) => {
        seen.push(`${tag}:${where}`);
      }),
      { initialProps: { tag: 'a' } },
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    await settle();
    expect(listTeam).toHaveBeenCalledTimes(1);
    rerender({ tag: 'b' });
    listTeam.mockImplementationOnce(() => Promise.reject(new Error('500')));
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.error).toBe('falhou'));
    expect(seen).toEqual(['b:team-load']);
  });

  it('the roles screen reads once, and a later failure reaches the newest reporter', async () => {
    const listRoles = vi.fn(() => Promise.resolve(empty));
    const api = { listRoles } as unknown as RbacApiClient;
    const seeds = new Map();
    const seen: string[] = [];
    const { result, rerender } = renderHook(({ tag }) =>
      useRolesData(api, 'page=1', seeds, 'falhou', true, (_error, where) => {
        seen.push(`${tag}:${where}`);
      }),
      { initialProps: { tag: 'a' } },
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    await settle();
    expect(listRoles).toHaveBeenCalledTimes(1);
    rerender({ tag: 'b' });
    listRoles.mockImplementationOnce(() => Promise.reject(new Error('500')));
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.error).toBe('falhou'));
    expect(seen).toEqual(['b:roles-load']);
  });
});
