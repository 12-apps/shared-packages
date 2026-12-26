// @vitest-environment jsdom
/**
 * Equipe da rede (FUT-8311, round 2): the read's states (loading, a failed
 * first read and its retry, a failed read after a save), "Ninguém encontrado."
 * by place, a viewer who manages one group only (R-Q5), a refusal brought into
 * view, and a lost answer that reads the list again.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { createMemoryNetworkTeamPort, type MemoryNetworkTeamPort } from '../network-team/memory-port';
import { PT_BR_NETWORK_TEAM_COPY } from '../network-team/pt-BR';
import { NetworkTeamScreen } from '../network-team/screen';
import type { NetworkTeamPort, NetworkTeamSnapshot } from '../network-team/types';
import { networkTeamSeed } from './network-team-fixture';

const copy = PT_BR_NETWORK_TEAM_COPY;

/** Who manages Belo Horizonte only. */
const BH_VIEWER: NetworkTeamSnapshot['viewer'] = {
  managePlaceIds: ['bh'],
  grantableRoles: ['manager', 'waiter', 'courier', 'sommelier'],
};

function mount(
  options: { seed?: NetworkTeamSnapshot; port?: (base: MemoryNetworkTeamPort) => NetworkTeamPort } = {},
) {
  const base = createMemoryNetworkTeamPort(options.seed ?? networkTeamSeed());
  const notify = vi.fn();
  const saveAccesses = vi.spyOn(base, 'saveAccesses');
  const invite = vi.spyOn(base, 'invite');
  const screenPort = options.port ? options.port(base) : base;
  const { unmount } = render(
    <NetworkTeamScreen port={screenPort} copy={copy} notify={notify} showPeople defaultRole="waiter" />,
  );
  return { port: base, notify, saveAccesses, invite, unmount };
}

/** A read the test answers, or fails, when it chooses. */
function heldRead() {
  const held: { answer: (snapshot: NetworkTeamSnapshot) => void; fail: (error: unknown) => void } = {
    answer: () => {},
    fail: () => {},
  };
  const promise = new Promise<NetworkTeamSnapshot>((resolve, reject) => {
    held.answer = resolve;
    held.fail = reject;
  });
  return {
    promise,
    answer: (snapshot: NetworkTeamSnapshot) => held.answer(snapshot),
    fail: (error: unknown) => held.fail(error),
  };
}

async function openPerson(userId: string) {
  fireEvent.click(await screen.findByTestId(`network-team-person-${userId}-edit`));
  return screen.findByTestId('network-team-panel');
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Equipe da rede screen: the read', () => {
  it('shows the loading state while the first read runs', async () => {
    mount({ port: (base) => ({ ...base, load: () => heldRead().promise }) });
    expect((await screen.findByTestId('network-team-loading')).textContent).toContain(copy.loading);
  });

  it('U2-R5 says a failed first read, and "Tentar de novo" stays mounted, busy, while it reads again to the rows', async () => {
    const second = heldRead();
    const load = vi
      .fn<() => Promise<NetworkTeamSnapshot>>()
      .mockRejectedValueOnce(new Error('network'))
      .mockReturnValueOnce(second.promise);
    mount({ port: (base) => ({ ...base, load }) });
    const failed = await screen.findByTestId('network-team-failed');
    expect(failed.textContent).toContain(copy.loadFailed);
    fireEvent.click(within(failed).getByRole('button', { name: copy.retry }));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    const retry = within(screen.getByTestId('network-team-failed')).getByRole('button', { name: copy.retry });
    expect((retry as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(screen.queryByTestId('network-team-loading')).toBeNull());
    second.answer(networkTeamSeed());
    expect(await screen.findByTestId('network-team-person-u-ana')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('network-team-failed')).toBeNull());
  });

  it('hands a failed read’s own error to the host’s onError before it shows the failed state', async () => {
    const error = new TypeError('port bug');
    const onError = vi.fn<(error: unknown, context: string) => void>();
    mount({ port: (base) => ({ ...base, load: () => Promise.reject(error), onError }) });
    expect(await screen.findByTestId('network-team-failed')).toBeTruthy();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(error, 'network-load');
  });

  it('still shows the failed state, and a retry that ends idle, when the host’s onError throws', async () => {
    const onError = vi.fn<(error: unknown, context: string) => void>(() => {
      throw new Error('reporter bug');
    });
    const load = vi.fn<() => Promise<NetworkTeamSnapshot>>().mockRejectedValue(new Error('network'));
    mount({ port: (base) => ({ ...base, load, onError }) });
    const failed = await screen.findByTestId('network-team-failed');
    await waitFor(() => expect(screen.queryByTestId('network-team-loading')).toBeNull());
    fireEvent.click(within(failed).getByRole('button', { name: copy.retry }));
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(2));
    await waitFor(() => {
      const retry = within(screen.getByTestId('network-team-failed')).getByRole('button', { name: copy.retry });
      expect((retry as HTMLButtonElement).disabled).toBe(false);
    });
  });

  it('does not call the host’s onError when the read succeeds', async () => {
    const onError = vi.fn<(error: unknown, context: string) => void>();
    mount({ port: (base) => ({ ...base, onError }) });
    expect(await screen.findByTestId('network-team-person-u-ana')).toBeTruthy();
    expect(onError).not.toHaveBeenCalled();
  });

  it('does not call the host’s onError when the read fails after the screen unmounted', async () => {
    const read = heldRead();
    const onError = vi.fn<(error: unknown, context: string) => void>();
    const { unmount } = mount({ port: (base) => ({ ...base, load: () => read.promise, onError }) });
    expect(await screen.findByTestId('network-team-loading')).toBeTruthy();
    unmount();
    read.fail(new Error('navigation cut the read'));
    await read.promise.catch(() => undefined);
    expect(onError).not.toHaveBeenCalled();
  });

  it('keeps the list on screen when the read after a save fails', async () => {
    const { notify } = mount({
      port: (base) => ({
        ...base,
        load: vi
          .fn<() => Promise<NetworkTeamSnapshot>>()
          .mockResolvedValueOnce(networkTeamSeed())
          .mockRejectedValue(new Error('network')),
      }),
    });
    const panel = await openPerson('u-marina');
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Garçom' }));
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Salvo'));
    await waitFor(() => expect(screen.queryByTestId('network-team-panel')).toBeNull());
    expect(screen.getByTestId('network-team-person-u-ana')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('network-team-failed')).toBeNull());
  });

  it('says "Ninguém encontrado." by place when the search holds nobody (R-Q2)', async () => {
    mount();
    await screen.findByTestId('network-team-person-u-ana');
    fireEvent.click(screen.getByTestId('network-team-view-item-place'));
    await screen.findByTestId('network-team-by-place');
    fireEvent.change(screen.getByLabelText(copy.search), { target: { value: 'ninguem-aqui' } });
    expect((await screen.findByTestId('network-team-nobody')).textContent).toBe(copy.nobodyFound);
  });
});

