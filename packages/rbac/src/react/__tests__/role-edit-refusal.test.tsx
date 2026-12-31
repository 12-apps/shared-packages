// @vitest-environment jsdom
/**
 * What the role dialog does with the answer to a save (FUT-2434): a refusal is
 * said IN it, a success closes it, and a late one never acts on another member's.
 *
 * The refusal used to go to the page banner, behind the modal: the dialog stayed
 * open on what was ticked with no word at all. Driven through the whole screen,
 * because the fault was one prop the screen did not pass, which no test of the
 * dialog on its own could see.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { labelsOf } from '../../core/compose';
import { DEMO_CATALOG } from '../../__tests__/demo-catalog';

import type { RbacApiClient } from '../api';
import { RbacProvider } from '../context';
import { createRbacLabels } from '../labels';
import { PT_BR_RBAC_WEB_COPY } from '../pt-BR';
import { TeamScreen } from '../team-screen';
import type { RefusalAction } from '../team-screen-parts';
import type { RbacResult } from '../transport';

const copy = PT_BR_RBAC_WEB_COPY;
const MANAGE = 'team:manage';
const FULL_BODY = { error: 'Sem vagas.', code: 'quota_exceeded', requiredPlan: 'max' };
const FULL: RbacResult<never> = { ok: false, error: 'Sem vagas.', status: 402, body: FULL_BODY };
const FORBIDDEN: RbacResult<never> = {
  ok: false,
  error: 'Sem permissão.',
  status: 403,
  body: { error: 'Sem permissão.' },
};

const GRANTED: RbacResult<unknown> = { ok: true, data: { status: 'granted' } };

const wayOut: RefusalAction = (refusal) =>
  refusal.status === 402 ? <button data-testid="upgrade">Ver planos</button> : null;

function member(userId: string, name: string) {
  return {
    userId,
    role: 'CLERK',
    email: `${userId}@example.com`,
    name,
    image: null,
    active: true,
    status: 'ENABLED',
  };
}

function apiAnswering(grant: () => Promise<RbacResult<unknown>>): RbacApiClient {
  return {
    listTeam: vi.fn(async () => ({
      data: [member('u-ana', 'Ana'), member('u-bia', 'Bia')],
      pagination: { total: 2, page: 1, pageSize: 20, pageCount: 1, hasNextPage: false },
    })),
    teamContext: vi.fn(async () => ({
      customRolesByMember: [],
      assignableRoles: ['HEAD_LIBRARIAN', 'CLERK'],
      pendingInvites: [],
      invitesEnabled: true,
    })),
    grantMemberRole: vi.fn(grant),
    revokeMemberRole: vi.fn(async () => FORBIDDEN),
    setMemberActive: vi.fn(async () => FORBIDDEN),
  } as unknown as RbacApiClient;
}

function mountScreen(api: RbacApiClient, refusalAction: RefusalAction = wayOut): void {
  render(
    <MemoryRouter>
      <RbacProvider permissions={new Set([MANAGE])}>
        <TeamScreen
          api={api}
          labels={createRbacLabels(labelsOf(DEMO_CATALOG))}
          copy={copy}
          systemRoles={['HEAD_LIBRARIAN', 'CLERK']}
          ownerRoles={['DIRECTOR']}
          managePermission={MANAGE}
          refusalAction={refusalAction}
        />
      </RbacProvider>
    </MemoryRouter>,
  );
}

async function openEditor(userId = 'u-ana'): Promise<void> {
  fireEvent.click(await screen.findByTestId(`team-actions-${userId}`));
  fireEvent.click(await screen.findByTestId('team-action-edit-roles'));
  await screen.findByTestId('role-edit-dialog');
}

/** Tick the second role on top of the one held, and save. */
function tickAndSave(): void {
  fireEvent.click(screen.getByTestId('role-opt-HEAD_LIBRARIAN'));
  fireEvent.click(screen.getByTestId('role-edit-save'));
}

function checkbox(role: string): HTMLInputElement {
  const option = screen.getByTestId(`role-opt-${role}`);
  const input = option.matches('input') ? option : option.querySelector('input');
  return input as HTMLInputElement;
}

function isTicked(role: string): boolean {
  return checkbox(role).checked;
}

function shown(testId: string): boolean {
  return screen.queryAllByTestId(testId).length > 0;
}

