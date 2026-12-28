// @vitest-environment jsdom
/**
 * Equipe da rede driven whole over the in-memory port (FUT-8311): the list,
 * the invites' cut, the panel's blocks, the save as grants and revokes, and
 * what the panel says when the server refuses or the answer is lost.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createMemoryNetworkTeamPort } from '../network-team/memory-port';
import { PT_BR_NETWORK_TEAM_COPY } from '../network-team/pt-BR';
import { NetworkTeamScreen, type NetworkTeamRolesTab } from '../network-team/screen';
import { networkTeamSeed } from './network-team-fixture';

const copy = PT_BR_NETWORK_TEAM_COPY;

function mount(options: { rolesTab?: NetworkTeamRolesTab; showPeople?: boolean } = {}) {
  const memory = createMemoryNetworkTeamPort(networkTeamSeed());
  const notify = vi.fn();
  const saveAccesses = vi.spyOn(memory, 'saveAccesses');
  render(
    <NetworkTeamScreen
      port={memory}
      copy={copy}
      notify={notify}
      showPeople={options.showPeople ?? true}
      rolesTab={options.rolesTab}
      defaultRole="waiter"
    />,
  );
  return { port: memory, notify, saveAccesses };
}

async function openPerson(userId: string) {
  fireEvent.click(await screen.findByTestId(`network-team-person-${userId}-edit`));
  return screen.findByTestId('network-team-panel');
}

describe('Equipe da rede screen: the list', () => {
  it('shows the rows, the chips and 3 invites with the button for the rest (R-Q1, C-Q11)', async () => {
    mount();
    const tomas = await screen.findByTestId('network-team-person-u-tomas');
    expect(within(tomas).getByText('Savassi · Garçom, Sommelier')).toBeTruthy();
    expect(within(screen.getByTestId('network-team-person-u-ana')).getByText('Toda a rede · Administrador')).toBeTruthy();
    expect(screen.getAllByTestId(/^network-team-invite-i-\d$/)).toHaveLength(3);
    const more = screen.getByTestId('network-team-invites-toggle');
    expect(more.textContent).toBe('Ver mais 2 convites');
    fireEvent.click(more);
    expect(screen.getAllByTestId(/^network-team-invite-i-\d$/)).toHaveLength(5);
    expect(screen.getByTestId('network-team-invites-toggle').textContent).toBe('Ver menos');
  });

  it('says the expired invite in its own sentence and filters as the person types (E-Q3, E-Q1)', async () => {
    mount();
    const expired = await screen.findByTestId('network-team-invite-i-2');
    expect(within(expired).getByText(/^Convite vencido em/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(copy.search), { target: { value: 'ninguem-aqui' } });
    expect(screen.getByTestId('network-team-nobody').textContent).toBe('Ninguém encontrado.');
  });

  it('makes the whole row the button that opens the panel, and keeps the action worded (L-Q2, T-Q1)', async () => {
    mount();
    const tomas = await screen.findByTestId('network-team-person-u-tomas');
    const row = within(tomas).getByRole('button');
    expect(row.getAttribute('aria-label')).toContain(copy.edit);
    expect(within(row).getByText('Savassi · Garçom, Sommelier')).toBeTruthy();
    expect(screen.getByTestId('network-team-invite').textContent).toContain(copy.inviteAction);
    fireEvent.click(within(row).getByText(copy.edit));
    expect(await screen.findByTestId('network-team-panel')).toBeTruthy();
  });

  it('shows the tab row only with two tabs, and the button follows the tab (R-Q13, T-Q1)', async () => {
    const onNew = vi.fn();
    mount({ rolesTab: { content: 'papéis', action: { label: 'Novo papel', onClick: onNew } } });
    await screen.findByTestId('network-team-person-u-ana');
    expect(screen.getByTestId('network-team-tabs')).toBeTruthy();
    expect(screen.getByTestId('network-team-invite')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: copy.tabs.roles }));
    fireEvent.click(await screen.findByTestId('network-team-roles-action'));
    expect(onNew).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByTestId('network-team-invite')).toBeNull());
  });

  it('puts the title and its button above the list, and marks the view picked (T-Q1, C-Q3)', async () => {
    mount();
    const row = await screen.findByTestId('network-team-person-u-ana');
    const title = screen.getByText(copy.title);
    expect(title.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const byPlace = screen.getByTestId('network-team-view-item-place');
    fireEvent.click(byPlace);
    await screen.findByTestId('network-team-by-place');
    expect(byPlace.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('network-team-view-item-person').getAttribute('aria-pressed')).toBe('false');
  });

  it('never reads the people for a viewer who holds roles:manage and not team:read, and shows Papéis (FUT-8315)', async () => {
    const memory = createMemoryNetworkTeamPort(networkTeamSeed());
    // The people route needs team:read: this viewer's read would be refused.
    const load = vi.spyOn(memory, 'load').mockRejectedValue(new Error('403'));
    const props = { port: memory, copy, notify: vi.fn(), showPeople: false, defaultRole: 'waiter' } as const;
    const { rerender } = render(<NetworkTeamScreen {...props} rolesTab={{ content: 'papéis' }} />);
    expect(await screen.findByText('papéis')).toBeTruthy();
    // A role write asks the team to be read again; there is no team to read here.
    rerender(<NetworkTeamScreen {...props} rolesTab={{ content: 'papéis', changes: 1 }} />);
    await waitFor(() => expect(screen.getByText('papéis')).toBeTruthy());
    expect(load).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('network-team-failed')).toBeNull());
    await waitFor(() => expect(screen.queryByTestId('network-team-loading')).toBeNull());
  });

  it('reads the people once team:read arrives on a mounted screen (FUT-8315 M4)', async () => {
    const memory = createMemoryNetworkTeamPort(networkTeamSeed());
    const load = vi.spyOn(memory, 'load');
    const props = { port: memory, copy, notify: vi.fn(), defaultRole: 'waiter' } as const;
    const { rerender } = render(<NetworkTeamScreen {...props} showPeople={false} rolesTab={{ content: 'papéis' }} />);
    expect(await screen.findByText('papéis')).toBeTruthy();
    expect(load).not.toHaveBeenCalled();
    // The permissions answered late: the same screen now may read the team.
    rerender(<NetworkTeamScreen {...props} showPeople rolesTab={{ content: 'papéis' }} />);
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  });

  it('has no tab row with one tab', async () => {
    mount();
    await screen.findByTestId('network-team-person-u-ana');
    await waitFor(() => expect(screen.queryByTestId('network-team-tabs')).toBeNull());
  });
});

describe('Equipe da rede screen: the panel', () => {
  it('adds and removes an access, and saves grants and revokes in one act (C-Q5, C-Q6)', async () => {
    const { saveAccesses, notify } = mount();
    const panel = await openPerson('u-marina');
    // "Onde" always holds a place: its picker offers no clear.
    expect(within(panel).getByTestId('network-team-access-0-where-trigger')).toBeTruthy();
    await waitFor(() => {
      expect(within(panel).queryByTestId('network-team-access-0-remove')).toBeNull();
      expect(within(panel).queryByTestId('network-team-access-0-where-clear-trigger')).toBeNull();
    });
    fireEvent.click(within(panel).getByTestId('network-team-panel-add'));
    const added = within(panel).getByTestId('network-team-access-1');
    expect(within(added).getByRole('checkbox', { name: 'Garçom' })).toHaveProperty('checked', true);
    expect(within(added).getByTestId('network-team-access-1-root-note')).toBeTruthy();
    fireEvent.click(within(panel).getByTestId('network-team-access-1-remove'));
    await waitFor(() => expect(within(panel).queryByTestId('network-team-access-1')).toBeNull());
    fireEvent.click(within(panel).getByTestId('network-team-panel-add'));
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Salvo'));
    expect(saveAccesses).toHaveBeenCalledWith('u-marina', [{ placeId: 'net', grant: ['waiter'], revoke: [] }]);
    await waitFor(() => expect(screen.queryByTestId('network-team-panel')).toBeNull());
    expect(await screen.findByText('Toda a rede · Garçom')).toBeTruthy();
  });

  it('disables the save while an access has no role (E-Q2)', async () => {
    mount();
    const panel = await openPerson('u-bruno');
    const block = within(panel).getByTestId('network-team-access-0');
    fireEvent.click(within(block).getByRole('checkbox', { name: 'Entregador' }));
    expect(within(panel).getByTestId('network-team-panel-save')).toHaveProperty('disabled', true);
  });

  it('keeps the panel open with the server sentence when refused', async () => {
    const { port, notify } = mount();
    const panel = await openPerson('u-marina');
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Garçom' }));
    port.refuseNext('Só o Proprietário pode dar este papel.');
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    const failure = await within(panel).findByTestId('network-team-panel-failure');
    expect(failure.textContent).toContain('Só o Proprietário pode dar este papel.');
    expect(notify).not.toHaveBeenCalled();
    expect(port.current().people.find((p) => p.userId === 'u-marina')?.accesses).toEqual([
      { placeId: 'bh', roles: ['manager'] },
    ]);
  });

  it('says the answer was lost when the write never came back', async () => {
    const { port } = mount();
    const panel = await openPerson('u-marina');
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Garçom' }));
    port.failNext();
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    const failure = await within(panel).findByTestId('network-team-panel-failure');
    expect(failure.textContent).toContain(copy.panel.lostAnswer);
  });

  it('focuses the empty e-mail and sends nothing, then sends the invite (E-Q2, C-Q10)', async () => {
    const { port, notify } = mount();
    await screen.findByTestId('network-team-person-u-ana');
    fireEvent.click(screen.getByTestId('network-team-invite'));
    const panel = await screen.findByTestId('network-team-panel');
    const field = within(panel).getByLabelText(copy.panel.email);
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(port.current().invites).toHaveLength(5);
    fireEvent.change(field, { target: { value: 'nova@sabor.com' } });
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Convite enviado'));
    expect(port.current().invites.at(-1)).toMatchObject({
      email: 'nova@sabor.com',
      accesses: [{ placeId: 'net', roles: ['waiter'] }],
    });
  });

  it('cancels an invite from its panel', async () => {
    const { port, notify } = mount();
    fireEvent.click(await screen.findByTestId('network-team-invite-i-2-edit'));
    const panel = await screen.findByTestId('network-team-panel');
    fireEvent.click(within(panel).getByTestId('network-team-panel-cancel-invite'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Convite cancelado'));
    expect(port.current().invites.map((invite) => invite.id)).not.toContain('i-2');
  });

  it('closes the panel when a lost "Cancelar convite" answer is read again and the invite is gone', async () => {
    const { port } = mount();
    fireEvent.click(await screen.findByTestId('network-team-invite-i-2-edit'));
    const panel = await screen.findByTestId('network-team-panel');
    port.loseNextAnswer();
    fireEvent.click(within(panel).getByTestId('network-team-panel-cancel-invite'));
    await waitFor(() => expect(screen.queryByTestId('network-team-invite-i-2-edit')).toBeNull());
    expect(port.current().invites.map((invite) => invite.id)).not.toContain('i-2');
    await waitFor(() => expect(screen.queryByTestId('network-team-panel')).toBeNull());
  });
});