describe('Equipe da rede screen: a viewer who manages Belo Horizonte only (R-Q5)', () => {
  const seed = (): NetworkTeamSnapshot => ({ ...networkTeamSeed(), viewer: BH_VIEWER });

  it('shows an access at the root by its place, locked: no move, no tick, no removal', async () => {
    mount({ seed: seed() });
    const panel = await openPerson('u-ana');
    const where = within(panel).getByTestId('network-team-access-0-where-locked');
    expect(where.textContent).toContain(copy.root);
    expect(where.textContent).toContain(copy.panel.lockedNote);
    await waitFor(() => expect(within(panel).queryByTestId('network-team-access-0-where-trigger')).toBeNull());
    // R2-ui-1: the role it holds reads as text, never as a disabled tick.
    const locked = within(panel).getByTestId('network-team-access-0');
    expect(within(locked).getByTestId('network-team-access-0-management-held').textContent).toBe('Administrador');
    await waitFor(() => {
      expect(within(locked).queryAllByRole('checkbox')).toHaveLength(0);
      expect(within(panel).queryByRole('checkbox', { name: 'Garçom' })).toBeNull();
      expect(within(panel).queryByTestId('network-team-access-0-remove')).toBeNull();
    });
  });

  it('disables "Salvar" on a panel whose every access is locked, which has nothing to save', async () => {
    const { saveAccesses } = mount({ seed: seed() });
    const panel = await openPerson('u-ana');
    expect(within(panel).getByTestId('network-team-access-0-where-locked')).toBeTruthy();
    const save = within(panel).getByTestId('network-team-panel-save');
    await waitFor(() => expect((save as HTMLButtonElement).disabled).toBe(true));
    fireEvent.click(save);
    expect(screen.getByTestId('network-team-panel')).toBeTruthy();
    expect(saveAccesses).not.toHaveBeenCalled();
  });

  it('locks the access at a sibling group and saves only the change at Belo Horizonte', async () => {
    const { saveAccesses, notify } = mount({ seed: seed() });
    const panel = await openPerson('u-tomas');
    expect(within(panel).getByTestId('network-team-access-0-where-trigger')).toBeTruthy();
    const sibling = within(panel).getByTestId('network-team-access-1');
    expect(within(sibling).getByTestId('network-team-access-1-where-locked').textContent).toContain('Pinheiros');
    // R2-ui-1: a viewer at 'bh' reads the locked access's roles as text, with no role checkbox on it.
    const heldText = within(sibling)
      .getAllByTestId(/^network-team-access-1-.*-held$/)
      .map((line) => line.textContent)
      .join(', ');
    expect(heldText).toContain('Garçom');
    await waitFor(() => expect(within(sibling).queryAllByRole('checkbox')).toHaveLength(0));
    // Two accesses (C-Q5): the one the viewer manages can come off, the locked one cannot.
    expect(within(panel).getByTestId('network-team-access-0-remove')).toBeTruthy();
    await waitFor(() => expect(within(panel).queryByTestId('network-team-access-1-remove')).toBeNull());
    const own = within(panel).getByTestId('network-team-access-0');
    fireEvent.click(within(own).getByRole('checkbox', { name: 'Gerente' }));
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Salvo'));
    expect(saveAccesses).toHaveBeenCalledWith('u-tomas', [{ placeId: 'savassi', grant: ['manager'], revoke: [] }]);
  });

  it('removes the access the viewer manages and saves only that revoke, the locked one untouched', async () => {
    const { saveAccesses, notify } = mount({ seed: seed() });
    const panel = await openPerson('u-tomas');
    fireEvent.click(within(panel).getByTestId('network-team-access-0-remove'));
    await waitFor(() => expect(within(panel).queryByTestId('network-team-access-1')).toBeNull());
    expect(within(panel).getByTestId('network-team-access-0-where-locked').textContent).toContain('Pinheiros');
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Salvo'));
    expect(saveAccesses).toHaveBeenCalledTimes(1);
    expect(saveAccesses).toHaveBeenCalledWith('u-tomas', [
      { placeId: 'savassi', grant: [], revoke: expect.arrayContaining(['waiter', 'sommelier']) },
    ]);
  });
});

