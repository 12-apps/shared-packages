import { act, configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { createElement, useEffect, useState, type ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Box } from '@12-apps/ui/layout/Box';

import { createMemoryNetworkTeamPort } from '../network-team/memory-port';
import { PT_BR_NETWORK_TEAM_COPY } from '../network-team/pt-BR';
import { NetworkTeamScreen } from '../network-team/screen';
import type { NetworkTeamWriteResult } from '../network-team/types';
import { PT_BR_RBAC_WEB_COPY } from '../pt-BR';
import { RefusalAlert } from '../refusal-alert';

import { device, mount, REFUSED } from './device-fixture.native';
import { networkTeamSeed } from './network-team-fixture';

/** The two dialogs that write, in a React Native app. The scrolling itself is the ui Box's own test. */

configure({ asyncUtilTimeout: 5_000 });

/** One entry each time a box asks to be shown: at its first drawing with a key, and at each new key. */
const { reveals } = vi.hoisted(() => ({ reveals: [] as unknown[] }));
vi.mock('@12-apps/ui/layout/Box', async (original) => {
  const real = await original<{ Box: typeof Box }>();
  return {
    ...real,
    Box: (props: ComponentProps<typeof Box>) => {
      const { revealKey } = props;
      useEffect(() => {
        if (revealKey !== undefined) reveals.push(revealKey);
      }, [revealKey]);
      return createElement(real.Box, props);
    },
  };
});
beforeEach(() => {
  reveals.length = 0;
});

const SELECT = {
  title: 'O que a pessoa vai fazer?',
  placeholder: 'Escolha os papéis',
  sameName: (name: string) => `${name} (seu)`,
};

async function openInvite(config: Parameters<typeof device>[0]) {
  const host = device(config);
  mount(<host.TeamScreen />);
  fireEvent.click(await screen.findByTestId('add-admin-button'));
  await screen.findByTestId('invite-dialog');
  return host;
}

function typeAddress(value: string): void {
  fireEvent.change(screen.getByLabelText(new RegExp(PT_BR_RBAC_WEB_COPY.teamScreen.inviteEmailLabel)), { target: { value } });
}
const send = (): void => {
  fireEvent.click(within(screen.getByTestId('invite-dialog')).getByRole('button', { name: PT_BR_RBAC_WEB_COPY.teamScreen.inviteAction }));
};

describe('the role editor on a device', () => {
  it('brings each refusal into view, a second one in the same words too', async () => {
    const host = device();
    mount(<host.TeamScreen />);
    fireEvent.click(await screen.findByTestId('team-actions-u-ana'));
    fireEvent.click(await screen.findByTestId('team-action-edit-roles'));
    await screen.findByTestId('role-edit-dialog');
    fireEvent.click(screen.getByTestId('role-opt-HEAD_LIBRARIAN'));
    expect(reveals).toHaveLength(0);

    fireEvent.click(screen.getByTestId('role-edit-save'));
    expect(await screen.findByText(REFUSED.error)).toBeTruthy();
    // The key comes with the alert: the box shows itself at its first drawing.
    await waitFor(() => expect(reveals).toHaveLength(1));

    fireEvent.click(screen.getByTestId('role-edit-save'));
    await waitFor(() => expect(host.sent).toHaveLength(2));
    await waitFor(() => expect(reveals).toHaveLength(2));
    expect(screen.getAllByText(REFUSED.error)).toHaveLength(1);
  });

  it('brings an alert still on screen into view again for each new refusal, not for each drawing', () => {
    function Host() {
      const [refusal, setRefusal] = useState(REFUSED);
      const [, setDrawing] = useState(0);
      return (
        <>
          <button data-testid="refuse" onClick={() => setRefusal({ ...REFUSED })} />
          <button data-testid="redraw" onClick={() => setDrawing((count) => count + 1)} />
          <RefusalAlert refusal={refusal} testId="refusal" />
        </>
      );
    }
    mount(<Host />);
    expect(reveals).toEqual([1]);
    fireEvent.click(screen.getByTestId('redraw'));
    expect(reveals).toEqual([1]);
    fireEvent.click(screen.getByTestId('refuse'));
    expect(reveals).toEqual([1, 2]);
  });
});

/** A press by keyboard or finger, from a button that holds the focus as Tab leaves it. */
async function pressFocused(save: HTMLElement): Promise<void> {
  await act(async () => {
    // eslint-disable-next-line test-flakiness/no-focus-check -- jsdom has no Tab; the result is awaited below.
    save.focus();
  });
  await waitFor(() => expect(document.activeElement).toBe(save));
  fireEvent.click(save);
}

/** What a browser does to the focused button a save disables; jsdom leaves the focus on it. */
async function loseFocus(save: HTMLElement): Promise<void> {
  expect(save.getAttribute('aria-disabled')).toBe('true');
  await act(async () => {
    save.blur();
  });
  await waitFor(() => expect(document.activeElement).not.toBe(save));
}

/** A server whose refusals wait for `refuse()`. */
function slowRefusal(config: Parameters<typeof device>[0] = {}) {
  const waiting: (() => void)[] = [];
  const sent: string[] = [];
  const { transport } = device(config);
  const host = device({
    ...config,
    transport: {
      ...transport,
      send: (path, method) => {
        sent.push(`${method} ${path}`);
        return new Promise((resolve) => waiting.push(() => resolve({ ok: false, ...REFUSED })));
      },
    },
  });
  const refuse = async (): Promise<void> => {
    await act(async () => waiting.shift()?.());
  };
  return { host, sent, refuse };
}

describe('the save button of a dialog on a device', () => {
  it('holds the focus again once the role change is refused, and sends once while it waits', async () => {
    const { host, sent, refuse } = slowRefusal();
    mount(<host.TeamScreen />);
    fireEvent.click(await screen.findByTestId('team-actions-u-ana'));
    fireEvent.click(await screen.findByTestId('team-action-edit-roles'));
    const dialog = within(await screen.findByTestId('role-edit-dialog'));
    expect(dialog.getByRole('button', { name: PT_BR_RBAC_WEB_COPY.closeLabel })).toBeTruthy();
    fireEvent.click(screen.getByTestId('role-opt-HEAD_LIBRARIAN'));

    for (const times of [1, 2]) {
      await pressFocused(screen.getByTestId('role-edit-save'));
      fireEvent.click(screen.getByTestId('role-edit-save'));
      expect(sent).toHaveLength(times);
      await loseFocus(screen.getByTestId('role-edit-save'));
      await refuse();
      expect(await screen.findByText(REFUSED.error)).toBeTruthy();
      await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('role-edit-save')));
    }
  });

  it('holds the focus again once a new role is refused, and sends once while it waits', async () => {
    const { host, sent, refuse } = slowRefusal();
    mount(<host.RolesScreen />);
    fireEvent.click(await screen.findByRole('button', { name: PT_BR_RBAC_WEB_COPY.rolesList.newRoleAction }));
    const dialog = within(await screen.findByTestId('role-dialog'));
    expect(dialog.getByRole('button', { name: PT_BR_RBAC_WEB_COPY.closeLabel })).toBeTruthy();
    fireEvent.change(screen.getByTestId('role-name'), { target: { value: 'Caixa' } });
    fireEvent.click(screen.getByTestId('perm-copies:read'));

    await pressFocused(screen.getByTestId('role-submit'));
    fireEvent.click(screen.getByTestId('role-submit'));
    expect(sent).toHaveLength(1);
    await loseFocus(screen.getByTestId('role-submit'));
    await refuse();
    expect(await screen.findByTestId('role-form-error')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('role-submit')));
  });
});