/**
 * Do what closes the role dialog, then run its exit on a fake clock and read
 * it gone. MUI unmounts the dialog only when its exit transition's timer
 * fires: on a loaded runner that timer, and the render after it, outran the
 * 1 s `waitFor` (FUT-8444). Whatever answers in between (a held save, the
 * list re-read) is a promise, so it settles inside `act` with no timer at all.
 */
async function closesTheDialog(close: () => void): Promise<void> {
  vi.useFakeTimers();
  try {
    await act(async () => {
      close();
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
  } finally {
    vi.useRealTimers();
  }
  expect(shown('role-edit-dialog')).toBe(false);
}

/** A grant whose answer the test gives when it chooses to. */
function heldGrant(): {
  grant: () => Promise<RbacResult<unknown>>;
  answer: (value?: RbacResult<unknown>) => void;
} {
  const waiting: Array<(value: RbacResult<unknown>) => void> = [];
  return {
    grant: () => new Promise((resolve) => waiting.push(resolve)),
    answer: (value = FULL) => waiting.shift()?.(value),
  };
}

describe('a refused role save', () => {
  it("says the 402 in the dialog, with the host's way out and the ticks kept", async () => {
    const action = vi.fn(wayOut);
    mountScreen(
      apiAnswering(async () => FULL),
      action,
    );
    await openEditor();
    tickAndSave();

    const alert = await screen.findByTestId('role-edit-error');
    expect(screen.getByTestId('role-edit-dialog').contains(alert)).toBe(true);
    expect(alert.textContent).toContain(copy.teamScreen.errorTitle);
    expect(alert.textContent).toContain('Sem vagas.');
    expect(alert.contains(screen.getByTestId('upgrade'))).toBe(true);
    expect(action).toHaveBeenLastCalledWith({ error: 'Sem vagas.', status: 402, body: FULL_BODY });
    expect(isTicked('HEAD_LIBRARIAN')).toBe(true);
    expect(isTicked('CLERK')).toBe(true);
    expect(shown('team-error')).toBe(false);
  });

  it('says a 403 there too, with no way out', async () => {
    mountScreen(apiAnswering(async () => FORBIDDEN));
    await openEditor();
    tickAndSave();

    const alert = await screen.findByTestId('role-edit-error');
    expect(alert.textContent).toContain('Sem permissão.');
    expect(shown('upgrade')).toBe(false);
    expect(shown('team-error')).toBe(false);
  });

  it('says a refused revoke there too', async () => {
    mountScreen(apiAnswering(async () => ({ ok: true, data: null })));
    await openEditor();
    fireEvent.click(screen.getByTestId('role-opt-CLERK'));
    tickAndSave();

    expect((await screen.findByTestId('role-edit-error')).textContent).toContain('Sem permissão.');
    expect(shown('team-error')).toBe(false);
  });

  it('is cleared by closing and reopening', async () => {
    mountScreen(apiAnswering(async () => FULL));
    await openEditor();
    tickAndSave();
    await screen.findByTestId('role-edit-error');
    await closesTheDialog(() => fireEvent.click(screen.getByText(copy.teamRoleDialog.cancelAction)));

    await openEditor('u-bia');
    expect(shown('role-edit-error')).toBe(false);
  });

  it('is cleared while the next save is out, and a second identical one scrolls again', async () => {
    // jsdom does no layout and has no scrollIntoView; record who asked for it.
    const scrolled: Element[] = [];
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      value(this: Element) {
        scrolled.push(this);
      },
    });
    onTestFinished(() => {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    });
    const held = heldGrant();
    mountScreen(apiAnswering(held.grant));
    await openEditor();
    tickAndSave();
    held.answer();
    await screen.findByTestId('role-edit-error');
    // The scroll runs in an effect, which can land just after the alert does.
    await waitFor(() => expect(scrolled).toHaveLength(1));

    fireEvent.click(screen.getByTestId('role-edit-save'));
    await waitFor(() => expect(shown('role-edit-error')).toBe(false));
    held.answer();
    const again = await screen.findByTestId('role-edit-error');
    await waitFor(() => expect(scrolled).toHaveLength(2));
    expect(scrolled[1]?.contains(again)).toBe(true);
  });

  it('goes to the banner, not to another member, when its dialog was closed first', async () => {
    const held = heldGrant();
    mountScreen(apiAnswering(held.grant));
    await openEditor();
    tickAndSave();
    await closesTheDialog(() => fireEvent.keyDown(screen.getByTestId('role-edit-dialog'), { key: 'Escape' }));
    await openEditor('u-bia');
    held.answer();

    expect((await screen.findByTestId('team-error')).textContent).toContain('Sem vagas.');
    expect(shown('role-edit-error')).toBe(false);
    expect(shown('role-edit-dialog')).toBe(true);
  });

  it('goes to the banner when the same member was opened again meanwhile', async () => {
    const { answer } = await saveThenClose();
    await openEditor('u-ana');
    answer();

    expect((await screen.findByTestId('team-error')).textContent).toContain('Sem vagas.');
    expect(shown('role-edit-error')).toBe(false);
    expect(shown('role-edit-dialog')).toBe(true);
  });
});

