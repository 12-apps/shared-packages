import { configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { createElement, useEffect, useState, type ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Box } from '@12-apps/ui/layout/Box';

import { PT_BR_RBAC_WEB_COPY } from '../pt-BR';
import { RefusalAlert } from '../refusal-alert';

import { device, mount, REFUSED } from './device-fixture.native';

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