describe('the access panel of the network team on a device', () => {
  async function openPanel() {
    const waiting: ((result: NetworkTeamWriteResult) => void)[] = [];
    const write = vi.fn(() => new Promise<NetworkTeamWriteResult>((resolve) => waiting.push(resolve)));
    const port = { ...createMemoryNetworkTeamPort(networkTeamSeed()), saveInvite: write, resendInvite: write, cancelInvite: write };
    mount(<NetworkTeamScreen port={port} copy={PT_BR_NETWORK_TEAM_COPY} notify={vi.fn()} showPeople defaultRole="waiter" />);
    fireEvent.click(await screen.findByTestId('network-team-invite-i-4-edit'));
    await screen.findByTestId('network-team-panel');
    fireEvent.click(screen.getByTestId(/^network-team-access-0-.+-manager$/));
    const refuse = async (): Promise<void> => {
      await act(async () => waiting.shift()?.({ ok: false, message: REFUSED.error }));
    };
    return { write, refuse };
  }

  it.each(['save', 'resend', 'cancel-invite'])('holds the focus again on "%s" once it is refused', async (button) => {
    const { write, refuse } = await openPanel();
    for (const times of [1, 2]) {
      await pressFocused(screen.getByTestId(`network-team-panel-${button}`));
      expect(write).toHaveBeenCalledTimes(times);
      await loseFocus(screen.getByTestId(`network-team-panel-${button}`));
      await refuse();
      expect(await screen.findByText(REFUSED.error)).toBeTruthy();
      await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId(`network-team-panel-${button}`)));
    }
  });

  it('leaves the focus with a reader who went on to "add access" while the save waited', async () => {
    const { refuse } = await openPanel();
    await pressFocused(screen.getByTestId('network-team-panel-save'));
    const add = screen.getByTestId('network-team-panel-add');
    await act(async () => {
      // eslint-disable-next-line test-flakiness/no-focus-check -- jsdom has no Tab; the result is awaited below.
      add.focus();
    });
    await waitFor(() => expect(document.activeElement).toBe(add));
    await refuse();
    expect(await screen.findByText(REFUSED.error)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(add));
  });
});