describe('Equipe da rede screen: when a write goes wrong', () => {
  it('brings a refusal into view at the top of the panel (FUT-3137)', async () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', { value: scrollIntoView, configurable: true });
    const { port } = mount();
    const panel = await openPerson('u-marina');
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Garçom' }));
    port.refuseNext('Só o Proprietário pode dar este papel.');
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    await within(panel).findByTestId('network-team-panel-failure');
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' }));
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });

  it('reads the list again after a lost answer, so a retry saves nothing twice', async () => {
    const { port, saveAccesses } = mount();
    const panel = await openPerson('u-marina');
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Garçom' }));
    port.loseNextAnswer();
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    expect((await within(panel).findByTestId('network-team-panel-failure')).textContent).toContain(
      copy.panel.lostAnswer,
    );
    const marina = screen.getByTestId('network-team-person-u-marina');
    expect(await within(marina).findByText('Belo Horizonte · Gerente, Garçom')).toBeTruthy();
    // The panel kept its draft; against the list read again it holds no change, so it closes.
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    await waitFor(() => expect(screen.queryByTestId('network-team-panel')).toBeNull());
    expect(saveAccesses).toHaveBeenCalledOnce();
  });

  it('titles each failure by what happened: refused, not known, already invited (E19-11)', async () => {
    const { port } = mount();
    const panel = await openPerson('u-marina');
    fireEvent.click(within(panel).getByRole('checkbox', { name: 'Garçom' }));
    port.refuseNext('Só o Proprietário pode dar este papel.');
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    expect((await within(panel).findByTestId('network-team-panel-failure')).textContent).toContain('Não foi salvo');
    port.loseNextAnswer();
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    await waitFor(() =>
      expect(within(panel).getByTestId('network-team-panel-failure').textContent).toContain(copy.panel.lostAnswer),
    );
    const lost = within(panel).getByTestId('network-team-panel-failure').textContent ?? '';
    expect(lost).toContain('Não sabemos se foi salvo');
    expect(lost).not.toContain('Não foi salvo');
    fireEvent.click(within(panel).getByTestId('network-team-panel-close'));
    await waitFor(() => expect(screen.queryByTestId('network-team-panel')).toBeNull());

    fireEvent.click(screen.getByTestId('network-team-invite'));
    const invitePanel = await screen.findByTestId('network-team-panel');
    const taken = port.current().invites[0]?.email ?? '';
    fireEvent.change(within(invitePanel).getByLabelText(copy.panel.email), { target: { value: taken } });
    fireEvent.click(within(invitePanel).getByTestId('network-team-panel-save'));
    const duplicate = await within(invitePanel).findByTestId('network-team-panel-failure');
    expect(duplicate.textContent).toContain(copy.panel.alreadyInvited);
    expect(duplicate.textContent).not.toContain('Não foi salvo');
  });

  it('never sends a second invite after a lost answer', async () => {
    const { port, invite } = mount();
    await screen.findByTestId('network-team-person-u-ana');
    fireEvent.click(screen.getByTestId('network-team-invite'));
    const panel = await screen.findByTestId('network-team-panel');
    fireEvent.change(within(panel).getByLabelText(copy.panel.email), { target: { value: 'nova@sabor.com' } });
    port.loseNextAnswer();
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    await within(panel).findByTestId('network-team-panel-failure');
    // The list was read again: 6 invites, 3 shown.
    await waitFor(() =>
      expect(screen.getByTestId('network-team-invites-toggle').textContent).toBe('Ver mais 3 convites'),
    );
    fireEvent.click(within(panel).getByTestId('network-team-panel-save'));
    await waitFor(() =>
      expect(within(panel).getByTestId('network-team-panel-failure').textContent).toContain(
        copy.panel.alreadyInvited,
      ),
    );
    expect(invite).toHaveBeenCalledOnce();
    expect(port.current().invites.filter((sent) => sent.email === 'nova@sabor.com')).toHaveLength(1);
  });
});