/** Save Ana's roles and close the dialog with the answer still out. */
async function saveThenClose() {
  const held = heldGrant();
  const api = apiAnswering(held.grant);
  mountScreen(api);
  await openEditor('u-ana');
  tickAndSave();
  await closeDialog();
  return { answer: held.answer, listReads: readsOf(api), grant: api.grantMemberRole };
}

async function closeDialog(): Promise<void> {
  await closesTheDialog(() => fireEvent.keyDown(screen.getByTestId('role-edit-dialog'), { key: 'Escape' }));
}

/** How many times the list was read since this was called. */
function readsOf(api: RbacApiClient): () => number {
  const list = vi.mocked(api.listTeam);
  const before = list.mock.calls.length;
  return () => list.mock.calls.length - before;
}

function isDisabled(role: string): boolean {
  return checkbox(role).disabled;
}

describe('a role save that goes through', () => {
  it('closes the dialog and reads the list again', async () => {
    const api = apiAnswering(async () => GRANTED);
    mountScreen(api);
    await openEditor();
    const listReads = readsOf(api);

    await closesTheDialog(tickAndSave);
    await waitFor(() => expect(listReads()).toBe(1));
  });

  it('reads the list again when its dialog was closed first', async () => {
    const { answer, listReads } = await saveThenClose();
    expect(listReads()).toBe(0);
    answer(GRANTED);

    await waitFor(() => expect(listReads()).toBe(1));
    expect(shown('role-edit-dialog')).toBe(false);
  });

  it('closes the dialog opened again for the same member, whose ticks are now old', async () => {
    const { answer, listReads } = await saveThenClose();
    await openEditor('u-ana');
    expect(isTicked('HEAD_LIBRARIAN')).toBe(false);

    await closesTheDialog(() => answer(GRANTED));
    await waitFor(() => expect(listReads()).toBe(1));
  });

  it("holds another member's dialog still until it lands, then leaves it open", async () => {
    const { answer, listReads, grant } = await saveThenClose();
    await openEditor('u-bia');
    // One save at a time: hers waits, on her own roles, and can still be closed.
    expect(isTicked('CLERK')).toBe(true);
    expect(isDisabled('HEAD_LIBRARIAN')).toBe(true);
    expect(screen.getByTestId('role-edit-save').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByTestId('role-edit-save'));
    expect(grant).toHaveBeenCalledTimes(1);
    answer(GRANTED);

    await waitFor(() => expect(listReads()).toBe(1));
    await waitFor(() => expect(isDisabled('HEAD_LIBRARIAN')).toBe(false));
    expect(screen.getByTestId('role-edit-dialog').textContent).toContain('Bia');
    expect(isTicked('CLERK')).toBe(true);
    fireEvent.click(screen.getByTestId('role-opt-HEAD_LIBRARIAN'));
    expect(isTicked('HEAD_LIBRARIAN')).toBe(true);
    expect(screen.getByTestId('role-edit-save').getAttribute('aria-disabled')).not.toBe('true');
  });
});

describe('the other row actions', () => {
  it('still say a refusal in the page banner', async () => {
    mountScreen(apiAnswering(async () => FULL));
    fireEvent.click(await screen.findByTestId('team-actions-u-ana'));
    fireEvent.click(await screen.findByText(copy.teamRowMenu.deactivate));

    expect((await screen.findByTestId('team-error')).textContent).toContain('Sem permissão.');
  });
});