describe('the invite on a device', () => {
  it('judges an empty role field on the first send, whatever the address', async () => {
    const host = await openInvite({ defaultInviteRole: null, inviteOptions: { roleSelect: SELECT } });
    expect(screen.queryAllByTestId('invite-no-role')).toHaveLength(0);
    typeAddress('sem-arroba');
    send();
    expect(await screen.findByTestId('invite-no-role')).toBeTruthy();
    expect(screen.getByText(PT_BR_RBAC_WEB_COPY.teamScreen.inviteEmailInvalid)).toBeTruthy();
    expect(host.sent).toEqual([]);
  });

  it('chooses several roles in one open list, then sends', async () => {
    const host = await openInvite({ defaultInviteRole: null, inviteOptions: { roleSelect: SELECT } });
    expect(screen.getByText(SELECT.placeholder)).toBeTruthy();
    fireEvent.click(within(screen.getByTestId('invite-dialog')).getByRole('combobox'));
    const rows = within(await screen.findByRole('listbox'));
    fireEvent.click(rows.getByRole('option', { name: /Bibliotecário-chefe/ }));
    fireEvent.click(rows.getByRole('option', { name: /Atendente de balcão/ }));
    expect(screen.getByRole('listbox')).toBeTruthy();
    expect(within(screen.getByTestId('invite-dialog')).getByRole('combobox').textContent).toMatch(/Bibliotecário-chefe.*Atendente de balcão/);
    fireEvent.keyUp(screen.getByRole('listbox'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    expect(screen.queryAllByTestId('invite-no-role')).toHaveLength(0);
    typeAddress('nova@example.com');
    send();
    expect(await screen.findByText(REFUSED.error)).toBeTruthy();
    expect(host.sent).toEqual(['POST /api/admin/team']);
  });
});
